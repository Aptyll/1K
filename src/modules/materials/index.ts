import type { GameModule, MaterialLibrary } from '@contracts';
import { indexOf, isTransparent, shaderConstants } from './looks';
import shading from './shading.wgsl?raw';
import looks from './looks.wgsl?raw';

const library: MaterialLibrary = {
  wgsl: [shaderConstants(), shading, looks].join('\n'),
  indexOf,
  isTransparent,
};

export default { id: 'materials', services: { materials: () => library } } satisfies GameModule;
