import type { Role, Side } from '@contracts';

/**
 * One silhouette per role and side, each facing the enemy. Robots are separate shells around an amber heart.
 * Nature is overlapping curves with a blossom. `.glow` is the one accent.
 */
const PATHS: Record<Side, Record<Role, string>> = {
  robots: {
    tank: `<path d="M29 5c9 4 14 11 14 19s-5 15-14 19l-3-5c6-3 9-8 9-14s-3-11-9-14z"/>
      <path d="M9 14c4-4 9-5 15-4 4 4 6 9 6 14 0 4-1 8-4 11H11c-4-3-6-7-6-11 0-4 1-7 4-10z"/>
      <path d="M8 37h6l-1 6H7zM19 37h6l1 6h-7z"/><circle class="glow" cx="18" cy="23" r="5"/>`,
    runner: `<path d="M17 3l17 8-17 7 5-7z"/><path d="M6 11l8-3v6z"/>
      <path d="M27 17l17 8-17 7 5-7zM16 25l8-3v6z"/><path d="M15 31l17 7-17 8 5-8zM4 38l8-3v6z"/>
      <circle class="glow" cx="25" cy="11" r="2.2"/><circle class="glow" cx="35" cy="25" r="2.2"/><circle class="glow" cx="23" cy="38.5" r="2.2"/>`,
    shooter: `<path d="M3 12c5 0 9 2 12 5l31 4-31 5c-6 1-10-2-12-14z"/>
      <path d="M17 28l4-1 1 6-6 11h-4zM25 27l4-1 7 18h-4z"/><path d="M26 13h3v4h-3zM32 14h3v4h-3z"/>
      <circle class="glow" cx="14" cy="20.5" r="3.6"/>`,
    giant: `<path d="M4 15c1-7 6-11 13-11l-2 13-9 3zM44 15c-1-7-6-11-13-11l2 13 9 3z"/><path d="M20 3h8l1 6-5 3-5-3z"/>
      <path d="M17 14l7 2 7-2 1 11-5 5h-6l-5-5z"/><path d="M4 22l6-1 1 11-3 4-5-3zM44 22l-6-1-1 11 3 4 5-3z"/>
      <path d="M15 30l7 3-1 12h-9zM33 30l-7 3 1 12h9z"/><circle class="glow" cx="24" cy="21.5" r="4.2"/>`,
    harvester: `<path d="M10 9h13v13H5zM25 9h13l5 13H25zM4 24h19v13H0zM25 24h19l4 13H25z"/><path d="M20 39h8v5h-8z"/>
      <circle class="glow" cx="24" cy="23" r="5"/>`,
  },
  nature: {
    tank: `<path d="M12 21C14 12 22 7 31 8c9 1 15 8 15 17 0 4-1 7-3 9H16c-3-3-5-8-4-13z"/>
      <path d="M16 34h7l-1 9h-6zM34 34h7l1 9h-6z"/><path d="M14 20c-7-1-11 3-12 10 3-3 5-4 7-3-2 2-2 4-1 6 5 1 9-2 10-7z"/>
      <path class="cut" d="M21 12c5 4 7 11 6 19M31 9c5 5 7 13 6 22"/><circle class="glow" cx="15" cy="23.5" r="2.4"/>`,
    runner: `<path d="M31 2C22 2 15 5 12 12c8 2 16-1 19-10zM30 10l6 5-8-1z"/><path d="M20 17C12 17 5 20 2 27c8 2 15-1 18-10zM20 25l6 5-8-1z"/>
      <path d="M37 24c-9 0-16 3-19 11 8 2 16-1 19-11zM36 33l7 6-9-2z"/>
      <circle class="glow" cx="18" cy="9.5" r="1.9"/><circle class="glow" cx="8" cy="24.5" r="1.9"/><circle class="glow" cx="24" cy="32.5" r="1.9"/>`,
    shooter: `<path d="M30 45c2-8 2-13-1-18l5-2c4 6 4 12 2 20z"/><path d="M33 44c3-5 7-7 12-7-1 5-5 8-12 7zM31 43c-4-5-8-6-13-5 2 5 7 7 13 5z"/>
      <path d="M17 17c5-6 13-8 21-4 5 3 6 9 3 13-6 5-15 5-21 1 3-2 3-6-3-10z"/>
      <path class="cut" d="M27 12c3 4 4 9 2 16"/><circle class="glow" cx="8" cy="14" r="5"/>`,
    giant: `<path d="M24 2c-4 3-5 6-4 9 3 1 6 1 8 0 1-3 0-6-4-9z"/><path d="M4 20C4 10 11 7 24 11c13-4 20-1 20 9-6 4-13 5-20 3-7 2-14 1-20-3z"/>
      <path d="M4 23l8 2c1 6 0 11-3 16l-7 1c3-6 3-12 2-19zM44 23l-8 2c-1 6 0 11 3 16l7 1c-3-6-3-12-2-19z"/>
      <path d="M15 26c6 1 12 1 18 0 0 7 1 13 3 19h-9l-3-8-3 8h-9c2-6 3-12 3-19z"/>
      <circle class="glow" cx="24" cy="18" r="3.6"/>`,
    harvester: `<path d="M24 24C16 20 14 11 24 3c10 8 8 17 0 21z"/><path d="M22 25C13 26 6 21 5 10c11 0 18 6 17 15zM26 25c9 1 16-4 17-15-11 0-18 6-17 15z"/>
      <path d="M21 26c-6 6-13 7-20 3 5-6 13-8 20-3zM27 26c6 6 13 7 20 3-5-6-13-8-20-3z"/><path d="M22 30h4l1 8 9 6H12l9-6z"/>
      <circle class="glow" cx="24" cy="25" r="4.6"/>`,
  },
};

const svg = (box: number, body: string): string => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true">${body}</svg>`;

export const roleIcon = (side: Side, role: Role): string =>
  `<span class="role" data-side="${side}">${svg(48, PATHS[side][role])}</span>`;

export const GOLD = `<span class="gold">${svg(24, '<path d="M8 4h8l6 8-6 8H8l-6-8z"/><path class="shade" d="M9.5 8h5l3 4-3 4h-5l-3-4z"/>')}</span>`;
export const LINK = `<span class="link">${svg(24, '<path d="M2 8h9v8H2zM13 8h9v8h-9z"/><path d="M9 10.5h6v3H9z"/>')}</span>`;

export type ActionIcon = 'attack-move' | 'move' | 'hold' | 'stop' | 'upgrade' | 'sell';
const ACTIONS: Record<ActionIcon, string> = {
  'attack-move': '<path d="M4 20l2-5 9-11 5-1-1 5-11 9zM5 13l6 6-2 2-6-6z"/>',
  move: '<path d="M3 9h9V4l9 8-9 8v-5H3z"/>',
  hold: '<path d="M12 2l8 3v7c0 5-3 8-8 10-5-2-8-5-8-10V5z"/>',
  stop: '<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z"/>',
  upgrade: '<path d="M12 3l9 9h-5v3H8v-3H3zM8 17h8v4H8z"/>',
  sell: '<path d="M12 21l-9-9h5V3h8v9h5z"/>',
};
export const actionIcon = (action: ActionIcon): string => `<span class="glyph">${svg(24, ACTIONS[action])}</span>`;
