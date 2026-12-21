/**
 * Saves a picture of the running game, including on machines with no GPU.
 *
 *   npm run screenshot -- <file.png> [query] [seconds]
 *   npm run screenshot -- screenshots/scout.png "view=gallery&only=robot-scout"
 *
 * Needs Playwright, which cloud sessions have and this repo does not install.
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const [file = 'screenshots/game.png', query = '', seconds = '3'] = process.argv.slice(2);

const server = await createServer({ server: { port: 0 }, logLevel: 'warn' });
await server.listen();
// All of these are needed for a WebGPU canvas to show up in a picture without a GPU.
const browser = await chromium.launch({
  args: [
    '--enable-unsafe-webgpu',
    '--use-webgpu-adapter=swiftshader',
    '--enable-features=Vulkan',
    '--use-vulkan=swiftshader',
    '--use-angle=vulkan',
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
  page.on('console', (message) => message.type() === 'error' && report(message.text()));
  page.on('pageerror', (error) => report(error.message));
  await page.goto(`${server.resolvedUrls.local[0]}?${query}`);
  await page.waitForTimeout(Number(seconds) * 1000);
  mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file });
  console.log(`Saved ${file}`);
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
