/**
 * Tests whether a player can read the battlefield. See tools/readability/README.md.
 *
 *   npm run readability -- [folder] [--units a,b] [--model <id>=<file.glb>]... 
 *       [--near-blocks <metres>] [--crowd <units>]
 *   npm run readability -- [folder] --image <picture>
 *   npm run readability -- --self-test
 *
 * Needs Playwright, which cloud sessions have and this repo does not install.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createServer } from 'vite';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    units: { type: 'string' },
    model: { type: 'string', multiple: true, default: [] },
    'near-blocks': { type: 'string' },
    crowd: { type: 'string', default: '80' },
    image: { type: 'string' },
    'self-test': { type: 'boolean', default: false },
  },
});
const folder = positionals[0] ?? 'screenshots/readability';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await createServer({ server: { port: 0 }, logLevel: 'warn' });
await server.listen();
// The same as in screenshot.mjs: WebGPU without a graphics card.
const browser = await chromium.launch({
  args: [
    '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan',
    '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--disable-vulkan-surface',
  ],
});
/** The examples share the processor's cores. */
const SELF_TEST_PAGES = 3;
let failed = false;

const save = (name, address) => {
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, name), Buffer.from(address.slice(address.indexOf(',') + 1), 'base64'));
};

try {
  const report = (text) => {
    failed = true;
    console.error(text);
  };
  const models = {};
  const bodies = new Map();
  for (const entry of values.model) {
    const split = entry.indexOf('=');
    const [id, file] = [entry.slice(0, split), entry.slice(split + 1)];
    models[id] = `/readability-models/${id}.glb`;
    bodies.set(models[id], readFileSync(file));
  }
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('console', (message) => message.type() === 'error' && report(message.text()));
    page.on('pageerror', (error) => report(error.message));
    for (const [address, body] of bodies) await page.route(`**${address}`, (route) => route.fulfill({ body, contentType: 'model/gltf-binary' }));
    await page.goto(`${server.resolvedUrls.local[0]}tools/readability/index.html`);
    await page.waitForFunction(() => window.readability);
    return page;
  };

  if (values['self-test']) {
    const work = Array.from({ length: SELF_TEST_PAGES }, async (_, first) =>
      (await open()).evaluate(([mine, of]) => window.readability.selfTest(mine, of), [first, SELF_TEST_PAGES]),
    );
    const results = (await Promise.all(work)).flat();
    for (const { name, problems } of results) console.log(`${problems.length ? 'WRONG' : 'right'}  ${name}${problems.map((problem) => `\n         ${problem}`).join('')}`);
    for (const { name, image } of results) save(`self-test-${name.replaceAll(' ', '-')}.jpg`, image);
    writeFileSync(path.join(folder, 'self-test.json'), JSON.stringify(results.map(({ image: _, ...result }) => result), null, 1));
    failed ||= results.some(({ problems }) => problems.length);
  } else if (values.image) {
    const type = path.extname(values.image).slice(1).replace('jpg', 'jpeg');
    const address = `data:image/${type};base64,${readFileSync(values.image).toString('base64')}`;
    save('views.jpg', await (await open()).evaluate((image) => window.readability.viewsOf(image), address));
    console.log(`Saved ${folder}/views.jpg. A picture alone has no pass or fail.`);
  } else {
    const options = { models, units: values.units?.split(','), nearBlocks: Number(values['near-blocks']) || undefined, crowdSize: Number(values.crowd) };
    const { findings, images } = await (await open()).evaluate((given) => window.readability.testGame(given), options);
    for (const [name, address] of Object.entries(images)) save(name, address);
    const lines = (onlyFailures) =>
      [...new Set(findings.map(({ check }) => check))].flatMap((check) => {
        const own = findings.filter((finding) => finding.check === check);
        const bad = own.filter(({ pass }) => !pass);
        const shown = onlyFailures ? bad : own;
        return [
          `${bad.length ? 'FAIL' : 'PASS'}  ${check} (${own.length - bad.length} of ${own.length})`,
          ...shown.map(({ pass, subject, detail }) => `  ${pass ? 'ok  ' : 'FAIL'}  ${subject}: ${detail}`),
        ];
      }).join('\n');
    writeFileSync(path.join(folder, 'report.txt'), `${lines(false)}\n`);
    console.log(`${lines(true)}\n\nSaved game.png, views.jpg, units.png and report.txt in ${folder}`);
    failed ||= findings.some(({ pass }) => !pass);
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
