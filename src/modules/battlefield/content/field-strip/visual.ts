import type { VisualDef } from '@contracts';

/** Placeholder. */
export default {
  id: 'field-strip',
  kind: 'prop',
  parts: [
    { shape: 'box', size: [6.8, 0.06, 11.8], at: [0, 0.03, 0], color: '#8c8c8c' },
    { shape: 'box', size: [6.8, 0.06, 5.4], at: [0, 0.03, -9.5], color: '#6f6f6f' },
    { shape: 'box', size: [6.8, 0.06, 5.4], at: [0, 0.03, -15.5], color: '#6f6f6f' },
    { shape: 'box', size: [6.8, 0.06, 5.4], at: [0, 0.03, 9.5], color: '#6f6f6f' },
  ],
} satisfies VisualDef;
