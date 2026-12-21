import { lobbyRules as rules } from '@contracts';
import type { Difficulty } from '@contracts';
import type { ChatLine, Person, Platform, PlatformListener } from './platform';
import { loadDifficulty, loadName, saveName } from './profile';
import { createOfflineSession, newSeed } from './session';

type Lobby = rules.Lobby;

interface Character {
  id: string;
  name: string;
  state: Person['state'];
  now: Exclude<Person['where'], 'here'>;
  friend: Person['friend'];
  minutes?: number;
  met?: string;
  declines?: boolean;
  /** What they did before they joined, to go back to. */
  before?: Character['now'];
}

const CAST: Character[] = [
  { id: 'juno', name: 'Juno', state: 'online', now: 'lobby', friend: 'yes' },
  { id: 'tamsin', name: 'Tamsin', state: 'online', now: 'idle', friend: 'yes' },
  { id: 'okoro', name: 'Okoro', state: 'online', now: 'idle', friend: 'yes' },
  { id: 'pixelmoth', name: 'Pixelmoth', state: 'online', now: 'match', minutes: 8, friend: 'yes' },
  { id: 'dex', name: 'Dex', state: 'online', now: 'idle', friend: 'yes' },
  { id: 'wren', name: 'Wren', state: 'away', now: 'idle', declines: true, friend: 'yes' },
  { id: 'halvard', name: 'Halvard', state: 'offline', now: 'idle', friend: 'yes' },
  { id: 'sunny', name: 'Sunny Side', state: 'offline', now: 'idle', friend: 'yes' },
  { id: 'fernanda', name: 'Fernanda', state: 'online', now: 'idle', friend: 'asks' },
  { id: 'brindle', name: 'Brindle', state: 'online', now: 'idle', friend: 'no', met: 'Your teammate, 20 min ago' },
  { id: 'k0da', name: 'K0da', state: 'online', now: 'idle', friend: 'no', met: 'Opponent, 20 min ago' },
  { id: 'marrow', name: 'Marrow', state: 'offline', now: 'idle', friend: 'no', met: 'Opponent, yesterday' },
];
const HELLO = ['hey! ready when you are', 'ok who is building the front line', 'one more before dinner'];
const JUNO_CODE = 'FERN42';

/** Pretend server: made-up friends who answer by themselves. */
export class DemoPlatform implements Platform {
  readonly me = { id: 'me', name: loadName() };
  readonly friendCode = 'MOSS7K42';
  readonly connection = 'online';
  readonly hasFriends = true;
  lobby: Lobby;
  chat: ChatLine[] = [];
  private readonly people = new Map(CAST.map((c) => [c.id, { ...c }]));
  private readonly invites = new Set<string>();
  private readonly timers = new Set<number>();
  private listener: PlatformListener | null = null;

  constructor() {
    this.lobby = this.newLobby();
  }

  listen(listener: PlatformListener): void {
    this.listener = listener;
  }

  friends = (): Person[] => this.list((c) => c.friend === 'yes');
  requests = (): Person[] => this.list((c) => c.friend === 'asks');
  recent = (): Person[] => this.list((c) => c.met !== undefined);

  rename(text: string): void {
    const name = rules.cleanName(text);
    if (name) {
      this.me.name = name;
      saveName(name);
      this.lobby = rules.rename(this.lobby, this.me.id, name);
    }
    this.changed();
  }

  leaveLobby(): void {
    this.sendGuestsHome();
    this.enter(this.newLobby());
  }

  joinFriend(id: string): void {
    const friend = this.person(id);
    if (friend.now !== 'lobby') return this.notice(`${friend.name} isn't in a lobby any more.`);
    const joined = rules.join(rules.createLobby({ id: 'demo', code: JUNO_CODE, host: friend }), this.me);
    if ('error' in joined) return this.notice(joined.error);
    this.sendGuestsHome();
    this.enter(joined.lobby);
    this.say(id, 'you made it! hit ready and I will start');
  }

  joinCode(text: string): string | null {
    const code = rules.readCode(text);
    if (!code) return `Codes are 6 letters or numbers, like ${JUNO_CODE}.`;
    if (code === this.lobby.code) return "That's the lobby you're in.";
    if (code !== JUNO_CODE || this.person('juno').now !== 'lobby') return `No open lobby has the code ${code}.`;
    this.joinFriend('juno');
    return null;
  }

  invite(id: string, seat?: number): void {
    const guest = this.person(id);
    if (!rules.openSeats(this.lobby).length) return this.notice('Your lobby is full.');
    this.invites.add(id);
    this.changed();
    this.later(2200, () => {
      this.invites.delete(id);
      this.changed();
      if (guest.declines) return this.notice(`${guest.name} can't play right now.`);
      const joined = rules.join(this.lobby, guest, seat);
      if ('error' in joined) return this.notice(`${guest.name} tried to join, but the lobby is full.`);
      guest.before = guest.now;
      guest.now = 'idle';
      this.set(joined.lobby);
      const hello = HELLO[rules.players(this.lobby).length % HELLO.length]!;
      this.later(1300, () => this.say(id, hello));
      this.readySoon(id);
    });
  }

  removePlayer(id: string): void {
    if (this.apply(rules.remove(this.lobby, this.me.id, id))) this.sendHome(id);
    this.changed();
  }

  move(seat: number): void {
    this.apply(rules.move(this.lobby, this.me.id, seat));
  }

  setMode(mode: rules.Mode): void {
    if (this.apply(rules.setMode(this.lobby, this.me.id, mode))) this.guests().forEach((id) => this.readySoon(id));
  }

  setAccess(access: rules.Access): void {
    this.apply(rules.setAccess(this.lobby, this.me.id, access));
  }

  setDifficulty(seat: number, difficulty: Difficulty): void {
    this.apply(rules.setDifficulty(this.lobby, this.me.id, seat, difficulty));
  }

  setReady(ready: boolean): void {
    this.set(rules.setReady(this.lobby, this.me.id, ready));
    if (!ready || this.lobby.hostId === this.me.id) return;
    this.later(1500, () => {
      if (rules.waitingOn(this.lobby).length === 0) this.startAs(this.lobby.hostId);
    });
  }

  startMatch(): void {
    this.startAs(this.me.id);
  }

  sendChat(text: string): void {
    const line = text.trim().slice(0, 200);
    if (line) this.say(this.me.id, line);
  }

  addFriend(id: string): void {
    const person = this.person(id);
    if (person.friend === 'asks') {
      person.friend = 'yes';
      this.changed();
      return this.notice(`You and ${person.name} are now friends.`);
    }
    person.friend = 'sent';
    this.changed();
    // Not tied to the lobby, so leaving it does not stop the answer.
    window.setTimeout(() => {
      person.friend = 'yes';
      this.changed();
      this.notice(`${person.name} accepted. You're friends now.`);
    }, 3500);
  }

  ignoreRequest(id: string): void {
    this.person(id).friend = 'no';
    this.changed();
  }

  /** Any code finds somebody, because nobody here is real. */
  findByFriendCode(text: string): { person: Person } | { error: string } {
    const code = text.toUpperCase().replace(/[\s-]/g, '');
    if (!/^[A-Z0-9]{8}$/.test(code)) return { error: 'Friend codes are 8 letters or numbers.' };
    if (code === this.friendCode) return { error: "That's your own code." };
    const id = `code-${code}`;
    if (!this.people.has(id)) {
      this.people.set(id, { id, name: `Player ${code.slice(-4)}`, state: 'online', now: 'idle', friend: 'no' });
    }
    return { person: this.describe(this.person(id)) };
  }

  /** Demo only, to try the invite message. */
  sendMeAnInvite(): void {
    const juno = this.person('juno');
    if (rules.seatOf(this.lobby, 'juno') >= 0) return this.notice('Juno is already here.');
    juno.now = 'lobby';
    this.changed();
    this.listener?.invited(this.describe(juno), 'team');
  }

  private startAs(byId: string): void {
    const started = rules.start(this.lobby, byId, newSeed());
    if ('error' in started) return this.notice(started.error);
    this.listener?.matchStarting(createOfflineSession(started.setup, this.me.id, loadDifficulty()));
    // Everyone has to ready up again for the next match.
    let { lobby } = this;
    for (const { id } of rules.players(lobby)) lobby = rules.setReady(lobby, id, false);
    this.set(lobby);
    if (lobby.hostId === this.me.id) this.guests().forEach((id) => this.readySoon(id));
  }

  private newLobby(): Lobby {
    return rules.createLobby({ id: crypto.randomUUID(), code: rules.makeCode(), host: this.me, difficulty: loadDifficulty() });
  }

  private enter(lobby: Lobby): void {
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers.clear();
    this.invites.clear();
    this.chat = [];
    this.set(lobby);
  }

  private apply(result: rules.Result): boolean {
    if ('error' in result) {
      this.notice(result.error);
      return false;
    }
    this.set(result.lobby);
    return true;
  }

  private set(lobby: Lobby): void {
    this.lobby = lobby;
    this.changed();
  }

  private changed(): void {
    this.listener?.changed();
  }

  private notice(text: string): void {
    this.listener?.notice(text);
  }

  private say(id: string, text: string): void {
    const speaker = rules.players(this.lobby).find((p) => p.id === id);
    if (!speaker) return;
    this.chat = [...this.chat, { id, name: speaker.name, text }].slice(-50);
    this.changed();
  }

  private readySoon(id: string): void {
    this.later(2600, () => this.set(rules.setReady(this.lobby, id, true)));
  }

  private guests = (): string[] => rules.players(this.lobby).flatMap(({ id }) => (id === this.me.id ? [] : id));

  private sendGuestsHome(): void {
    this.guests().forEach((id) => this.sendHome(id));
  }

  private sendHome(id: string): void {
    const person = this.person(id);
    person.now = person.before ?? person.now;
  }

  /** Belongs to the current lobby, and stops when the player leaves it. */
  private later(ms: number, act: () => void): void {
    const timer = window.setTimeout(() => {
      this.timers.delete(timer);
      act();
    }, ms);
    this.timers.add(timer);
  }

  private person(id: string): Character {
    const person = this.people.get(id);
    if (!person) throw new Error(`Nobody has the id ${id}`);
    return person;
  }

  private list(matches: (c: Character) => boolean): Person[] {
    return [...this.people.values()].filter(matches).map((c) => this.describe(c));
  }

  private describe({ id, name, state, friend, met, minutes, now }: Character): Person {
    const here = rules.seatOf(this.lobby, id) >= 0;
    return { id, name, state, friend, met, minutes, where: here ? 'here' : now, invited: this.invites.has(id) };
  }
}
