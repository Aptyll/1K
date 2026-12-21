/**
 * Measures the balance of src/modules/rules with computer players.
 *
 *   node tools/balance.mjs duels
 *   node tools/balance.mjs speed
 *   node tools/balance.mjs matches [per row] [row name filter] [TUNING overrides as JSON]
 */
import { mkdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const OUT = fileURLToPath(new URL('../node_modules/.cache/balance/', import.meta.url));
const [mode = 'matches', count = '20', filter = '', overrides = '{}'] = isMainThread ? process.argv.slice(2) : workerData;

if (isMainThread) {
  const { build } = await import('vite');
  mkdirSync(OUT, { recursive: true });
  await build({
    logLevel: 'error',
    build: {
      outDir: OUT, emptyOutDir: true, minify: false, target: 'node22',
      lib: { entry: fileURLToPath(new URL('../src/modules/rules/lab.ts', import.meta.url)), formats: ['es'], fileName: () => 'lab.mjs' },
    },
  });
}
const { TUNING, UNIT_ROLES, duel, measureTick, playMatch } = await import(`${OUT}lab.mjs`);
const merge = (into, from) => {
  for (const [key, value] of Object.entries(from)) {
    if (value && typeof value === 'object') merge(into[key], value);
    else into[key] = value;
  }
};
merge(TUNING, JSON.parse(overrides));

const { easy, normal, expert } = TUNING.bots;
/** Plays without long pauses, so that a match tests the rules and not the player. */
const steady = TUNING.standIn;
const rows = [
  ...[1, 2, 3, 4].map((i) => [`steady v steady ${i}`, steady, steady]),
  ...[1, 2, 3, 4].map((i) => [`expert v expert ${i}`, expert, expert]),
  ['expert robots v normal', expert, normal], ['normal v expert nature', normal, expert],
  ['normal robots v easy', normal, easy], ['easy v normal nature', easy, normal],
];
const variants = {
  'no harvesters': { harvesters: 0 }, 'greedy': { harvesters: 12 }, 'builds at home': { forward: 0 }, 'builds on border': { forward: 1 },
  'always elite': { elite: 1 }, 'never elite': { elite: 0 },
  'gathers 1 beat': { gatherBeats: 1 }, 'gathers 3 beats': { gatherBeats: 3 },
  ...Object.fromEntries(UNIT_ROLES.map((only) => [`only ${only}`, { only }])),
};
for (const [name, change] of Object.entries(variants)) {
  rows.push([`${name}: robots`, { ...steady, ...change }, steady], [`${name}: nature`, steady, { ...steady, ...change }]);
}

function playRow(index) {
  const [name, robots, nature] = rows[index];
  const results = Array.from({ length: Number(count) }, (_, i) => playMatch(robots, nature, index * 1000 + i + 1));
  const mean = (value) => results.reduce((sum, r) => sum + value(r), 0) / results.length;
  const share = (test) => `${Math.round(100 * mean((r) => (test(r) ? 1 : 0)))}%`.padStart(5);
  return [
    name.padEnd(26), 'robots win', share((r) => r.winner === 'robots'), '  minutes', mean((r) => r.minutes).toFixed(1).padStart(4),
    '  lead changes', mean((r) => r.leadChanges).toFixed(1), '  comebacks', share((r) => r.comeback),
    '  timeouts', share((r) => r.reason === 'time'), '  peak units', Math.round(mean((r) => r.peakUnits)),
    '  first shield', mean((r) => r.firstBreak).toFixed(1), 'decides', share((r) => r.firstBreakLost),
  ].join(' ');
}

if (!isMainThread) {
  parentPort.on('message', (index) => parentPort.postMessage([index, playRow(index)]));
} else if (mode === 'speed') {
  // Rally everyone into one crowd on the border: the most work a tick can be.
  for (const perSide of [75, 150, 220]) console.log(`${perSide * 2} units: ${measureTick(perSide, () => performance.now()).toFixed(2)} ms per tick`);
} else if (mode === 'duels') {
  for (const [a, b] of [['robots', 'nature'], ['robots', 'robots'], ['nature', 'nature']]) {
    console.log(`${a} (row) v ${b}`.padEnd(24) + UNIT_ROLES.map((role) => role.padStart(9)).join(''));
    for (const mine of UNIT_ROLES) {
      const cells = UNIT_ROLES.map((theirs) => {
        const sum = [760, 1140].reduce((total, gold) => total + duel(a, mine, b, theirs, gold, 1) + duel(a, mine, b, theirs, gold, 3), 0);
        return String(Math.round(sum * 25)).padStart(9);
      });
      console.log(mine.padEnd(24) + cells.join(''));
    }
  }
} else {
  const waiting = rows.map((_, index) => index).filter((index) => rows[index][0].includes(filter));
  const lines = [];
  await Promise.all(
    Array.from({ length: Math.min(availableParallelism(), waiting.length) }, () => new Promise((resolve) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: [mode, count, filter, overrides] });
      const next = () => {
        const index = waiting.shift();
        if (index === undefined) resolve(worker.terminate());
        else worker.postMessage(index);
      };
      worker.on('message', ([index, line]) => {
        lines[index] = line;
        next();
      });
      next();
    })),
  );
  console.log(lines.filter(Boolean).join('\n'));
}
