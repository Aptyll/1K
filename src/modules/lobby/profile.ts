import { lobbyRules } from '@contracts';

/** The guest's name, kept in this browser so nobody has to sign up to play. */
const KEY = '1k.lobby.name';
const IDENTITY_KEY = '1k.lobby.player';
const VISITED_KEY = '1k.lobby.visited';
const FIRST = ['Copper', 'Mossy', 'Swift', 'Quiet', 'Sunny', 'Rusty', 'Wild', 'Bright', 'Lucky', 'Stormy'];
const SECOND = ['Fern', 'Rivet', 'Acorn', 'Piston', 'Thistle', 'Rotor', 'Bramble', 'Beacon', 'Willow', 'Magnet'];

const pick = (words: readonly string[]): string => words[Math.floor(Math.random() * words.length)]!;

/** The saved name, or a new made-up one. */
export function loadName(): string {
  try {
    const saved = lobbyRules.cleanName(localStorage.getItem(KEY) ?? '');
    if (saved) return saved;
  } catch {
    // Storage can be blocked. The game still works with a new name each visit.
  }
  const name = `${pick(FIRST)} ${pick(SECOND)}`;
  saveName(name);
  return name;
}

export function saveName(name: string): void {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    // See loadName.
  }
}

export interface Identity {
  id: string;
  /** Proves to the server that this is the same player. Never shown or shared. */
  secret: string;
}

/** This browser's player. There is no account, so clearing the browser makes a new one. */
export function loadIdentity(): Identity {
  try {
    const saved = JSON.parse(localStorage.getItem(IDENTITY_KEY) ?? 'null') as Partial<Identity> | null;
    if (typeof saved?.id === 'string' && typeof saved.secret === 'string') return { id: saved.id, secret: saved.secret };
  } catch {
    // Unreadable or blocked, so a new one it is.
  }
  const identity = { id: crypto.randomUUID(), secret: `${crypto.randomUUID()}${crypto.randomUUID()}` };
  try {
    localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  } catch {
    // See loadName.
  }
  return identity;
}

/** True once per browser. False where storage is blocked, so nobody is a newcomer every time. */
export function firstVisit(): boolean {
  try {
    if (localStorage.getItem(VISITED_KEY)) return false;
    localStorage.setItem(VISITED_KEY, '1');
    return true;
  } catch {
    return false;
  }
}
