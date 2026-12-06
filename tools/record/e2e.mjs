// Record's end-to-end check (issue #14, decision 024), run by hand, not by verify: it needs Chromium and takes about 30 s.
// Chromium's fake microphone plays a known file in a loop; the check records one take with the page's main thread
// blocked for 2000 ms in the middle of it, then requires the take to follow the file at one lag throughout, nothing
// dropped or repeated, its pre-roll and length as set; and before that, that previewing keeps nothing on disk;
// after it, the take saved and its edge dragged and a cut placed in the sample editor, its harmonograph and scalogram
// drawn, and the edit resampled to the EP-133's rate. SHOTS=<dir> keeps pictures.
//   node tools/record/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const RATE = 48000;
const BLOCK_MS = 2000;
// The file: 1 s of silence, 3 s of noise at a quarter of full scale, 2 s of silence; 16-bit mono, so each sample is
// exactly k / 32768 as the browser hands it over.
const pcm = new Int16Array(6 * RATE);
let seed = 1;
for (let i = RATE; i < 4 * RATE; i++) {
  // Math.imul: a plain product passes 2^53, loses its low bits and repeats, so the "noise" had a pitch (114.6 Hz).
  seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  pcm[i] = ((seed >>> 16) % 16384) - 8192 || 1;
}
const dir = mkdtempSync(join(tmpdir(), 'record-e2e-'));
const file = join(dir, 'input.wav');
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + pcm.byteLength, 4);
header.write('WAVEfmt ', 8);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(pcm.byteLength, 40);
writeFileSync(file, Buffer.concat([header, Buffer.from(pcm.buffer)]));

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));

const fail = [];
const step = (what) => console.log(`… ${what}`);
step('vite up');
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${file}`, '--autoplay-policy=no-user-gesture-required'],
});
try {
  const page = await browser.newPage(process.env.SHOTS ? { viewport: { width: 1280, height: 1900 } } : {});
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  step('opening the page');
  await page.goto(`http://localhost:${port}/#/record`);
  await page.getByLabel('Channels').selectOption('1');
  await page.getByRole('button', { name: 'Open the input' }).click();
  await page.getByRole('checkbox', { name: 'Release' }).check();
  await page.locator('.range input').first().fill('300');
  const status = page.locator('[aria-live="polite"]').filter({ hasText: /Preview|Armed/ });

  step('previewing');
  // Previewing: a take starts and ends, and nothing is written.
  await status.filter({ hasText: /the last preview started at .*ended at/ }).waitFor({ timeout: 15000 });
  const preview = await status.textContent();
  const written = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    try {
      const d = await root.getDirectoryHandle('takes');
      let n = 0;
      for await (const _ of d.keys()) n++;
      return n;
    } catch {
      return 0;
    }
  });
  if (written) fail.push(`previewing wrote ${written} takes`);

  step('arming');
  // Armed: wait for silence, arm, block the main thread once the take is recording.
  await status.filter({ hasText: /Preview: waiting/ }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: 'Arm' }).click();
  await status
    .filter({ hasText: /Armed: recording/ })
    .waitFor({ timeout: 15000 })
    .catch(async (e) => {
      throw new Error(
        `no recording 15 s after arming; the status reads: ${await status.allTextContents()}; bloom ${await page.locator('[data-bloom]').evaluateAll((els) => els.map((el) => el.dataset.bloom).join(' '))}`,
        { cause: e },
      );
    });
  await page.waitForTimeout(300);
  await page.evaluate((ms) => {
    const end = performance.now() + ms;
    while (performance.now() < end);
  }, BLOCK_MS);
  step('waiting for the take');
  await page.locator('.takes article').waitFor({ timeout: 15000 });

  const take = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const d = await root.getDirectoryHandle('takes');
    for await (const [, h] of d.entries()) return Array.from(new Uint8Array(await (await h.getFile()).arrayBuffer()));
  });
  const bytes = Buffer.from(take);
  if (process.env.TAKE_OUT) writeFileSync(process.env.TAKE_OUT, bytes);
  const format = bytes.readUInt16LE(20);
  const rate = bytes.readUInt32LE(24);
  if (format !== 3 || rate !== RATE) fail.push(`take is format ${format} at ${rate} Hz, not float at ${RATE}`);
  const samples = new Float32Array(bytes.buffer.slice(bytes.byteOffset + 44, bytes.byteOffset + bytes.length));
  // Chromium's fake microphone band-limits the file on its way in (a resampler: the take rings a few samples before
  // the noise starts, and correlates about 0.9 with it), so the take is not the file's samples bit for bit; that the
  // keep is sample-exact is take.test.ts's and wav.test.ts's. What this checks is what a stalled page would break:
  // every 20 ms of the noise in the take matches the file at one and the same lag, so nothing was dropped or repeated.
  const first = samples.findIndex((x) => Math.abs(x) >= 0.01);
  const offset = RATE - first; // file index = take index + offset, up to the lag found below
  const at = (i) => pcm[((i % pcm.length) + pcm.length) % pcm.length] / 32768;
  const W = RATE / 50;
  const windows = [];
  for (let from = first + W; from + W <= first + 3 * RATE - W; from += W) {
    let best = { lag: 0, c: -1 };
    for (let lag = -64; lag <= 64; lag++) {
      let xy = 0,
        xx = 0,
        yy = 0;
      for (let i = from; i < from + W; i++) {
        const x = samples[i],
          y = at(i + offset + lag);
        xy += x * y;
        xx += x * x;
        yy += y * y;
      }
      const c = xy / Math.sqrt(xx * yy);
      if (c > best.c) best = { lag, c };
    }
    windows.push(best);
  }
  const lags = new Set(windows.map((w) => w.lag));
  const weakest = Math.min(...windows.map((w) => w.c));
  const preRoll = first / RATE;
  const length = samples.length / RATE;
  console.log(`preview: ${preview.trim()}`);
  console.log(
    `take: ${samples.length} frames (${length.toFixed(3)} s), pre-roll ${(preRoll * 1000).toFixed(1)} ms, ${windows.length} windows of 20 ms at lag ${[...lags].join(', ')}, the weakest correlating ${weakest.toFixed(3)}; main thread blocked ${BLOCK_MS} ms`,
  );
  if (lags.size !== 1) fail.push(`the take's lag against the file moves (${[...lags].join(', ')}): audio was dropped or repeated`);
  if (weakest < 0.8) fail.push(`a window correlates ${weakest.toFixed(3)} with the file`);
  if (Math.abs(preRoll - 0.05) > 0.001) fail.push(`pre-roll ${preRoll} s, not 50 ms`);
  if (Math.abs(length - 3.35) > 0.02) fail.push(`take is ${length} s, not 3 s of noise and 300 ms of release and 50 ms before it`);
  if (process.env.SHOTS) await page.locator('section.take').screenshot({ path: `${process.env.SHOTS}/record.png` });

  // The take saved opens as its page, where the editor's edge is dragged on the waveform and a cut placed, and its
  // harmonograph drawn as it plays (decision 028).
  step('editing the take');
  await page.locator('.takes article').getByRole('button', { name: 'Save' }).click();
  const wave = page.locator('.editor .wave');
  await wave.waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  const box = await wave.boundingBox();
  const startField = page.getByLabel('Start ms');
  const before = Number(await startField.inputValue());
  await page.mouse.move(box.x + 1, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  const after = Number(await startField.inputValue());
  const want = 0.25 * length * 1000;
  console.log(`edit: the start edge dragged from ${before} ms to ${after} ms (a quarter of the view is ${want.toFixed(0)} ms)`);
  if (Math.abs(after - want) > length * 1000 * 0.02) fail.push(`the start edge landed at ${after} ms, not about ${want.toFixed(0)} ms`);
  await page.getByRole('button', { name: /^Chop/ }).click();
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height / 2);
  if (!(await page.getByRole('button', { name: 'Chop into 2' }).isVisible())) fail.push('a tap in Chop placed no cut');
  if (!(await page.locator('.editor .graph canvas').isVisible())) fail.push('the editor shows no spectrogram');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/editor.png`, fullPage: true });
  // The harmonograph under the waveform: the take is noise, so its forks stay on C4 and G4, and it draws what plays.
  await page.getByRole('button', { name: 'Harmonograph' }).click();
  await page.getByRole('button', { name: /^▶ (The edit|Play)$/ }).click();
  await page.locator('.editor .figure canvas').first().waitFor();
  const tuned = await page.locator('.editor .figure p.soft').last().textContent();
  if (!/No clear pitch/.test(tuned)) fail.push(`the harmonograph found a pitch in noise: ${tuned}`);
  if (!(await page.locator('.editor .figure').getByText(/^3:2/).first().isVisible())) fail.push("the harmonograph's ratio readout is missing");
  step('harmonograph: noise, its forks on C4 and G4');
  if (process.env.SHOTS) {
    await page.waitForTimeout(1500);
    await page.locator('.editor .figure').screenshot({ path: `${process.env.SHOTS}/harmonograph.png` });
  }
  // The scalogram under the waveform, computed in cell-ui's worker (cell-universe#15).
  await page.getByRole('button', { name: 'Scalogram' }).click();
  await page.locator('.editor .graph canvas').first().waitFor();
  await page.locator('.editor .graph [role=status]').waitFor({ state: 'detached', timeout: 15000 });
  step('scalogram: drawn');
  if (process.env.SHOTS) await page.locator('.editor').screenshot({ path: `${process.env.SHOTS}/scalogram-take.png` });
  // Resampled to the EP-133's rate: a new page beside the take, its file 46,875 Hz and 32-bit float (decision 029).
  await page.getByLabel('Resample to').selectOption('46875');
  await page.getByRole('button', { name: 'Resample to 46.875 kHz' }).click();
  await page.locator('h1', { hasText: 'at 46.875 kHz' }).waitFor({ timeout: 15000 });
  const readout = (await page.locator('.readout').first().textContent()).replace(/\s+/g, ' ');
  if (!/46875 Hz/.test(readout) || !/32-bit/.test(readout)) fail.push(`the resample reads ${readout}`);
  step(`resampled: ${readout.trim()}`);
} catch (e) {
  fail.push(String(e));
} finally {
  await browser.close();
  process.kill(-vite.pid); // npx and the Vite it started, as a group
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
