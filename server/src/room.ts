import { TICKS_PER_SECOND, lobbyRules as rules } from '@contracts';
import type { ClientMessage, Command, Difficulty, LobbyAction, LoggedCommand, MatchSetup, ServerMessage } from '@contracts';

/** How long somebody may be gone, for example to reload the page, and keep their seat. */
export const AWAY_MS = 15_000;
export const MAX_MATCH_MS = 90 * 60_000;
const MAX_CHAT = 200;

interface Match {
  setup: MatchSetup;
  startedAt: number;
  closedTicks: number;
  log: LoggedCommand[];
  /** Commands since the last closed tick. */
  waiting: Command[];
  /** Who is watching the match now. */
  present: Set<string>;
  /** Who may come back to it. */
  mayReturn: Set<string>;
  /** The first fingerprint received for each recent tick. */
  checksums: Map<number, number>;
}

/** What survives when the server puts an idle room to sleep. A match keeps the room awake. */
export interface SavedRoom {
  lobby: rules.Lobby;
  /** A hash of each player's secret. */
  proofs: Record<string, string>;
  /** When the seat of an absent player is given up. */
  awayUntil: Record<string, number>;
}

/**
 * One lobby and its match. It decides who sits where, and puts everybody's
 * commands in one order. The match itself runs on the players' machines.
 */
export class Room {
  private match: Match | null = null;

  constructor(
    private readonly send: (id: string, message: ServerMessage) => void,
    private readonly newSeed: () => number,
    private readonly clock: () => number,
    private saved: SavedRoom | null = null,
  ) {}

  get state(): SavedRoom | null {
    return this.saved;
  }

  get playing(): boolean {
    return this.match !== null;
  }

  /** Returns why the player cannot come in, or null. `newCode` opens the room. */
  enter(player: { id: string; name: string; proof: string; difficulty?: Difficulty }, newCode?: string): string | null {
    const who = { id: player.id, name: rules.cleanName(player.name) ?? 'Guest' };
    if (!this.saved) {
      if (!newCode) return 'That lobby is no longer open.';
      const lobby = rules.createLobby({ id: newCode, code: newCode, host: who, difficulty: player.difficulty });
      this.saved = { lobby, proofs: {}, awayUntil: {} };
    }
    const known = this.saved.proofs[who.id];
    if (known !== undefined && known !== player.proof) return 'Somebody else is using that player id.';
    const joined = rules.join(this.saved.lobby, who);
    if ('error' in joined) return joined.error;
    this.saved.proofs[who.id] = player.proof;
    delete this.saved.awayUntil[who.id];
    this.setLobby(joined.lobby);

    const { match } = this;
    if (match?.mayReturn.has(who.id)) {
      match.present.add(who.id);
      this.setControl(who.id, 'human');
      this.send(who.id, { type: 'match', setup: match.setup, closedTicks: match.closedTicks, log: match.log });
    } else {
      // They may still be looking at a match that ended while they were away, or with a restart of the server.
      this.send(who.id, { type: 'match-closed', reason: 'That match is no longer running.' });
    }
    return null;
  }

  /** The connection broke. The player may be back in a moment. */
  dropped(id: string): void {
    if (!this.has(id)) return;
    this.saved!.awayUntil[id] = this.clock() + AWAY_MS;
    this.leaveMatch(id, true);
  }

  /** Gives up the seats of players who did not come back. Returns when to look again, or null. */
  sweep(): number | null {
    const now = this.clock();
    for (const [id, until] of Object.entries(this.saved?.awayUntil ?? {})) if (until <= now) this.remove(id);
    const times = Object.values(this.saved?.awayUntil ?? {});
    return times.length ? Math.min(...times) : null;
  }

  receive(id: string, message: Exclude<ClientMessage, { type: 'hello' }>): void {
    if (!this.has(id)) return;
    const { match } = this;
    switch (message.type) {
      case 'lobby':
        return this.act(id, message.action);
      case 'chat': {
        const text = message.text.trim().slice(0, MAX_CHAT);
        const name = rules.players(this.saved!.lobby).find((p) => p.id === id)?.name;
        if (text && name) this.broadcast({ type: 'chat', id, name, text });
        return;
      }
      case 'command':
        if (match?.present.has(id)) match.waiting.push(message.command);
        return;
      case 'checksum':
        return this.compare(id, message.tick, message.value);
      case 'match-left':
        return this.leaveMatch(id, false);
      case 'goodbye':
        this.leaveMatch(id, false);
        return this.remove(id);
    }
  }

  /** Closes every tick that is due, and tells the players. Call it several times a second during a match. */
  advance(): void {
    const { match } = this;
    if (!match) return;
    const now = this.clock();
    if (now - match.startedAt > MAX_MATCH_MS) {
      for (const id of match.present) {
        this.send(id, { type: 'match-closed', reason: 'The match was stopped after 90 minutes.' });
      }
      this.match = null;
      return;
    }
    const due = Math.floor(((now - match.startedAt) / 1000) * TICKS_PER_SECOND);
    if (due <= match.closedTicks) return;
    const commands = match.waiting.map((command): LoggedCommand => [match.closedTicks, command]);
    match.waiting = [];
    match.log.push(...commands);
    match.closedTicks = due;
    for (const id of match.present) this.send(id, { type: 'ticks', closedTicks: due, commands });
  }

  private startMatch(setup: MatchSetup): void {
    const people = setup.players.filter((p) => p.control === 'human').map((p) => p.id);
    const present = people.filter((id) => this.saved?.awayUntil[id] === undefined);
    this.match = {
      setup, startedAt: this.clock(), closedTicks: 0, log: [], waiting: [],
      present: new Set(present), mayReturn: new Set(people), checksums: new Map(),
    };
    for (const id of people) if (!present.includes(id)) this.setControl(id, 'bot');
    for (const id of present) this.send(id, { type: 'match', setup, closedTicks: 0, log: [] });
  }

  private has(id: string): boolean {
    return this.saved !== null && rules.seatOf(this.saved.lobby, id) >= 0;
  }

  private act(id: string, action: LobbyAction): void {
    if (action.type === 'start') return this.start(id);
    const result = rules.act(this.saved!.lobby, id, action);
    if ('error' in result) return this.send(id, { type: 'notice', text: result.error });
    if (action.type !== 'remove') return this.setLobby(result.lobby);
    this.leaveMatch(action.id, false);
    this.send(action.id, { type: 'closed', reason: 'The host removed you from the lobby.' });
    this.remove(action.id);
  }

  private start(id: string): void {
    if (this.match) return this.send(id, { type: 'notice', text: 'The last match is still being played.' });
    const { lobby } = this.saved!;
    const started = rules.start(lobby, id, this.newSeed());
    if ('error' in started) return this.send(id, { type: 'notice', text: started.error });
    // Everyone readies up again for the next match.
    this.setLobby(rules.players(lobby).reduce((next, p) => rules.setReady(next, p.id, false), lobby));
    this.startMatch(started.setup);
  }

  private setLobby(lobby: rules.Lobby): void {
    this.saved!.lobby = lobby;
    this.broadcast({ type: 'lobby', lobby });
  }

  private broadcast(message: ServerMessage): void {
    for (const { id } of rules.players(this.saved!.lobby)) this.send(id, message);
  }

  private remove(id: string): void {
    if (!this.saved) return;
    delete this.saved.awayUntil[id];
    delete this.saved.proofs[id];
    this.match?.mayReturn.delete(id);
    const lobby = rules.leave(this.saved.lobby, id);
    if (lobby) this.setLobby(lobby);
    else this.saved = null;
  }

  private leaveMatch(id: string, canReturn: boolean): void {
    const { match } = this;
    if (!match) return;
    if (!canReturn) match.mayReturn.delete(id);
    if (match.present.delete(id)) this.setControl(id, 'bot');
    // With nobody watching there is no match to keep in order. Somebody who reloads starts over.
    if (!match.present.size) this.match = null;
  }

  /** The computer plays for whoever is not there. */
  private setControl(playerId: string, control: 'human' | 'bot'): void {
    this.match?.waiting.push({ type: 'set-control', playerId, control });
  }

  private compare(id: string, tick: number, value: number): void {
    const { match } = this;
    if (!match?.present.has(id) || tick > match.closedTicks) return;
    const first = match.checksums.get(tick);
    if (first === undefined) {
      match.checksums.set(tick, value);
      if (match.checksums.size > 30) match.checksums.delete(match.checksums.keys().next().value!);
    } else if (first !== value) {
      for (const other of match.present) this.send(other, { type: 'out-of-sync', tick });
    }
  }
}
