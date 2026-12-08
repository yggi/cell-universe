// Background recording in headless Chromium (decision 088, cell-universe#116), run by hand, not by verify (about 25 s):
// a fake input of four channels, each a tone of its own (220, 330, 440 and 550 Hz), stands in for an interface (its
// tones made in the recording's context, as Chromium's streams carry two channels at most); Record
// started from the audio tab, the bar's audio icon saying it records while the person goes elsewhere, the meters lit;
// stopped and kept: four mono recordings of the same length, each its own tone, and a multitrack bundle of them with a
// mix, one change undone by Ctrl Z; its lanes large, a lane each channel and the loudest said in dB; then a recording left by a reload offered again and kept. SHOTS=<dir> keeps pictures; PHONE=1 runs it on a phone's screen (`tools/phone.mjs`).
//   node tools/background/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pageOptions } from '../phone.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const TONES = [220, 330, 440, 550];

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
let shot = () => {};
try {
  const page = await browser.newPage(pageOptions({ viewport: { width: 1280, height: 1000 } }));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  // the input: four tones, one a channel. Chromium carries no more than two channels through a MediaStream, so the
  // stream is a stand-in whose track says four, and the context that opens it gets the tones merged in its own graph:
  // everything from the capture worklet on is the app's
  await page.addInitScript((tones) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = new MediaStreamAudioDestinationNode(new AudioContext()).stream;
      const track = stream.getAudioTracks()[0];
      const settings = track.getSettings.bind(track);
      track.getSettings = () => ({ ...settings(), channelCount: tones.length, deviceId: 'fake-four' });
      Object.defineProperty(track, 'label', { value: 'Fake Four' });
      stream.__fake = true;
      return stream;
    };
    const source = AudioContext.prototype.createMediaStreamSource;
    AudioContext.prototype.createMediaStreamSource = function (stream) {
      if (!stream.__fake) return source.call(this, stream);
      const merge = this.createChannelMerger(tones.length);
      tones.forEach((hz, k) => {
        const o = new OscillatorNode(this, { frequency: hz });
        o.connect(new GainNode(this, { gain: 0.25 })).connect(merge, 0, k);
        o.start();
      });
      return merge;
    };
  }, TONES);
  shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });
  const until = async (ok, ms = 10000) => {
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(100)) if (await ok()) return true;
    return false;
  };
  /** The files' names under the library's folder `dir`, at any depth: quick to ask again and again. */
  const names = (dir) =>
    page.evaluate(async (d) => {
      const out = [];
      const walk = async (at, path) => {
        for await (const [name, h] of at.entries()) h.kind === 'directory' ? await walk(h, `${path}/${name}`) : out.push(`${path}/${name}`);
      };
      try {
        await walk(await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle(d), d);
      } catch {
        /* none */
      }
      return out;
    }, dir);
  /** Every file under the library's folder `dir`, at any depth: a page its text, a WAV its bytes as numbers. */
  const files = (dir) =>
    page.evaluate(async (d) => {
      const out = {};
      const walk = async (at, path) => {
        for await (const [name, h] of at.entries()) {
          if (h.kind === 'directory') await walk(h, `${path}/${name}`);
          else {
            const f = await h.getFile();
            out[`${path}/${name}`] = name.endsWith('.wav') ? Array.from(new Uint8Array(await f.arrayBuffer())) : await f.text();
          }
        }
      };
      try {
        let at = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
        for (const p of d.split('/')) at = await at.getDirectoryHandle(p);
        await walk(at, d);
      } catch {
        /* none yet */
      }
      return out;
    }, dir);
  /** A 24-bit WAV's frames and the crossings of zero upward a second, by its header. */
  const measure = (bytes) => {
    const b = Buffer.from(bytes);
    const rate = b.readUInt32LE(24);
    const bits = b.readUInt16LE(34);
    const channels = b.readUInt16LE(22);
    let data = 12;
    while (b.toString('latin1', data, data + 4) !== 'data') data += 8 + b.readUInt32LE(data + 4);
    const size = b.readUInt32LE(data + 4);
    const frames = size / (channels * (bits / 8));
    let ups = 0;
    let was = 0;
    for (let i = 0; i < frames; i++) {
      const v = b.readIntLE(data + 8 + i * channels * 3, 3);
      if (was < 0 && v >= 0) ups++;
      was = v;
    }
    return { frames, rate, bits, channels, hz: (ups * rate) / frames };
  };

  await page.goto(`http://localhost:${port}/#/recordings`);
  await page
    .getByRole('button', { name: /^Audio/ })
    .first()
    .click();
  const record = page.getByRole('region', { name: 'Record' });
  await record.waitFor({ timeout: 15000 });
  // previewed first: the inputs ticked opened and metered, each with a scope, nothing written (decision 110)
  const litNow = () => page.locator('.meters .meter > span').evaluateAll((s) => s.filter((x) => parseFloat(x.style.getPropertyValue('--share')) > 10).length);
  await record.getByRole('button', { name: 'Preview' }).click();
  check(await until(async () => (await litNow()) === 4), `previewed, each channel lit before anything is recorded (${await litNow()})`);
  check((await names('recordings')).length === 0, 'and nothing written while previewed');
  await record.getByRole('button', { name: 'Record' }).click();
  await page.getByRole('region', { name: 'Recording' }).waitFor({ timeout: 10000 });
  check(
    await until(async () =>
      /Audio, recording 0:00:0[1-9]/.test(
        (await page
          .getByRole('button', { name: /^Audio, recording/ })
          .first()
          .getAttribute('aria-label')) ?? '',
      ),
    ),
    "the bar's audio icon says it records",
  );
  const meters = await page.locator('.meters .meter').count();
  check(meters === 4, `a meter each channel (${meters})`);
  const lit = await page.locator('.meters .meter > span').evaluateAll((s) => s.filter((x) => parseFloat(x.style.getPropertyValue('--share')) > 10).length);
  check(lit === 4, `each lit (${lit})`);
  await shot('1-recording');
  // large: the workbench, a lane each channel flowing into its meter, one readout (decision 093)
  await page.getByRole('button', { name: 'See the lanes large' }).click();
  const lanes = page.getByRole('group', { name: /Each channel's last minute/ });
  await lanes.waitFor({ timeout: 5000 });
  const laneCount = await lanes.locator('.names span').count();
  check(laneCount === 4, `a lane each channel (${laneCount})`);
  check(await until(async () => /^−\d/.test((await lanes.locator('output').textContent()) ?? '')), `the loudest lane said in dB (${await lanes.locator('output').textContent()})`);
  await page.waitForTimeout(1500);
  await shot('1b-lanes');
  await page.keyboard.press('Escape');
  // elsewhere while it records
  await page.goto(`http://localhost:${port}/#/scores`);
  await page.waitForTimeout(2500);
  check(
    /Audio, recording/.test(
      (await page
        .getByRole('button', { name: /^Audio/ })
        .first()
        .getAttribute('aria-label')) ?? '',
    ),
    'still recording in another view',
  );
  await page.getByRole('button', { name: 'Stop and keep' }).click();
  await page
    .getByText(/kept: 4 tracks, and a mix of them/)
    .first()
    .waitFor({ timeout: 15000 });
  await shot('2-kept');
  const got = await files('recordings');
  const wavs = Object.entries(got).filter(([n]) => n.endsWith('.wav'));
  const pages = Object.entries(got).filter(([n]) => n.endsWith('.md'));
  check(wavs.length === 4, `four WAVs (${wavs.length})`);
  const m = wavs.map(([n, b]) => ({ n, ...measure(b) }));
  check(
    m.every((x) => x.channels === 1 && x.bits === 24 && x.rate === m[0].rate),
    `each mono 24-bit at one rate (${m.map((x) => `${x.channels}/${x.bits}/${x.rate}`).join(', ')})`,
  );
  const frames = m.map((x) => x.frames);
  check(Math.max(...frames) === Math.min(...frames) && frames[0] > m[0].rate * 3, `of one length, over 3 s (${frames.join(', ')})`);
  const heard = m.map((x) => Math.round(x.hz)).sort((a, b) => a - b);
  check(
    heard.every((hz, k) => Math.abs(hz - TONES[k]) < 3),
    `each its own tone (${heard.join(', ')} Hz)`,
  );
  const bundle = pages.find(([, t]) => /layout: multitrack/.test(t));
  check(!!bundle && (bundle[1].match(/\[\[/g) ?? []).length === 4 && /mix:/.test(bundle[1]), 'a multitrack bundle of the four, with a mix');
  check(pages.filter(([, t]) => /kind: recording/.test(t) && /tags: \[recorded, track\]/.test(t)).length === 4, 'four recording pages tagged recorded and track');
  await page.keyboard.press('Control+z');
  check(await until(async () => !(await names('recordings')).some((n) => n.endsWith('.md'))), 'Ctrl Z takes the whole recording back');

  // a reload while it records: its tracks kept on disk, offered again and kept
  const audioTab = async () => {
    const tab = page.getByRole('button', { name: /^Audio/ }).first();
    if ((await tab.getAttribute('aria-pressed')) !== 'true') await tab.click();
  };
  await audioTab();
  await page.getByRole('region', { name: 'Record' }).getByRole('button', { name: 'Record' }).click();
  await page.getByRole('region', { name: 'Recording' }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(1500);
  await page.reload();
  await audioTab();
  await page.getByText(/A closed tab left 4 tracks/).waitFor({ timeout: 15000 });
  check(true, 'a reload leaves its four tracks, offered again');
  await shot('3-left');
  await page.getByRole('button', { name: 'Keep', exact: true }).click();
  await page
    .getByText(/^Recording found again .* kept: 4 tracks/)
    .first()
    .waitFor({ timeout: 15000 });
  const again = await files('recordings');
  check(Object.keys(again).filter((n) => n.endsWith('.wav')).length === 4, 'kept: four WAVs and their bundle');
  check(!(await page.getByText(/A closed tab left/).isVisible()), 'nothing left on offer');
} catch (e) {
  fail.push(String(e?.stack ?? e));
  await shot('failed');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`\n${fail.length} failed:\n${fail.join('\n')}`);
  process.exit(1);
}
console.log('\nBackground recording: all checks passed.');
