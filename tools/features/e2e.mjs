// Tags suggested from features end to end (decision 033), run by hand, not by verify: it needs Chromium and takes
// about 20 s. Three recordings of known sound are imported (a kick, a held A3, a hat), the recordings view's batch pass
// measures them in the worker, its ticked suggestions are added with one Undo, and each page's tags are checked, then
// the open page's context shows its measures; and no long task over 50 ms while they are measured. SHOTS=<dir> keeps
// pictures.
//   node tools/features/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const RATE = 48000;
let seed = 3;
const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32) * 2 - 1;
function wavOf(seconds, f) {
  const frames = Math.round(seconds * RATE);
  const b = Buffer.alloc(44 + frames * 4);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + frames * 4, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(3, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(32, 34);
  b.write('data', 36);
  b.writeUInt32LE(frames * 4, 40);
  let prev = 0,
    y = 0;
  for (let i = 0; i < frames; i++) {
    const v = f(i / RATE);
    b.writeFloatLE(v.hp ? ((y = 0.6 * (y + v.x - prev)), (prev = v.x), y) : v, 44 + i * 4);
  }
  return b;
}
const dir = mkdtempSync(join(tmpdir(), 'features-e2e-'));
const files = {
  'kick-one': wavOf(0.6, (t) => 0.9 * Math.exp(-t / 0.06) * Math.sin(2 * Math.PI * (50 + 80 * Math.exp(-t / 0.02)) * t)),
  'held-a3': wavOf(2, (t) => 0.5 * Math.sin(2 * Math.PI * 220 * t)),
  'hat-one': wavOf(0.25, (t) => ({ hp: true, x: 0.9 * Math.exp(-t / 0.02) * rand() })),
};
const paths = Object.entries(files).map(([n, b]) => {
  const p = join(dir, `${n}.wav`);
  writeFileSync(p, b);
  return p;
});
const WANT = { 'kick-one': ['percussive', 'one-shot', 'low'], 'held-a3': ['pitched', 'note/a3', 'tonal', 'sustained'], 'hat-one': ['percussive', 'noisy', 'bright'] };
const GUESS = { 'kick-one': 'kick', 'hat-one': 'hat' };

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => ({ at: e.startTime, ms: e.duration })))).observe({ type: 'longtask', buffered: true });
  });
  await page.goto(`http://localhost:${port}/#/import`);
  step('importing three recordings');
  await page.locator('input[type=file][accept^=".wav"]').setInputFiles(paths);
  await page
    .getByText(/^Imported/)
    .first()
    .waitFor({ timeout: 30000 });
  await page.evaluate(() => (location.hash = '#/recordings'));
  await page.getByRole('button', { name: 'Table', exact: true }).click({ timeout: 15000 }); // the table lens, not the atlas (decision 101)
  await page.locator('table').waitFor();

  step('the batch pass');
  const t0 = await page.evaluate(() => performance.now());
  await page.getByRole('toolbar', { name: 'Actions' }).getByRole('button', { name: 'Suggest tags' }).click();
  const panel = page.locator('section.suggest');
  await panel.getByText(/3 measured/).waitFor({ timeout: 20000 });
  const long = await page.evaluate((t) => window.__long.filter((e) => e.at >= t).map((e) => e.ms), t0);
  const longest = Math.max(0, ...long);
  console.log(`measured: ${long.length} long tasks, the longest ${longest.toFixed(0)} ms`);
  if (longest > 50) fail.push(`a long task of ${longest.toFixed(0)} ms while measuring`);
  for (const [name, guess] of Object.entries(GUESS)) {
    const box = panel.locator('li', { hasText: name }).locator('label', { hasText: new RegExp(`^${guess}$`) });
    if (!(await box.count())) fail.push(`${name}: no ${guess} guess offered`);
    else if (await box.locator('input').isChecked()) fail.push(`${name}: the guess ${guess} is ticked`);
    else await box.locator('input').check(); // taken by hand
  }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/suggest-all.png` });
  await panel.getByRole('button', { name: /^Add \d+ tags?$/ }).click();
  await panel.waitFor({ state: 'detached', timeout: 10000 });

  step('the tags on the pages');
  for (const [name, want] of Object.entries(WANT)) {
    const tags = (await page.locator('tr', { hasText: name }).textContent()) ?? '';
    for (const t of [...want, ...(GUESS[name] ? [GUESS[name]] : [])]) if (!tags.includes(t)) fail.push(`${name}: no ${t} among its tags (${tags.trim()})`);
    console.log(`${name}: ${tags.replace(/\s+/g, ' ').trim()}`);
  }
  if (!(await page.locator('tr', { hasText: 'held-a3' }).textContent()).includes('kick')) step('no kick on the held tone');
  else fail.push('the held tone was tagged kick');

  step('one page’s context');
  await page.locator('a', { hasText: 'held-a3' }).first().click();
  const ctx = page.locator('[aria-label="Suggested tags"]');
  await ctx.waitFor({ timeout: 10000 });
  await ctx
    .getByText(/already say|Suggested/)
    .first()
    .waitFor({ timeout: 10000 });
  await ctx.locator('summary', { hasText: 'Measured' }).click();
  const pitch = await ctx.locator('dd').nth(3).textContent();
  console.log(`its pitch: ${pitch}`);
  if (!/^22\d\.\d Hz$/.test(pitch?.trim() ?? '')) fail.push(`the held A3 measured ${pitch}`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/suggest-one.png` });
} catch (e) {
  fail.push(String(e));
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
