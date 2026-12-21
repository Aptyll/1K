import type { BuildingStats } from '../../stats';

export default {
  id: 'robot-foundry',
  name: 'Foundry',
  side: 'robots',
  cost: 100,
  spawns: 'robot-scout',
  spawnEvery: 6,
} satisfies BuildingStats;
