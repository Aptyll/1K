/**
 * Saves a picture of the running game, including on machines with no GPU.
 *
 *   npm run screenshot -- <file.png> [query] [seconds] [--built]
 *   npm run screenshot -- screenshots/scout.png "view=gallery&only=robot-scout"
 *   npm run screenshot -- screenshots/match.png "seed=5&demo=60&stats=1"
 *
 * With stats=1 it also prints the frame rate and loading time. Without a graphics card, only the
 * script time means anything. --built uses the last build in place of the source.
 *
 * Needs Playwright, which cloud sessions have and this repo does not install.
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createServer, preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const built = process.argv.includes('--built');
const [file = 'screenshots/game.png', query = '', seconds = '3'] = process.argv.slice(2).filter((arg) => arg !== '--built');

async function serve() {
  if (built) return preview({ preview: { port: 0 }, logLevel: 'warn' });
  const devServer = await createServer({ server: { port: 0 }, logLevel: 'warn' });
  return devServer.listen();
}
const server = await serve();
// All of these are needed for a WebGPU canvas to show up in a picture without a GPU. With
// --use-angle=vulkan the browser on GitHub's machines loses its graphics process and shows a blank field.
const browser = await chromium.launch({
  args: [
    '--enable-unsafe-webgpu',
    '--use-webgpu-adapter=swiftshader',
    '--enable-features=Vulkan',
    '--use-vulkan=swiftshader',
    '--use-angle=swiftshader',
    '--disable-vulkan-surface',
  ],
});
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const report = (text) => {
    failed = true;
    console.error(text);
  };
  page.on('console', (message) => {
    // The browser only warns when it loses the graphics process, but the picture is blank from then on.
    const lostGraphics = message.text().includes('Instance reference no longer exists');
    if (message.type() === 'error' || lostGraphics) report(message.text());
  });
  page.on('pageerror', (error) => report(error.message));
  await page.goto(`${server.resolvedUrls.local[0]}?${query}`);
  await page.waitForTimeout(Number(seconds) * 1000);
  mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file });
  console.log(`Saved ${file}`);
  const stats = page.locator('#stats');
  if (await stats.count()) console.log(await stats.textContent());
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
