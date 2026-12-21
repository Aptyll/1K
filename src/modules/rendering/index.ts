import type { GameModule } from '@contracts';
import { createRenderer } from './renderer';

export default { id: 'rendering', services: { renderer: createRenderer } } satisfies GameModule;
