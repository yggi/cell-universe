// `npm run verify`: the one gate before a push (and CI's witness), its four checks run at once, since none waits on
// another. Each check's output is held and printed whole once it ends, a failing one's last, with how long each took.
// The full typecheck is svelte-check's (`tools/check.mjs`), which checks every .ts file the tsconfig includes as tsc does;
// the purity typecheck of `src/core/` stays tsc's, with no host types.
import { spawn } from 'node:child_process';

const CHECKS = [
  ['purity of src/core', 'npx', ['tsc', '-p', 'tsconfig.pure.json']],
  ['types and svelte-check', 'node', ['tools/check.mjs']],
  // the cache (node_modules/.cache/prettier) by content, so a fresh clone or CI's checkout reads it rightly
  ['format', 'npx', ['prettier', '--check', '--cache', '--cache-strategy', 'content', '.']],
  ['tests', 'npx', ['vitest', 'run']],
];

const t0 = performance.now();
const results = await Promise.all(
  CHECKS.map(
    ([name, cmd, args]) =>
      new Promise((resolve) => {
        const start = performance.now();
        const child = spawn(cmd, args, { env: { ...process.env, ...(process.stdout.isTTY ? { FORCE_COLOR: '1' } : { NO_COLOR: '1' }) } });
        let out = '';
        child.stdout.on('data', (d) => (out += d));
        child.stderr.on('data', (d) => (out += d));
        child.on('error', (e) => resolve({ name, ok: false, out: `${out}${e.message}\n`, s: 0 }));
        child.on('close', (code) => resolve({ name, ok: code === 0, out, s: (performance.now() - start) / 1000 }));
      }),
  ),
);

for (const r of [...results.filter((r) => r.ok), ...results.filter((r) => !r.ok)]) {
  process.stdout.write(`\n── ${r.name} ${r.ok ? 'passed' : 'FAILED'} (${r.s.toFixed(1)} s)\n`);
  // a check that passed says its last lines (the tests' count); one that failed, all it said
  const lines = r.out.split('\n').filter((l) => l.trim());
  process.stdout.write(`${(r.ok && !process.env.VERIFY_VERBOSE ? lines.slice(-4) : lines).join('\n')}\n`);
}
const failed = results.filter((r) => !r.ok).map((r) => r.name);
console.log(`\nverify: ${failed.length ? `failed: ${failed.join(', ')}` : 'all passed'} in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failed.length ? 1 : 0);
