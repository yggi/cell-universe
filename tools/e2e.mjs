// Every end-to-end run of docs/e2e.md one after another (they start Vite on random ports, so not at once), each with a
// time limit, then a table of what passed and how long each took: what the nightly workflow runs. Not in verify.
//   node tools/e2e.mjs                 every run
//   node tools/e2e.mjs clock seed      the runs whose path names one of these
// The local stack's (it needs nix-shell and SilverBullet) and the mockups' pictures (they write docs/) are left out.
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const LIMIT_S = Number(process.env.E2E_LIMIT_S ?? 240);
const SKIP = new Set(['tools/local/e2e.mjs']);

const runs = [];
for (const area of readdirSync('tools', { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort())
  for (const f of readdirSync(join('tools', area)).sort()) if (/(^|-)e2e\.mjs$/.test(f) || (area === 'atlas' && f === 'arrangements.mjs')) runs.push(`tools/${area}/${f}`);

const wanted = process.argv.slice(2);
const chosen = runs.filter((r) => !SKIP.has(r) && existsSync(r) && (!wanted.length || wanted.some((w) => r.includes(w))));

// A run's processes and all they started, Vite included (a run starts it in a group of its own, so killing the run's
// group would miss it): each is killed at the limit, else the Vite left holds the run's stderr and the runner waits forever.
const tree = (pid) => {
  let kids = [];
  try {
    kids = execFileSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean)
      .map(Number);
  } catch {
    // (pgrep finds none)
  }
  return [pid, ...kids.flatMap(tree)];
};

const results = [];
for (const run of chosen) {
  const start = performance.now();
  const ok = await new Promise((resolve) => {
    let out = '';
    const child = spawn('node', [run], { env: { ...process.env, NO_COLOR: '1' } });
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => {
      out += `\n(stopped after ${LIMIT_S} s)\n`;
      for (const pid of tree(child.pid).reverse())
        try {
          process.kill(pid, 'SIGKILL');
        } catch {
          // (gone already)
        }
    }, LIMIT_S * 1000);
    // its pipes let go 2 s after it exits: a process it left behind may hold them, and close waits for them
    child.on('exit', () =>
      setTimeout(() => {
        child.stdout.destroy();
        child.stderr.destroy();
      }, 2000),
    );
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) process.stdout.write(`\n── ${run} FAILED\n${out.split('\n').slice(-40).join('\n')}\n`);
      resolve(code === 0);
    });
  });
  const s = (performance.now() - start) / 1000;
  results.push({ run, ok, s });
  console.log(`${ok ? 'passed' : 'FAILED'}  ${s.toFixed(0).padStart(4)} s  ${run}`);
}
const failed = results.filter((r) => !r.ok);
const total = results.reduce((t, r) => t + r.s, 0);
console.log(
  `\ne2e: ${results.length - failed.length} of ${results.length} passed in ${(total / 60).toFixed(1)} min${failed.length ? `; failed: ${failed.map((r) => r.run).join(', ')}` : ''}`,
);
process.exit(failed.length ? 1 : 0);
