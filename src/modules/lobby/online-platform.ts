import { ONLINE_VERSION, lobbyRules as rules } from '@contracts';
import type { ClientMessage, Difficulty, LobbyAction, ServerMessage } from '@contracts';
import type { ChatLine, Person, Platform, PlatformListener } from './platform';
import { loadDifficulty, loadIdentity, loadName, saveName } from './profile';
import { RemoteChannel } from './remote-channel';
import { createOfflineSession, newSeed } from './session';

/** This tab's lobby, to come back to after a reload. */
const ROOM_KEY = '1k.lobby.room';
/** Waits between tries to reconnect. The server keeps a seat for 15 seconds. */
const RETRY_AFTER_MS = [300, 1000, 2000, 4000, 6000];

/** Real people, through the server in `server/`. Without a connection it still offers matches against the computer. */
export class OnlinePlatform implements Platform {
  readonly me: { id: string; name: string };
  readonly friendCode = '';
  readonly hasFriends = false;
  connection: Platform['connection'] = 'connecting';
  lobby: rules.Lobby;
  chat: ChatLine[] = [];
  private readonly secret: string;
  private socket: WebSocket | null = null;
  /** The room to be in, or null for a new one. */
  private code: string | null = null;
  private entered = false;
  private tries = 0;
  private retryTimer = 0;
  private channel: RemoteChannel | null = null;
  private listener: PlatformListener | null = null;

  constructor(private readonly server: string) {
    const { id, secret } = loadIdentity();
    this.me = { id, name: loadName() };
    this.secret = secret;
    this.lobby = this.soloLobby();
  }

  listen(listener: PlatformListener): void {
    this.listener = listener;
    // Later in this tick, so that an invite link can choose the room first.
    queueMicrotask(() => {
      if (!this.socket) this.connect(readRoom());
    });
  }

  joinCode(text: string): string | null {
    const code = rules.readCode(text);
    if (!code) return 'That is not a complete invite link or code.';
    if (this.connection === 'online' && code === this.lobby.code) return "That's the lobby you're in.";
    this.connect(code);
    return null;
  }

  leaveLobby(): void {
    this.connect(null);
  }

  rename(text: string): void {
    const name = rules.cleanName(text);
    if (name) {
      this.me.name = name;
      saveName(name);
      this.act({ type: 'rename', name });
    }
    this.listener?.changed();
  }

  removePlayer = (id: string): void => this.act({ type: 'remove', id });
  move = (seat: number): void => this.act({ type: 'move', seat });
  setMode = (mode: rules.Mode): void => this.act({ type: 'mode', mode });
  setDifficulty = (seat: number, difficulty: Difficulty): void => this.act({ type: 'difficulty', seat, difficulty });
  setAccess = (access: rules.Access): void => this.act({ type: 'access', access });
  setReady = (ready: boolean): void => this.act({ type: 'ready', ready });
  startMatch = (): void => this.act({ type: 'start' });
  sendChat = (text: string): void => void this.send({ type: 'chat', text });

  // Friends need a place on the server that remembers players. Until then the screen hides them.
  friends = (): Person[] => [];
  requests = (): Person[] => [];
  recent = (): Person[] => [];
  joinFriend(): void {}
  invite(): void {}
  addFriend(): void {}
  ignoreRequest(): void {}
  findByFriendCode = (): { error: string } => ({ error: 'Friends are not ready yet.' });

  /** The match for which the player was told it went out of step, because once is enough. */
  private warnedChannel: RemoteChannel | null = null;

  private act(action: LobbyAction): void {
    if (this.send({ type: 'lobby', action })) return;
    if (action.type === 'start') {
      const started = rules.start(this.lobby, this.me.id, newSeed());
      if ('error' in started) this.listener?.notice(started.error);
      else this.listener?.matchStarting(createOfflineSession(started.setup, this.me.id));
      return;
    }
    const result = rules.act(this.lobby, this.me.id, action);
    if ('error' in result) return this.listener?.notice(result.error);
    this.lobby = result.lobby;
    this.listener?.changed();
  }

  /** False if there is no connection. */
  private send(message: ClientMessage): boolean {
    if (this.connection !== 'online' || !this.socket) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  /** Leaves the current room and goes to another. */
  private connect(code: string | null): void {
    this.send({ type: 'goodbye' });
    this.dropMatch();
    this.chat = [];
    this.tries = 0;
    this.lobby = this.soloLobby();
    this.open(code);
  }

  private open(code: string | null): void {
    window.clearTimeout(this.retryTimer);
    this.code = code;
    this.entered = false;
    this.connection = 'connecting';
    const old = this.socket;
    const socket = new WebSocket(`${this.server}/room/${code ?? 'new'}`);
    this.socket = socket;
    old?.close();
    socket.onopen = () => {
      const { id, name } = this.me;
      const hello: ClientMessage = { type: 'hello', version: ONLINE_VERSION, id, secret: this.secret, name, difficulty: loadDifficulty() };
      socket.send(JSON.stringify(hello));
    };
    // A replaced socket may still deliver something, which no longer counts.
    socket.onmessage = ({ data }) => {
      if (socket === this.socket) this.receive(JSON.parse(String(data)) as ServerMessage);
    };
    socket.onclose = () => {
      if (socket === this.socket) this.lost();
    };
    this.listener?.changed();
  }

  private receive(message: ServerMessage): void {
    switch (message.type) {
      case 'lobby':
        this.entered = true;
        this.connection = 'online';
        this.tries = 0;
        this.lobby = message.lobby;
        this.code = message.lobby.code;
        saveRoom(this.code);
        break;
      case 'chat':
        this.chat = [...this.chat, message].slice(-50);
        break;
      case 'notice':
        return this.listener?.notice(message.text);
      case 'closed':
        return this.refused(message.reason);
      case 'match':
        return this.play(message);
      case 'ticks':
        return this.channel?.receive(message.closedTicks, message.commands);
      case 'match-closed':
        // Also sent to people who come in without a match, and they have nothing to lose.
        if (!this.channel) return;
        this.dropMatch();
        return this.listener?.notice(message.reason);
      case 'out-of-sync':
        if (this.warnedChannel === this.channel) return;
        this.warnedChannel = this.channel;
        console.error(`The players' machines disagree about tick ${message.tick}.`);
        return this.listener?.notice('This match went out of step with the other players. That is a bug in the game.');
    }
    this.listener?.changed();
  }

  private play({ setup, closedTicks, log }: Extract<ServerMessage, { type: 'match' }>): void {
    const channel: RemoteChannel = new RemoteChannel(
      (command) => this.send({ type: 'command', command }),
      () => {
        // Also called when a reconnect replaces this channel, and then the match goes on.
        if (this.channel !== channel) return;
        this.channel = null;
        this.send({ type: 'match-left' });
      },
      (tick, value) => this.send({ type: 'checksum', tick, value }),
    );
    channel.receive(closedTicks, log);
    this.channel = channel;
    this.listener?.matchStarting({ setup, localPlayerId: this.me.id, commands: channel });
  }

  private refused(reason: string): void {
    this.listener?.notice(reason);
    const wasNew = this.code === null;
    this.socket = null;
    // If not even a new lobby is allowed, asking again would not help.
    if (wasNew) this.goOffline();
    else this.connect(null);
  }

  private lost(): void {
    this.socket = null;
    this.connection = 'connecting';
    const wait = RETRY_AFTER_MS[this.tries++];
    if (wait === undefined || (!this.entered && this.tries > 2)) return this.goOffline();
    this.retryTimer = window.setTimeout(() => this.open(this.code), wait);
    this.listener?.changed();
  }

  private goOffline(): void {
    this.connection = 'offline';
    this.dropMatch();
    this.code = null;
    this.chat = [];
    this.lobby = this.soloLobby();
    saveRoom(null);
    this.listener?.changed();
  }

  private dropMatch(): void {
    if (!this.channel) return;
    this.channel = null;
    this.listener?.matchLost();
  }

  private soloLobby(): rules.Lobby {
    return rules.createLobby({ id: 'solo', code: '', host: this.me, difficulty: loadDifficulty() });
  }
}

function readRoom(): string | null {
  try {
    return rules.readCode(sessionStorage.getItem(ROOM_KEY) ?? '');
  } catch {
    return null;
  }
}

function saveRoom(code: string | null): void {
  try {
    if (code) sessionStorage.setItem(ROOM_KEY, code);
    else sessionStorage.removeItem(ROOM_KEY);
  } catch {
    // Blocked storage only means that a reload starts a new lobby.
  }
}
