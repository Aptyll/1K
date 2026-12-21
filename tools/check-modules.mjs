/**
 * Keeps modules independent, so that many people can work at once. Checks that:
 * - a module only reaches into its own folder and @contracts;
 * - the rules use nothing that differs between machines or needs a browser;
 * - every module has a README.md that names its owner;
 * - names and file sizes follow CONTRIBUTING.md.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const MAX_FILE_MB = 5;
const MAX_TEXTURE = 2048;
const MODULES = 'src/modules/';
const SOURCE = /\.(ts|js|mjs)$/;
const ART_SOURCE = /\.(blend1?|psd|kra|exr|hdr|tiff?|mp4|mov)$/i;
const NOT_REPEATABLE =
  /\b(?:Math\.(?:random|sin|cos|tan|asin|acos|atan2?|sinh|cosh|tanh|exp|log\w*|pow|hypot|cbrt)|Date|performance|document|window|navigator|setTimeout|setInterval|fetch)\b/;

const problems = [];
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\0')
  .filter((file) => file && existsSync(file));

const withoutComments = (code) => code.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gm, '');

function checkImports(file, code, home) {
  const specifiers = [
    ...code.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g),
    ...code.matchAll(/\bimport\s*\(?\s*['"]([^'"]+)['"]/g),
    ...code.matchAll(/import\.meta\.glob(?:<[^(]*>)?\(\s*['"]([^'"]+)['"]/g),
    ...code.matchAll(/new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g),
  ].map((match) => match[1]);
  for (const specifier of specifiers) {
    if (specifier.startsWith('.')) {
      const target = path.posix.join(path.posix.dirname(file), specifier);
      if (!target.startsWith(home)) problems.push(`${file} imports ${specifier}, outside ${home}. Use @contracts instead.`);
    } else if (specifier.startsWith('/') || specifier.startsWith('src/')) {
      problems.push(`${file} imports ${specifier}. Use a relative path or @contracts.`);
    }
  }
}

function checkPng(file) {
  const header = readFileSync(file).subarray(16, 24);
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)];
  const allowed = (size) => size <= MAX_TEXTURE && Number.isInteger(Math.log2(size));
  if (!allowed(width) || !allowed(height)) {
    problems.push(`${file} is ${width}x${height}. Texture sides must be powers of two, up to ${MAX_TEXTURE}.`);
  }
}

const modules = new Set();
for (const file of files) {
  if (ART_SOURCE.test(file)) problems.push(`${file} is an art source file. Keep it in the project's shared files.`);
  const megabytes = statSync(file).size / 1024 ** 2;
  if (megabytes > MAX_FILE_MB) problems.push(`${file} is ${megabytes.toFixed(1)} MB. The limit is ${MAX_FILE_MB} MB.`);

  if (file.startsWith('src/contracts/') && SOURCE.test(file)) {
    checkImports(file, withoutComments(readFileSync(file, 'utf8')), 'src/contracts/');
  }
  if (!file.startsWith(MODULES)) continue;

  const id = file.slice(MODULES.length).split('/')[0];
  const home = `${MODULES}${id}/`;
  if (!file.startsWith(home)) {
    problems.push(`${file} must be inside a module's folder.`);
    continue;
  }
  modules.add(id);
  for (const name of file.slice(MODULES.length).split('/')) {
    if (name !== 'README.md' && !/^[a-z0-9]+(?:[-.][a-z0-9]+)*$/.test(name)) {
      problems.push(`${file}: "${name}" must be lower case with hyphens.`);
      break;
    }
  }
  if (/\.png$/i.test(file)) checkPng(file);
  if (!SOURCE.test(file)) continue;
  const code = withoutComments(readFileSync(file, 'utf8'));
  checkImports(file, code, home);
  const banned = id === 'rules' && NOT_REPEATABLE.exec(code);
  if (banned) problems.push(`${file} uses ${banned[0]}, which rules may not. See src/modules/rules/README.md.`);
}

for (const id of modules) {
  const readme = `${MODULES}${id}/README.md`;
  if (!existsSync(readme) || !/^Owner: \S/m.test(readFileSync(readme, 'utf8'))) {
    problems.push(`${readme} must exist and have an "Owner: " line.`);
  }
}

if (problems.length) {
  console.error(problems.map((problem) => `- ${problem}`).join('\n'));
  process.exit(1);
}
console.log(`${modules.size} modules are independent.`);
