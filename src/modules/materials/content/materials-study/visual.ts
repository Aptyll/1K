import type { VisualDef } from '@contracts';
import model from './materials-study.glb?url';

/** Every look side by side, for tuning them. Made by tools/art/materials-study.py. */
export default { id: 'materials-study', kind: 'prop', model, galleryOnly: true } satisfies VisualDef;
