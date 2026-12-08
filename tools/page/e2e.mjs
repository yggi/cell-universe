// A recording's page opened in headless Chromium (cell-universe#15): a 300 s take, 32-bit float mono at 48 kHz (57.6
// MB), imported, then opened three times from another page; each time, from the route's change to the waveform's
// first draw (the editor's `cell-universe:waveform` mark), under 100 ms; then, as the file arrives and the editor mounts
// over it (#27), and while its spectrogram and scalogram compute in cell-ui's worker, no long task over 50 ms. By hand,
// not in verify (about 45 s), against the app built as Pages serves it:
//   node tools/page/e2e.mjs        (starts Vite on a free port, and stops it)

import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);

// The take: a slow sweep under a little noise, written as the recorder writes one (float 32, format 3).
const RATE = 48000;
const frames = 300 * RATE;
const wav = Buffer.alloc(44 + frames * 4);
wav.write('RIFF', 0);
wav.writeUInt32LE(36 + frames * 4, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(3, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(RATE, 24);
wav.writeUInt32LE(RATE * 4, 28);
wav.writeUInt16LE(4, 32);
wav.writeUInt16LE(32, 34);
wav.write('data', 36);
wav.writeUInt32LE(frames * 4, 40);
let phase = 0;
let seed = 1;
for (let i = 0; i < frames; i++) {
  phase += (2 * Math.PI * 55 * 2 ** ((i / frames) * 7)) / RATE;
  seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  wav.writeFloatLE(0.4 * Math.sin(phase) + 0.02 * (seed / 2 ** 31 - 1), 44 + i * 4);
}
const file = join(mkdtempSync(join(tmpdir(), 'page-e2e-')), 'long-take.wav');
writeFileSync(file, wav);

const port = 5300 + Math.floor(Math.random() * 500);
// The app as Pages serves it, built first and served as files: the dev server transforms modules on demand in the same
// machine, and its work landed in the page's long tasks as the file arrived (about 1 run in 4), which the app doesn't do.
step('building the app');
execFileSync('npx', ['vite', 'build', '--logLevel', 'error'], { stdio: 'inherit' });
const vite = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  // Every long task from the page's start, with when it began, so each window below takes its own.
  await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => ({ at: e.startTime, ms: e.duration })))).observe({ type: 'longtask', buffered: true });
  });
  const longSince = (t) => page.evaluate((t0) => window.__long.filter((e) => e.at >= t0).map((e) => e.ms), t);
  const now = () => page.evaluate(() => performance.now());
  await page.goto(`http://localhost:${port}/#/import`);
  step('importing a 300 s take');
  await page.locator('input[type=file][accept^=".wav"]').setInputFiles(file);
  await page
    .getByText(/^Imported/)
    .first()
    .waitFor({ timeout: 60000 });
  await page.getByText('Recordings', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Table', exact: true }).click({ timeout: 15000 }); // the table lens, not the atlas (decision 103)
  const href = await page.locator('a[href*="long-take"]').first().getAttribute('href');
  if (!href) throw new Error('the imported take has no link');
  // the home page to come back from, so each open starts with no editor mounted
  const away = '#/import';
  const opens = [];
  let lastOpen = 0;
  for (let run = 1; run <= 3; run++) {
    await page.evaluate((h) => (location.hash = h), away);
    await page.waitForTimeout(500);
    lastOpen = await now();
    const ms = await page.evaluate(
      (h) =>
        new Promise((resolve) => {
          performance.clearMarks('cell-universe:waveform');
          const t0 = performance.now();
          new PerformanceObserver((list, obs) => {
            const m = list.getEntries().find((e) => e.name === 'cell-universe:waveform');
            if (m) (obs.disconnect(), resolve(m.startTime - t0));
          }).observe({ type: 'mark' });
          location.hash = h;
        }),
      href,
    );
    opens.push(ms);
    console.log(`${ms < 100 ? 'ok  ' : 'FAIL'} open ${run}: the waveform drawn ${ms.toFixed(1)} ms after the route changed (under 100)`);
    if (ms >= 100) fail.push(`open ${run} took ${ms.toFixed(1)} ms`);
  }
  // The file arriving after the peaks: read, decoded and the whole editor mounted, its waveform drawn from the kept peaks.
  await page.locator('.editor [role=status]', { hasText: 'Reading the file' }).waitFor({ state: 'detached', timeout: 30000 });
  await page.waitForTimeout(200);
  const arriving = await longSince(lastOpen);
  const worstArriving = Math.max(0, ...arriving);
  console.log(`${worstArriving <= 50 ? 'ok  ' : 'FAIL'} the file arriving: ${arriving.length} long tasks, the longest ${worstArriving.toFixed(0)} ms (at most 50)`);
  if (worstArriving > 50) fail.push(`a long task of ${worstArriving.toFixed(0)} ms as the file arrived`);
  // The analysis in the editor's sheet (decision 079): the spectrogram, then the scalogram, each to its end, counting
  // long tasks on the page meanwhile.
  await page.waitForTimeout(200);
  const analysing = await now();
  await page.getByRole('button', { name: /^Open .* large$/ }).click();
  const analysed = async (what) => {
    const t0 = Date.now();
    await page.locator('.editor .graph canvas').first().waitFor();
    await page.locator('.editor .graph [role=status]').waitFor({ state: 'detached', timeout: 60000 });
    step(`${what} ready in about ${Date.now() - t0} ms`);
  };
  await analysed('the spectrogram');
  await page.getByRole('button', { name: 'Under the waveform' }).click();
  await page.getByRole('menuitemradio', { name: /^Scalogram/ }).click();
  await analysed('the scalogram');
  const long = await longSince(analysing);
  const worst = Math.max(0, ...long);
  console.log(`${worst <= 50 ? 'ok  ' : 'FAIL'} while they computed: ${long.length} long tasks, the longest ${worst.toFixed(0)} ms (at most 50)`);
  if (worst > 50) fail.push(`a long task of ${worst.toFixed(0)} ms while the analysis ran`);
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
