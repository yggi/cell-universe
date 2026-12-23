// Every end-to-end run of docs/e2e.md one after another (they start Vite on random ports, so not at once), each with a
// time limit, then a table of what passed and how long each took: what the nightly workflow runs. Not in verify.
//   node tools/e2e.mjs                 every run
//   node tools/e2e.mjs clock seed      the runs whose path names one of these
// The local stack's (it needs nix-shell and SilverBullet), the server's (it needs its image, which .github/workflows/server.yml
// builds and runs it on) and the mockups' pictures (they write docs/) are left out.
import { spawn } from 'node:child_process';
import { readdirSync, existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LIMIT_S = Number(process.env.E2E_LIMIT_S ?? 240);
// a failed run's last lines shown: enough for a browser's last words (tools/watch.mjs) with the failure after them; its
// whole output kept as a file in E2E_LOGS where that names a folder (the nightly's, uploaded when a run fails)
const TAIL = 150;
const LOGS = process.env.E2E_LOGS;
const SKIP = new Set(['tools/local/e2e.mjs', 'tools/server/e2e.mjs']);

const runs = [];
for (const area of readdirSync('tools', { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort())
  for (const f of readdirSync(join('tools', area)).sort()) if (/(^|-)e2e\.mjs$/.test(f) || (area === 'atlas' && f === 'arrangements.mjs')) runs.push(`tools/${area}/${f}`);

const wanted = process.argv.slice(2);
const chosen = runs.filter((r) => !SKIP.has(r) && existsSync(r) && (!wanted.length || wanted.some((w) => r.includes(w))));

// What a run left running (its Vite, detached, after a crash or a kill), found by the mark its environment carries and
// ended, so the next run's Vite isn't refused by the one before (Vite's lock on the project, cell-universe#257). Linux's /proc.
// (Vite asks whether the one before is alive by its pid, so each is waited for till it is gone, up to 3 s)
async function endLeftOf(mark) {
  if (!existsSync('/proc')) return;
  const left = [];
  for (const pid of readdirSync('/proc').filter((d) => /^\d+$/.test(d))) {
    try {
      if (readFileSync(`/proc/${pid}/environ`, 'latin1').split('\0').includes(`E2E_RUN=${mark}`)) {
        process.kill(Number(pid), 'SIGKILL');
        left.push(Number(pid));
      }
    } catch {
      // (gone already, or not ours to read)
    }
  }
  const alive = (pid) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  for (const until = performance.now() + 3000; left.some(alive) && performance.now() < until;) await new Promise((r) => setTimeout(r, 50));
}

const results = [];
for (const run of chosen) {
  const start = performance.now();
  const ok = await new Promise((resolve) => {
    let out = '';
    const mark = `${process.pid}-${results.length}`;
    const child = spawn('node', [run], { env: { ...process.env, NO_COLOR: '1', E2E_RUN: mark } });
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => {
      out += `\n(stopped after ${LIMIT_S} s)\n`;
      child.kill('SIGKILL');
    }, LIMIT_S * 1000);
    // (on its exit, not its pipes' close: a Vite it started, detached, outlives a kill and holds them open, cell-universe#257)
    child.on('exit', (code) => {
      clearTimeout(timer);
      setTimeout(async () => {
        await endLeftOf(mark);
        child.stdout.destroy();
        child.stderr.destroy();
        if (code !== 0) {
          process.stdout.write(`\n── ${run} FAILED\n${out.split('\n').slice(-TAIL).join('\n')}\n`);
          if (LOGS) {
            mkdirSync(LOGS, { recursive: true });
            writeFileSync(join(LOGS, `${run.replace(/[/.]/g, '_')}.log`), out);
          }
        }
        resolve(code === 0);
      }, 200);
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
// (the exit code set, not exit called: a pipe takes the output written before it, the whole of it)
process.exitCode = failed.length ? 1 : 0;
