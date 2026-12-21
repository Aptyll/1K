/**
 * Measures how hard each computer level is for simulated people, and prints how often they win.
 *
 *   node tools/playtest.mjs [matches per cell] [TUNING overrides as JSON]
 *   node tools/playtest.mjs 30 '{"bots":{"normal":{"mistakes":0.94}}}'
 *
 * These people are simple: they build at random, never give orders and never learn. Compare versions and
 * levels with them, but only real players can say whether a level feels right. With 30 matches a cell, a
 * result can be about 18 points off.
 */
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const OUT = fileURLToPath(new URL('../node_modules/.cache/playtest/', import.meta.url));
const [count = '20', overrides = '{}'] = isMainThread ? process.argv.slice(2) : workerData;

/** `seconds` between actions, share of `harvesters`, chance to `upgrade` instead of building. */
const PEOPLE = {
  casual: { seconds: 8, harvesters: 0.2, upgrade: 0.25 },
  'no harvesters': { seconds: 8, harvesters: 0, upgrade: 0.25 },
  'one unit type': { seconds: 8, harvesters: 0.2, upgrade: 0.25, oneType: true },
  learner: { seconds: 3, harvesters: 0.3, upgrade: 0.5, nearHome: true },
};

if (isMainThread) {
  const { build } = await import('vite');
  await build({
    logLevel: 'error',
    build: {
      outDir: OUT, emptyOutDir: true, minify: false, target: 'node22',
      lib: { entry: fileURLToPath(new URL('../src/modules/rules/lab.ts', import.meta.url)), formats: ['es'], fileName: () => 'lab.mjs' },
    },
  });
}
const { TUNING, createSimulation } = await import(`${OUT}lab.mjs`);
const merge = (into, from) => {
  for (const [key, value] of Object.entries(from)) {
    if (value && typeof value === 'object') merge(into[key], value);
    else into[key] = value;
  }
};
merge(TUNING, JSON.parse(overrides));

/** The same numbers every run, so that two versions can be compared. */
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** One person on the robots' side, as in a first match, against one computer level. */
function play(person, difficulty, seed) {
  const random = createRandom(seed);
  const pick = (from) => from[Math.floor(random() * from.length)];
  const simulation = createSimulation({
    seed,
    players: [
      { id: 'person', name: 'Person', side: 'robots', control: 'human' },
      { id: 'computer', name: 'Computer', side: 'nature', control: 'bot', difficulty },
    ],
  });
  const { state, buildOptions } = simulation;
  const options = buildOptions.filter(({ side }) => side === 'robots');
  const favourite = pick(['tank', 'runner', 'shooter']);
  const every = person.seconds * 20;

  function decide() {
    const wantsHarvester = random() < person.harvesters;
    const { gold } = state.players[0];
    const wanted = options.filter(({ role, cost }) =>
      cost <= gold && (role === 'harvester') === wantsHarvester && (wantsHarvester || !person.oneType || role === favourite));
    if (wanted.length === 0) return [];
    const { building, role } = pick(wanted);
    const plots = [];
    // More numbers than there are plots: the simulation refuses the rest.
    for (let plot = 0; plot < 100; plot++) if (simulation.previewBuild('person', building, plot).fits) plots.push(plot);
    const upgradable = state.buildings.find((b) => b.ownerId === 'person' && b.role === role && b.upgradeCost !== null);
    if (upgradable && (plots.length === 0 || random() < person.upgrade)) {
      return [{ type: 'upgrade', playerId: 'person', buildingId: upgradable.id }];
    }
    if (plots.length === 0) return [];
    const at = person.nearHome ? random() * random() : random();
    return [{ type: 'build', playerId: 'person', building, plot: plots[Math.floor(at * plots.length)] }];
  }

  let firstToLose = null;
  while (!state.winner) {
    for (const event of simulation.step(state.tick % every === every / 2 ? decide() : [])) {
      if (event.type === 'shield-broken') firstToLose ??= event.side;
    }
  }
  return { won: state.winner === 'robots', minutes: state.tick / 1200, cameBack: firstToLose === state.winner };
}

const cells = Object.keys(TUNING.bots).flatMap((level) => Object.keys(PEOPLE).map((name) => ({ level, name })));

function playCell({ level, name }) {
  const results = Array.from({ length: Number(count) }, (_, i) => play(PEOPLE[name], level, i + 1));
  const mean = (value) => results.reduce((sum, r) => sum + value(r), 0) / results.length;
  const share = (test) => `${Math.round(100 * mean((r) => (test(r) ? 1 : 0)))}%`.padStart(5);
  return [
    level.padEnd(9), name.padEnd(15), 'wins', share((r) => r.won), '  minutes', mean((r) => r.minutes).toFixed(1).padStart(4),
    '  first shield lost, match won', share((r) => r.cameBack),
  ].join(' ');
}

if (!isMainThread) {
  parentPort.on('message', (index) => parentPort.postMessage([index, playCell(cells[index])]));
} else {
  const waiting = cells.map((_, index) => index);
  const lines = [];
  await Promise.all(
    Array.from({ length: Math.min(availableParallelism(), waiting.length) }, () => new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: [count, overrides] });
      const next = () => {
        const index = waiting.shift();
        if (index === undefined) resolve(worker.terminate());
        else worker.postMessage(index);
      };
      worker.on('error', reject);
      worker.on('message', ([index, line]) => {
        lines[index] = line;
        next();
      });
      next();
    })),
  );
  console.log(lines.join('\n'));
}
