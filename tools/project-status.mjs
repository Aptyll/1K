/**
 * Prints the status board as Markdown, from the code and the module READMEs, so
 * that nobody has to keep a shared file up to date. The "status" workflow puts
 * the result in the repo's "Status board" issue.
 *
 *   npm run status [-- pulls.json]
 *
 * pulls.json is GitHub's list of pull requests, open and closed.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const MODULES = 'src/modules';
const CODE = 'https://github.com/Aptyll/1K/blob/main';
const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
const cell = (text) => text.replace(/\s+/g, ' ').replaceAll('|', '\\|').trim();

const factories = read('src/contracts/services.ts').match(/interface ServiceFactories \{([\s\S]*?)\n\}/)?.[1] ?? '';
const SERVICES = [...factories.matchAll(/^ {2}(\w+)\(/gm)].map((match) => match[1]);

function readModule(id) {
  const folder = path.join(MODULES, id);
  const readme = read(path.join(folder, 'README.md'));
  const line = (name) => readme.match(new RegExp(`^${name}: (.+)$`, 'm'))?.[1] ?? '';
  const content = path.join(folder, 'content');
  const visuals = (existsSync(content) ? readdirSync(content) : [])
    .map((name) => read(path.join(content, name, 'visual.ts')))
    .filter(Boolean);
  const code = readdirSync(folder, { recursive: true })
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts') && path.basename(file) !== 'visual.ts')
    .map((file) => read(path.join(folder, file)))
    .join('\n');
  const services = read(path.join(folder, 'index.ts')).split('services:')[1] ?? '';
  return {
    id,
    title: readme.match(/^# (.+)$/m)?.[1] ?? id,
    owner: line('Owner'),
    next: line('Next'),
    blocked: line('Blocked'),
    models: visuals.length,
    placeholders: visuals.filter((visual) => /\bparts:/.test(visual)).length,
    hasCode: code !== '',
    supplies: SERVICES.filter((name) => new RegExp(`\\b${name}\\s*[:,(]`).test(services)),
    readsMatch: /\bframe\s*\(\s*\{[^}]*\b(?:match|units|events)\b/.test(code),
    draws: /\bscene\.(?:draw|addStatic)\(/.test(code),
    sends: /\bgame\.send\(/.test(code),
  };
}

function diagram(modules) {
  const lines = ['flowchart LR', '  app(["app: runs the frame"])'];
  for (const { id, title } of modules) lines.push(`  ${id}["${title.replaceAll('"', "'")}"]`);
  const simulation = modules.find(({ supplies }) => supplies.includes('simulation'))?.id;
  const renderer = modules.find(({ supplies }) => supplies.includes('renderer'))?.id;
  for (const { id, supplies, readsMatch, draws, sends } of modules) {
    for (const service of supplies) lines.push(`  ${id} == ${service} ==> app`);
    if (readsMatch && simulation) lines.push(`  ${simulation} -- match --> ${id}`);
    if (sends && simulation) lines.push(`  ${id} -. commands .-> ${simulation}`);
    if (draws && renderer) lines.push(`  ${id} -- draws --> ${renderer}`);
  }
  return ['```mermaid', ...lines, '```'].join('\n');
}

function contents({ models, placeholders, hasCode }) {
  const parts = [];
  if (hasCode) parts.push('running');
  if (models) parts.push(`${models - placeholders} finished ${models - placeholders === 1 ? 'model' : 'models'}, ${placeholders} placeholder`);
  return parts.join('; ') || 'nothing yet';
}

const modules = readdirSync(MODULES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => readModule(entry.name));
const milestone = read('README.md').match(/## Milestone\n+([\s\S]*?)\n+## /)?.[1] ?? '';

const pullsFile = process.argv[2];
const pulls = pullsFile ? JSON.parse(readFileSync(pullsFile, 'utf8')) : [];
const list = (items) => items.map(({ number, title }) => `- #${number} ${cell(title)}`).join('\n') || '- Nothing';

console.log(`Made from the code and each module's README, so don't edit it here. To change a row, edit the
\`Owner:\`, \`Next:\` or \`Blocked:\` line in your own module's README.

## Milestone

${milestone}

## Modules

| Module | In the game | Next | Blocked by | Owner |
| --- | --- | --- | --- | --- |
${modules.map((m) => `| [${cell(m.title)}](${CODE}/${MODULES}/${m.id}) | ${contents(m)} | ${cell(m.next)} | ${cell(m.blocked)} | ${cell(m.owner)} |`).join('\n')}`);
if (pullsFile) {
  console.log(`
## In review

${list(pulls.filter(({ state }) => state === 'open'))}

## Just added

${list(pulls.filter((pull) => pull.merged_at).sort((a, b) => b.merged_at.localeCompare(a.merged_at)).slice(0, 10))}`);
}
console.log(`
## How the modules connect

Modules never import each other. Everything goes through \`src/contracts/\`.

${diagram(modules)}`);
