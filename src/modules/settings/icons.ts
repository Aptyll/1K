/** Drawn for this game on a 24 x 24 grid: robot angles on the left, a leaf curve on the right. */
export const ICONS = {
  menu: '<path d="M4 5h16l-2 3H4zM4 10.5h13v3H4zM4 16h16v0q0 3-3 3H4z"/>',
  graphics: '<path fill-rule="evenodd" d="M5 4h14q3 0 3 3v7q0 3-3 3H5l-3-3V7zm0 3v7h7l4-7z"/><path d="M8 19h8v2H8z"/>',
  audio: '<path d="M3 9l3-1 6-5v18l-6-5-3-1zM15 8q4 4 0 8v-2.500q1.500-1.500 0-3zM17.500 4.500q7 7.500 0 15V17q4-5 0-10z"/>',
  controls: '<path fill-rule="evenodd" d="M6 6l4-4h4q5 0 5 5v9q0 6-6.500 6T6 16zm5-1v5h2.500V5z"/>',
  keys: '<path fill-rule="evenodd" d="M2 8l3-3h14q3 0 3 3v8q0 3-3 3H5l-3-3zm3.500 0v2.500H8V8zm4.200 0v2.500h2.500V8zm4.200 0v2.500h2.500V8zM7 13.500V16h10v-2.500z"/>',
  gameplay: '<path d="M5 2h2.500v20H5zM9 3l5 2h7q-3 3.500 0 7h-7l-5 2z"/>',
  interface: '<path fill-rule="evenodd" d="M2 12Q7 5 12 5t10 7q-5 7-10 7T2 12zm6 0l2-4h4q2 1.500 2 4t-2 4h-4z"/>',
} as const;
