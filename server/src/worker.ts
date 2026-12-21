import { DurableObject } from 'cloudflare:workers';
import { ONLINE_VERSION, lobbyRules } from '@contracts';
import type { ServerMessage } from '@contracts';
import { readMessage } from './check';
import { Room } from './room';
import type { SavedRoom } from './room';

interface Env {
  ROOMS: DurableObjectNamespace<RoomObject>;
  ALLOWED_ORIGINS: string;
}

/** What a connection remembers while the room sleeps. */
interface Connection {
  playerId: string | null;
  /** Set for whoever opens a new lobby. */
  newCode: string | null;
}

/** Often enough that waiting for the server is hard to notice. */
const ADVANCE_EVERY_MS = 100;
const MAX_MESSAGE = 4096;
const MAX_CONNECTIONS = 12;
/** A player may send this many messages at once, and then this many a second. */
const BURST = 60;
const PER_SECOND = 20;

const isTaken = (response: Response): boolean => response.status === 409;

export default {
  async fetch(request, env): Promise<Response> {
    const [, area, name = ''] = new URL(request.url).pathname.split('/');
    if (area !== 'room') return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (!env.ALLOWED_ORIGINS.split(',').includes(request.headers.get('Origin') ?? '')) {
      return new Response('This page may not connect', { status: 403 });
    }
    const connect = (code: string, isNew: boolean) => {
      const headers = new Headers(request.headers);
      headers.set('X-New-Code', isNew ? code : '');
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(request, { headers }));
    };
    if (name !== 'new') {
      const code = lobbyRules.readCode(name);
      return code ? connect(code, false) : new Response('Not a room code', { status: 400 });
    }
    // Two lobbies getting the same code is very unlikely, so a few tries are plenty.
    for (let i = 0; i < 4; i++) {
      const response = await connect(lobbyRules.makeCode(secureRandom), true);
      if (!isTaken(response)) return response;
    }
    return new Response('No free room', { status: 503 });
  },
} satisfies ExportedHandler<Env>;

const randomInteger = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!;
const secureRandom = (): number => randomInteger() / 2 ** 32;

async function hash(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Connects one `Room` to its players' WebSockets, and saves it so that it can sleep between messages. */
export class RoomObject extends DurableObject<Env> {
  private room: Room;
  /** What storage holds now. Writes are metered, so only changes are written. */
  private stored = '';
  private alarmAt: number | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly allowance = new WeakMap<WebSocket, { left: number; at: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.room = this.createRoom(null);
    void ctx.blockConcurrencyWhile(async () => {
      this.room = this.createRoom((await ctx.storage.get<SavedRoom>('room')) ?? null);
      this.stored = JSON.stringify(this.room.state);
      this.alarmAt = await ctx.storage.getAlarm();
    });
  }

  override async fetch(request: Request): Promise<Response> {
    const newCode = request.headers.get('X-New-Code') || null;
    if (newCode && (this.room.state || this.ctx.getWebSockets().length)) return new Response('Taken', { status: 409 });
    if (this.ctx.getWebSockets().length >= MAX_CONNECTIONS) return new Response('Full', { status: 429 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ playerId: null, newCode } satisfies Connection);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(socket: WebSocket, data: string | ArrayBuffer): Promise<void> {
    if (typeof data !== 'string' || data.length > MAX_MESSAGE || !this.mayTalk(socket)) {
      return socket.close(1008, 'Too much');
    }
    const { playerId, newCode } = socket.deserializeAttachment() as Connection;
    const message = readMessage(data, playerId ?? '');
    if (!message) return;
    if (message.type === 'hello') {
      if (playerId) return;
      if (message.version !== ONLINE_VERSION) return this.refuse(socket, 'The game was updated. Reload the page.');
      const proof = await hash(message.secret);
      const others = this.ctx.getWebSockets().filter((other) => other !== socket && this.playerOf(other) === message.id);
      // Attached first, so that the room can already talk to this player.
      socket.serializeAttachment({ playerId: message.id, newCode: null } satisfies Connection);
      const { id, name, difficulty } = message;
      const error = this.room.enter({ id, name, proof, difficulty }, newCode ?? undefined);
      if (error) {
        socket.serializeAttachment({ playerId: null, newCode: null } satisfies Connection);
        return this.refuse(socket, error);
      }
      // The same player in a second tab: the newest one counts.
      for (const other of others) {
        other.serializeAttachment({ playerId: null, newCode: null } satisfies Connection);
        this.refuse(other, 'You opened the game somewhere else.');
      }
    } else if (playerId) {
      this.room.receive(playerId, message);
      if (message.type === 'goodbye') socket.close(1000, 'Goodbye');
    }
    await this.settle();
  }

  override async webSocketClose(socket: WebSocket): Promise<void> {
    const id = this.playerOf(socket);
    if (!id || this.ctx.getWebSockets().some((other) => other !== socket && this.playerOf(other) === id)) return;
    this.room.dropped(id);
    await this.settle();
  }

  override webSocketError(socket: WebSocket): Promise<void> {
    return this.webSocketClose(socket);
  }

  override async alarm(): Promise<void> {
    this.alarmAt = null;
    await this.settle();
  }

  private createRoom(saved: SavedRoom | null): Room {
    return new Room((id, message) => this.sendTo(id, message), randomInteger, () => Date.now(), saved);
  }

  private playerOf(socket: WebSocket): string | null {
    return (socket.deserializeAttachment() as Connection | null)?.playerId ?? null;
  }

  private sendTo(id: string, message: ServerMessage): void {
    for (const socket of this.ctx.getWebSockets()) {
      if (this.playerOf(socket) !== id) continue;
      if (message.type === 'closed') this.refuse(socket, message.reason);
      else socket.send(JSON.stringify(message));
    }
  }

  private refuse(socket: WebSocket, reason: string): void {
    socket.send(JSON.stringify({ type: 'closed', reason } satisfies ServerMessage));
    socket.close(1000, 'Closed');
  }

  private mayTalk(socket: WebSocket): boolean {
    const now = Date.now();
    const { left, at } = this.allowance.get(socket) ?? { left: BURST, at: now };
    const next = Math.min(BURST, left + ((now - at) / 1000) * PER_SECOND) - 1;
    this.allowance.set(socket, { left: next, at: now });
    return next >= 0;
  }

  /** After anything happened: gives up old seats, saves the room, and runs the clock only during a match. */
  private async settle(): Promise<void> {
    const lookAgainAt = this.room.sweep();
    if (this.room.playing && !this.timer) {
      this.timer = setInterval(() => {
        this.room.advance();
        if (!this.room.playing) this.stopClock();
      }, ADVANCE_EVERY_MS);
    } else if (!this.room.playing) this.stopClock();

    const state = JSON.stringify(this.room.state);
    if (state !== this.stored) {
      this.stored = state;
      if (this.room.state) await this.ctx.storage.put('room', this.room.state);
      else await this.ctx.storage.deleteAll();
    }
    if (lookAgainAt !== this.alarmAt) {
      this.alarmAt = lookAgainAt;
      if (lookAgainAt !== null) await this.ctx.storage.setAlarm(lookAgainAt);
      else await this.ctx.storage.deleteAlarm();
    }
  }

  private stopClock(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
