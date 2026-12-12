// Record's end-to-end check (issue #14, decisions 024 and 090), run by hand, not by verify: it needs Chromium and takes about 30 s.
// Chromium's fake microphone plays a known file in a loop; the check records one take with the page's main thread
// blocked for 2000 ms in the middle of it, then requires the take to follow the file at one lag throughout, nothing
// dropped or repeated, its pre-roll and length as set, saved as a page as it ended (decision 031) and the take under
// way drawn while it ran; before that, that previewing keeps nothing; after it, a direct take and a rename, then the
// first take opened, its edge dragged and a cut placed in the sample editor, its harmonograph and scalogram drawn,
// and the edit resampled to the EP-133's rate. SHOTS=<dir> keeps pictures; PHONE=1 runs it on a phone's screen (`tools/phone.mjs`).
//   node tools/record/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pageOptions, phone } from '../phone.mjs';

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
  const page = await browser.newPage(pageOptions(process.env.SHOTS ? { viewport: { width: 1280, height: 1900 } } : {}));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  // The input's track and the context, kept so their own counts can say where a lost frame went (#20): frames the
  // browser captured and didn't deliver to the graph, and the context's underruns.
  await page.addInitScript(() => {
    const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      const s = await gum(c);
      window.__track = s.getAudioTracks()[0];
      return s;
    };
    const Context = window.AudioContext;
    window.AudioContext = class extends Context {
      constructor(o) {
        super(o);
        window.__context = this;
      }
    };
  });
  const counts = () =>
    page.evaluate(() => {
      const t = window.__track?.stats;
      const p = window.__context?.playbackStats;
      return { total: t?.totalFrames ?? NaN, delivered: t?.deliveredFrames ?? NaN, underruns: p?.underrunEvents ?? NaN, underrun: p?.underrunDuration ?? NaN };
    });
  step('opening the page');
  await page.goto(`http://localhost:${port}/#/record`);
  // the sample recorder's sheet (decision 090): the input in its Input tab, the trigger in its Trigger tab, no margin,
  // so an armed take is the slice the trigger and the release make, as before
  await page.getByRole('button', { name: 'Open the sample recorder' }).click();
  await page.getByRole('tab', { name: 'Input' }).click();
  await page.getByLabel('Channels').selectOption('1');
  await page.getByRole('button', { name: 'Open the input' }).first().click();
  await page.getByRole('tab', { name: 'Trigger' }).click();
  await page.getByRole('checkbox', { name: 'Release on' }).check();
  await page.getByRole('slider', { name: 'Release', exact: true }).fill('300');
  await page.getByRole('slider', { name: 'Margin', exact: true }).fill('0');
  const status = page.locator('.pill');

  step('previewing');
  // Previewing: a take starts and ends, and nothing is written.
  await status.filter({ hasText: /^Preview: (triggered|releasing)$/ }).waitFor({ timeout: 15000 });
  await status.filter({ hasText: /^Preview: waiting$/ }).waitFor({ timeout: 15000 });
  const preview = 'a preview triggered and ended';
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
  if (await page.locator('.takes article.take').count()) fail.push('previewing listed a take');

  step('arming');
  // Armed: wait for silence, arm, block the main thread once the take is recording; the take under way is drawn.
  await page.getByRole('button', { name: 'Arm', exact: true }).click();
  await status
    .filter({ hasText: /^Armed: recording$/ })
    .waitFor({ timeout: 15000 })
    .catch(async (e) => {
      throw new Error(`no recording 15 s after arming; the status reads: ${await status.allTextContents()}`, { cause: e });
    });
  await page
    .locator('.flow .writing')
    .first()
    .waitFor({ timeout: 5000 })
    .catch(() => fail.push('the take under way is not drawn'));
  await page.waitForTimeout(300);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/record-recording.png` });
  const countsBefore = await counts();
  await page.evaluate((ms) => {
    const end = performance.now() + ms;
    while (performance.now() < end);
  }, BLOCK_MS);
  step('waiting for the take, saved as it ends');
  await page.locator('.takes article.take').first().waitFor({ timeout: 15000 });
  // armed stays armed for the next phrase (decision 031): disarmed here, before the file loops into its noise again
  if (!(await page.getByRole('button', { name: 'Armed', exact: true }).isVisible())) fail.push('the recorder disarmed after a take');
  await page.getByRole('button', { name: 'Armed', exact: true }).click();
  const countsAfter = await counts();

  const take = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    let d = await root.getDirectoryHandle('library');
    for (const p of ['recordings', 'takes']) d = await d.getDirectoryHandle(p);
    for await (const [name, h] of d.entries()) if (name.endsWith('.wav')) return Array.from(new Uint8Array(await (await h.getFile()).arrayBuffer()));
  });
  const left = await page.evaluate(async () => {
    try {
      let n = 0;
      for await (const _ of (await (await navigator.storage.getDirectory()).getDirectoryHandle('takes')).keys()) n++;
      return n;
    } catch {
      return 0;
    }
  });
  if (left) fail.push(`${left} take files left in the recorder's storage after the take was saved`);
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
  // The one exception, and why it is not ours (#20): the fake microphone is driven by a timer, and on a loaded machine
  // one of its 10 ms buffers comes late; a buffer of silence goes through its resampler meanwhile (exact zeros, the
  // resampler's ringing at both ends) and the late buffer follows, so the take is 480 frames longer, nothing lost (1
  // cold run in 20 with the views and without them alike; the browser's own counts show nothing dropped). The worklet
  // copies what it is handed and sits after that resampler, so it can make no ringing. A run of 64 frames under 0.02
  // inside noise at a quarter of full scale is such a gap; each stretch between gaps must follow the file at one lag.
  const gaps = [];
  for (let i = first, quiet = 0; i <= Math.min(samples.length, first + 3 * RATE); i++) {
    if (i < samples.length && Math.abs(samples[i]) < 0.02) quiet++;
    else {
      if (quiet >= 64) gaps.push({ at: i - quiet, frames: quiet });
      quiet = 0;
    }
  }
  const inserted = gaps.reduce((n, g) => n + g.frames, 0);
  const gapsBefore = (i) => gaps.filter((g) => g.at + g.frames <= i);
  const at = (i) => pcm[((i % pcm.length) + pcm.length) % pcm.length] / 32768;
  const W = RATE / 50;
  const lagOf = (from, span, reach) => {
    const shift = gapsBefore(from).reduce((n, g) => n + g.frames, 0);
    let best = { lag: 0, c: -1 };
    for (let lag = -reach; lag <= reach; lag++) {
      let xy = 0,
        xx = 0,
        yy = 0;
      for (let i = from; i < from + span; i++) {
        const x = samples[i],
          y = at(i + offset - shift + lag);
        xy += x * y;
        xx += x * x;
        yy += y * y;
      }
      const c = xy / Math.sqrt(xx * yy);
      if (c > best.c) best = { lag, c };
    }
    return best;
  };
  const windows = [];
  for (let from = first + W; from + W <= first + 3 * RATE + inserted - W; from += W)
    if (!gaps.some((g) => from < g.at + g.frames && g.at < from + W)) windows.push({ ...lagOf(from, W, 64), from, stretch: gapsBefore(from).length });
  const stretches = Array.from({ length: gaps.length + 1 }, (_, k) => windows.filter((w) => w.stretch === k));
  const weakest = Math.min(...windows.map((w) => w.c));
  const preRoll = first / RATE;
  const length = (samples.length - inserted) / RATE;
  console.log(`preview: ${preview.trim()}`);
  console.log(
    `take: ${samples.length} frames (${(samples.length / RATE).toFixed(3)} s), pre-roll ${(preRoll * 1000).toFixed(1)} ms, ${windows.length} windows of 20 ms at lag ${stretches.map((st) => [...new Set(st.map((w) => w.lag))].join(', ')).join(' | ')}, the weakest correlating ${weakest.toFixed(3)}; main thread blocked ${BLOCK_MS} ms`,
  );
  for (const g of gaps)
    console.log(`the browser's input underran: ${g.frames} quiet frames ${((g.at - first) / RATE).toFixed(3)} s into the noise, the stretch after it at its own lag`);
  console.log(
    `input: ${countsAfter.total - countsAfter.delivered} of ${countsAfter.total} frames captured and not delivered (${countsAfter.total - countsAfter.delivered - (countsBefore.total - countsBefore.delivered)} while recording); context: ${countsAfter.underruns} underruns, ${(countsAfter.underrun * 1000).toFixed(1)} ms (${countsAfter.underruns - countsBefore.underruns} while recording)`,
  );
  stretches.forEach((st, k) => {
    const lags = new Set(st.map((w) => w.lag));
    if (lags.size <= 1) return;
    // where the lag moves inside a stretch, how far: searched up to a quarter second
    const w = st.find((x) => x.lag !== st[0].lag);
    const far = lagOf(w.from + W / 2, W / 2, RATE / 4);
    console.log(
      `moved: ${((w.from - first) / RATE).toFixed(3)} s into the noise, the take follows at lag ${far.lag} (correlating ${far.c.toFixed(3)}), ${far.lag - st[0].lag} frames from the stretch's`,
    );
    fail.push(`the take's lag against the file moves inside stretch ${k} (${[...lags].join(', ')}): audio was dropped or repeated`);
  });
  if (weakest < 0.8) fail.push(`a window correlates ${weakest.toFixed(3)} with the file`);
  if (Math.abs(preRoll - 0.05) > 0.001) fail.push(`pre-roll ${preRoll} s, not 50 ms`);
  if (Math.abs(length - 3.35) > 0.02) fail.push(`take is ${length} s past its gaps, not 3 s of noise and 300 ms of release and 50 ms before it`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/record.png` });

  // A direct take: Record now, whatever the trigger, until stopped; a second row, marked direct.
  step('a direct take');
  await page.locator('.foot').getByRole('button', { name: 'Record', exact: true }).click();
  await status.filter({ hasText: /^Recording directly$/ }).waitFor({ timeout: 5000 });
  await page.waitForTimeout(800);
  await page.locator('.foot').getByRole('button', { name: 'Stop recording', exact: true }).click();
  await page.locator('.takes article.take').nth(1).waitFor({ timeout: 15000 });
  // the sheet put back: the takes are the Record view's below it
  await page.keyboard.press('Escape');
  if (!(await page.locator('.takes article.take').first().getByText('direct').isVisible())) fail.push('the newest take is not the direct one');
  // renamed in place: its page's title
  const titleField = page.locator('.takes article.take').first().getByLabel("The take's title");
  await titleField.fill('A direct one');
  await titleField.press('Enter');
  await page.waitForTimeout(1000);
  if ((await titleField.inputValue()) !== 'A direct one') fail.push(`the rename did not hold: ${await titleField.inputValue()}`);
  if (process.env.SHOTS) await page.locator('section.takes').screenshot({ path: `${process.env.SHOTS}/takes.png` });

  // The take saved opens as its page, where a tap near the time rail's start trims, a tap on the rail
  // chops, and its harmonograph drawn as it plays (decisions 028 and 100).
  step('editing the take');
  await page.locator('.takes article.take').nth(1).getByRole('button', { name: 'Open' }).click();
  await page.getByRole('button', { name: /^Open .* large$/ }).click({ timeout: 15000 }); // the editor's sheet (decision 079)
  const wave = page.locator('.editor .wave');
  await wave.waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  const box = await wave.boundingBox();
  const startField = page.getByLabel('Start ms', { exact: true });
  // the trim a step on the take's card, its fields unfolded by a tap (decision 120); none yet, it starts at 0
  const trimStep = page.locator('.editor .card .fold').filter({ hasText: 'Trim' });
  const startNow = async () => {
    if (!(await trimStep.count())) return 0;
    if (!(await startField.isVisible())) await trimStep.click();
    return Number(await startField.inputValue());
  };
  const before = await startNow();
  const rail = await page.getByTitle('Tap: a trim near either end, a chop between').boundingBox();
  // a tap near the rail's start trims there, as the level rail's fades (decision 110)
  await page.mouse.click(box.x + box.width * 0.2, rail.y + rail.height * 0.8);
  const after = await startNow();
  const want = 0.2 * length * 1000;
  console.log(`edit: a tap trimmed from ${before} ms to ${after} ms (a fifth of the view is ${want.toFixed(0)} ms)`);
  if (Math.abs(after - want) > length * 1000 * 0.02) fail.push(`the trim landed at ${after} ms, not about ${want.toFixed(0)} ms`);
  await page.mouse.click(rail.x + rail.width * 0.6, rail.y + rail.height * 0.8);
  if ((await page.locator('.editor .cards .card').count()) !== 2) fail.push('a tap on the time rail made no chop');
  if (!(await page.locator('.editor .graph canvas').isVisible())) fail.push('the editor shows no spectrogram');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/editor.png`, fullPage: true });
  // The harmonograph under the waveform: the take is noise, so its forks stay on C4 and G4, and it draws what plays.
  await page.getByRole('button', { name: 'Under the waveform' }).click();
  await page.getByRole('menuitemradio', { name: /^Harmonograph/ }).click();
  await page.getByRole('button', { name: 'Hear slice 1' }).click();
  await page.locator('.editor .figure canvas').first().waitFor();
  const tuned = await page.locator('.editor .figure p.tuned').textContent();
  if (!/No clear pitch/.test(tuned)) fail.push(`the harmonograph found a pitch in noise: ${tuned}`);
  if (!(await page.locator('.editor .figure').getByText(/^3:2/).first().isVisible())) fail.push("the harmonograph's ratio readout is missing");
  step('harmonograph: noise, its forks on C4 and G4');
  if (process.env.SHOTS) {
    await page.waitForTimeout(1500);
    await page.locator('.editor .figure').screenshot({ path: `${process.env.SHOTS}/harmonograph.png` });
  }
  // The scalogram under the waveform, computed in cell-ui's worker (cell-universe#15).
  await page.getByRole('button', { name: 'Under the waveform' }).click();
  await page.getByRole('menuitemradio', { name: /^Scalogram/ }).click();
  await page.locator('.editor .graph canvas').first().waitFor();
  await page.locator('.editor .graph [role=status]').waitFor({ state: 'detached', timeout: 15000 });
  step('scalogram: drawn');
  if (process.env.SHOTS) await page.locator('.editor').screenshot({ path: `${process.env.SHOTS}/scalogram-take.png` });
  // Resampled to the EP-133's rate: a new page beside the take, its file 46,875 Hz and 32-bit float (decision 029).
  // the chop taken off by its ×, kept as a bounce at the EP-133's rate (decision 075)
  // on a phone's rail a mark is a slim grip: a tap on it shows its ×
  if (phone) await page.getByRole('slider', { name: /^Mark 2 of/ }).click();
  await page.getByRole('button', { name: 'Take mark 2 off' }).click();
  await page.getByRole('button', { name: 'Bounce', exact: true }).click();
  await page.locator('.editor .opts').click();
  await page.getByLabel('Resample to').selectOption('46875');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.locator('h1', { hasText: 'at 46.875 kHz' }).waitFor({ timeout: 15000 });
  // (what its file is, said once in the page's head, #229)
  const readout = (await page.locator('.line').filter({ hasText: /kHz/ }).first().textContent()).replace(/\s+/g, ' ');
  if (!/46\.8[78] kHz/.test(readout) || !/32-bit/.test(readout)) fail.push(`the resample reads ${readout}`);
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
