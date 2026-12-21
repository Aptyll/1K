import type { Role, Side } from '@contracts';

/**
 * One silhouette per role and side, each facing the enemy. Robots are separate shells around an amber heart.
 * Nature is overlapping curves with a blossom. `.glow` is the one accent.
 */
const PATHS: Record<Side, Record<Role, string>> = {
  robots: {
    tank: `<path d="M30 4c9 5 14 13 14 23 0 4-1 8-2 11l-7-1c1-3 2-7 2-10 0-8-4-14-10-18z"/>
      <path d="M5 33c0-12 7-20 18-20 6 3 10 9 10 15 0 3 0 5-1 7H5z"/><path d="M8 38h8l-2 7H7zM22 38h8l1 7h-8z"/>
      <circle class="glow" cx="21" cy="26" r="5"/>`,
    runner: `<path d="M17 3l17 8-17 7 5-7z"/><path d="M6 11l8-3v6z"/>
      <path d="M27 17l17 8-17 7 5-7zM16 25l8-3v6z"/><path d="M15 31l17 7-17 8 5-8zM4 38l8-3v6z"/>
      <circle class="glow" cx="25" cy="11" r="2.2"/><circle class="glow" cx="35" cy="25" r="2.2"/><circle class="glow" cx="23" cy="38.5" r="2.2"/>`,
    shooter: `<path d="M2 15l7-6h11l4 4v9l-4 4H8l-6-5z"/><path d="M26 15h17l4 2.5-4 2.5H26z"/>
      <path d="M31 11h3v13h-3zM38 12h3v11h-3z"/><path d="M10 28h6l-1 8-5 9H5l5-10zM17 28h5l8 17h-6z"/>
      <circle class="glow" cx="13" cy="17.5" r="4"/>`,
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
    runner: `<path d="M23 10c3-7 11-10 20-8-2 8-10 13-20 8zM28 12l-4 6h4l4-6z"/><path d="M35 10l3 6h4l-3-8z"/>
      <path d="M2 23c3-7 11-10 20-8-2 8-10 13-20 8zM7 25l-4 6h4l4-6z"/><path d="M14 23l3 6h4l-3-8z"/>
      <path d="M22 37c3-7 11-10 20-8-2 8-10 13-20 8zM27 39l-4 6h4l4-6z"/><path d="M34 37l3 6h4l-3-8z"/>
      <circle class="glow" cx="29" cy="8" r="2.2"/><circle class="glow" cx="8" cy="21" r="2.2"/><circle class="glow" cx="28" cy="35" r="2.2"/>`,
    shooter: `<path d="M24 35C13 33 9 25 12 16c8 2 13 8 12 19zM26 35c-4-10-1-19 9-24 7 8 4 20-9 24z"/>
      <path d="M13 37c8-2 16-2 24 0l8 8H34l-6-4-3 4h-3l-3-4-6 4H3z"/>
      <circle class="glow" cx="23" cy="12" r="4.2"/><circle class="glow" cx="13" cy="7" r="3"/><circle class="glow" cx="4.5" cy="11" r="2.2"/>`,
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

/** The core's shield keeps a building here from harm. */
export const SHIELD = `<span class="glyph">${svg(24, '<path d="M12 2l8 3v7c0 5-3 8-8 10-5-2-8-5-8-10V5z"/>')}</span>`;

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
