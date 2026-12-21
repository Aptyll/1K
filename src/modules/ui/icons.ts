import type { Side } from '@contracts';

/** Robots are assembled from flat, symmetrical plates. Nature is grown, curved and slightly uneven. */
export const SIGIL: Record<Side, string> = {
  robots: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill-rule="evenodd" d="M6 4h12l3 3v7l-3 3H6l-3-3V7zM6.5 8.5v3.5h11V8.5z"/><path d="M7 18.5h10v2.5H7zM8 9.300h2.5v1.900H8zM13.5 9.300H16v1.900h-2.5z"/></svg>`,
  nature: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M11.2 21.5C11.8 17 11 14.5 8.6 12.6 5 12.9 2.3 10.3 2 5.8c4.6-.3 7.7 1.7 8.6 5 .5-4.7 4-8.2 10.9-8.6.6 6.5-2.7 10.7-8.3 11.2.7 2.3.8 4.8.4 8.1z"/></svg>`,
};

export const GOLD = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M8 4h8l6 8-6 8H8l-6-8z"/><path class="shade" d="M9.5 8h5l3 4-3 4h-5l-3-4z"/></svg>`;
