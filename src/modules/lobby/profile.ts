import { lobbyRules } from '@contracts';
import type { Difficulty } from '@contracts';

/** The guest's name, kept in this browser so nobody has to sign up to play. */
const KEY = '1k.lobby.name';
const IDENTITY_KEY = '1k.lobby.player';
const PLAYED_KEY = '1k.lobby.played';
/** Missing until the player picks one. */
const DIFFICULTY_KEY = '1k.lobby.computer';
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

/** Until they finish a match, or use the lobby. False where storage is blocked, so nobody is a newcomer every time. */
export function isNewcomer(): boolean {
  try {
    if (localStorage.getItem(PLAYED_KEY)) return false;
    localStorage.setItem(PLAYED_KEY, '');
    return true;
  } catch {
    return false;
  }
}

export function markPlayed(): void {
  try {
    localStorage.setItem(PLAYED_KEY, '1');
  } catch {
    // See loadName.
  }
}

/** What computer players start on: the last choice, and easy before there is one. */
export function loadDifficulty(): Difficulty {
  try {
    const saved = localStorage.getItem(DIFFICULTY_KEY) ?? '';
    if (Object.hasOwn(lobbyRules.DIFFICULTIES, saved)) return saved as Difficulty;
  } catch {
    // See loadName.
  }
  return 'easy';
}

export function rememberDifficulty(difficulty: Difficulty): void {
  try {
    localStorage.setItem(DIFFICULTY_KEY, difficulty);
  } catch {
    // See loadName.
  }
}
