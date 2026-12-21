import type { GameModule } from '@contracts';
import { createSimulation } from './simulation';

export default { id: 'rules', services: { simulation: createSimulation } } satisfies GameModule;
