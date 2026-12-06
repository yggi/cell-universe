// svelte-check over the app with unused locals and imports as errors (`tsconfig.unused.json`), every warning failing too:
// what `npm run check` runs after tsc. A sibling's source read from node_modules (`@yggi/cell-ui` at a tag) is not ours
// to tidy, so an unused local there is let pass; any other problem there still fails.
import { spawnSync } from 'node:child_process';

const UNUSED = /is declared but (its value is )?never (read|used)|All (imports in import declaration|destructured elements|variables) are unused/;

const run = spawnSync('npx', ['svelte-check', '--tsconfig', 'tsconfig.unused.json', '--output', 'machine'], { encoding: 'utf8', maxBuffer: 64 << 20 });
if (run.error) throw run.error;
const problems = [];
for (const line of run.stdout.split('\n')) {
  const m = /^\d+ (ERROR|WARNING) "([^"]+)" (\d+:\d+) "(.*)"$/.exec(line);
  if (!m) continue;
  const [, level, file, at, message] = m;
  if (file.startsWith('node_modules/') && UNUSED.test(message)) continue;
  problems.push(`${file}:${at} ${level.toLowerCase()}: ${message}`);
}
if (run.status !== 0 && !problems.length && !/COMPLETED/.test(run.stdout)) {
  process.stderr.write(run.stdout + run.stderr);
  process.exit(run.status ?? 1);
}
for (const p of problems) console.error(p);
console.log(`svelte-check: ${problems.length ? `${problems.length} problem${problems.length === 1 ? '' : 's'}` : 'no problems'}, unused locals included`);
process.exit(problems.length ? 1 : 0);
