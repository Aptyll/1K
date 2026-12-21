/** The guest's name, kept in this browser so nobody has to sign up to play. */
const KEY = '1k.lobby.name';
const VISITED_KEY = '1k.lobby.visited';
const MAX_NAME = 16;
const FIRST = ['Copper', 'Mossy', 'Swift', 'Quiet', 'Sunny', 'Rusty', 'Wild', 'Bright', 'Lucky', 'Stormy'];
const SECOND = ['Fern', 'Rivet', 'Acorn', 'Piston', 'Thistle', 'Rotor', 'Bramble', 'Beacon', 'Willow', 'Magnet'];

/** Null if nothing readable is left. */
export function cleanName(text: string): string | null {
  const name = text.replace(/[\p{C}\s]+/gu, ' ').trim();
  return [...name].slice(0, MAX_NAME).join('').trim() || null;
}

const pick = (words: readonly string[]): string => words[Math.floor(Math.random() * words.length)]!;

/** The saved name, or a new made-up one. */
export function loadName(): string {
  try {
    const saved = cleanName(localStorage.getItem(KEY) ?? '');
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
