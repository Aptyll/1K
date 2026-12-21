/**
 * Fails when the built game is too large to start quickly. Run after a build.
 * The budgets and the reasons for them are in CONTRIBUTING.md.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const MB = 1024 ** 2;
const BUDGETS = {
  'Code, compressed': 0.4 * MB,
  'First load: code and early models': 5 * MB,
  'Whole game': 60 * MB,
};

const filesIn = (folder) =>
  existsSync(folder)
    ? readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.join(entry.parentPath, entry.name))
    : [];
const total = (files, size) => files.reduce((sum, file) => sum + size(file), 0);
const bytes = (file) => statSync(file).size;

const built = filesIn('dist');
if (!built.length) {
  console.error('There is no build to check. Run "npm run build" first.');
  process.exit(1);
}
const isCode = (file) => /\.(html|js|css|wasm)$/.test(file);
const code = total(built.filter(isCode), (file) => gzipSync(readFileSync(file)).length);

const earlyModels = filesIn('src/modules')
  .filter((file) => path.basename(file) === 'visual.ts' && /^\s*early:\s*true/m.test(readFileSync(file, 'utf8')))
  .flatMap((file) => filesIn(path.dirname(file)).filter((model) => model.endsWith('.glb')));
// Fonts and images that the page asks for are not lazy, so they count as well.
const pageAssets = built.filter((file) => /\.(woff2?|ttf|otf|png|jpe?g|webp|svg)$/.test(file));

const sizes = [code, code + total(earlyModels, bytes) + total(pageAssets, bytes), total(built, bytes)];
let failed = false;
console.log('| Budget | Size | Limit | |\n| --- | --- | --- | --- |');
Object.entries(BUDGETS).forEach(([name, limit], index) => {
  const over = sizes[index] > limit;
  failed ||= over;
  console.log(`| ${name} | ${(sizes[index] / MB).toFixed(2)} MB | ${limit / MB} MB | ${over ? 'over' : 'ok'} |`);
});
if (failed) {
  console.error('\nToo large. Shrink textures and models, or load them later by leaving out "early".');
  process.exit(1);
}
