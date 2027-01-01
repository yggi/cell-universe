// A multitrack in headless Chromium (decision 084), run by hand, not by verify (about 20 s): a project folder named as
// a Zoom LiveTrak L6max writes one (`RECORDER/250512_193000/`: TRACK01_01.wav and TRACK02_01.wav mono, TRACK05_ST_01.wav
// stereo, MASTER_01.wav, a project file not read; 48 kHz 32-bit float as the manual says) imported from Import; its
// page a bundle of layout multitrack with its tracks in channel order and the master apart; the mixer heard, track 2
// muted and track 1 panned left, kept as the page's `mix` and undone by Ctrl Z, kept again; bounced into a stereo
// recording, its left louder than its right. SHOTS=<dir> keeps pictures.
//   node tools/multitrack/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const RATE = 48000;
/** A 32-bit float WAV of `channels`, as the L6max writes. */
function float32(channels) {
  const n = channels[0].length;
  const c = channels.length;
  const b = Buffer.alloc(44 + n * c * 4);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * c * 4, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(3, 20);
  b.writeUInt16LE(c, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * c * 4, 28);
  b.writeUInt16LE(c * 4, 32);
  b.writeUInt16LE(32, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * c * 4, 40);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) b.writeFloatLE(channels[k][i], 44 + (i * c + k) * 4);
  return b;
}
const tone = (hz, amp) => Float32Array.from({ length: RATE }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / RATE));
const project = join(mkdtempSync(join(tmpdir(), 'multitrack-')), '250512_193000');
mkdirSync(project);
writeFileSync(join(project, 'TRACK01_01.wav'), float32([tone(220, 0.5)]));
writeFileSync(join(project, 'TRACK02_01.wav'), float32([tone(330, 0.5)]));
writeFileSync(join(project, 'TRACK05_ST_01.wav'), float32([tone(440, 0.2), tone(440, 0.2)]));
writeFileSync(join(project, 'MASTER_01.wav'), float32([tone(220, 0.3), tone(330, 0.3)]));
writeFileSync(join(project, 'L6maxPRJDATA.l6maxprj'), Buffer.from('not read'));

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
let shot = () => {};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  /** The library's files under a folder, each its text (a WAV its size). */
  const files = (dir) =>
    page.evaluate(async (d) => {
      const out = {};
      try {
        let at = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
        for (const p of d.split('/')) at = await at.getDirectoryHandle(p);
        for await (const [name, h] of at.entries()) {
          if (h.kind !== 'file') continue;
          const f = await h.getFile();
          out[name] = name.endsWith('.wav') ? f.size : await f.text();
        }
      } catch {
        /* none yet */
      }
      return out;
    }, dir);
  const until = async (ok, ms = 10000) => {
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(100)) if (await ok()) return true;
    return false;
  };
  shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });
  const DIR = 'recordings/multitrack/livetrak-2025-05-12-19-30';

  await page.goto(`http://localhost:${port}/#/import`);
  await page.getByLabel('A project folder').setInputFiles(project);
  await page
    .getByText(/^Imported LiveTrak 2025-05-12 19:30/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 15000 });
  const got = await files(DIR);
  const pages = Object.keys(got).filter((n) => n.endsWith('.md'));
  check(Object.keys(got).filter((n) => n.endsWith('.wav')).length === 4 && !Object.keys(got).some((n) => n.endsWith('.l6maxprj')), 'four WAVs kept, the project file not read');
  const bundleName = pages.find((n) => got[n].includes('layout: multitrack'));
  const bundle = () => files(DIR).then((f) => f[bundleName] ?? '');
  const b = await bundle();
  check(!!bundleName, `a multitrack bundle (${bundleName})`);
  const order = [...b.matchAll(/\[\[[^\]]*?(track-\d)[^\]]*\]\]/g)].map((m) => m[1]);
  check(order.join(',') === 'track-1,track-2,track-5', `its tracks in channel order (${order.join(', ')})`);
  check(/master: \["\[\[[^\]]*-master\]\]"\]/.test(b), 'its master apart');
  check(/tracks:\s*\n(\s+- \{\}\s*\n){3}/.test(b) || b.includes('mix:'), 'a mix of each track');
  const stereo = pages.find((n) => /track-5/.test(n));
  check(/channels: 2/.test(got[stereo] ?? ''), 'the stereo track a recording of two channels');

  await page.getByRole('region', { name: 'Mixer' }).waitFor({ timeout: 10000 });
  await shot('1-mixer');
  await page.getByRole('button', { name: 'Mute track 2' }).click();
  await page.getByRole('slider', { name: 'Track 1 pan' }).fill('-1');
  await page.getByRole('button', { name: 'Mix', exact: true }).click();
  check(await until(() => page.locator('[aria-label="Stop"]').first().isVisible()), 'the mix heard');
  await page.getByRole('button', { name: 'Keep the mix' }).click();
  check(await until(async () => /mute: true/.test(await bundle()) && /pan: -1/.test(await bundle())), "kept: track 2 muted, track 1 left, on the bundle's page");
  await shot('2-kept');
  await page.keyboard.press('Control+z');
  check(await until(async () => !/mute: true/.test(await bundle())), 'Ctrl Z takes the mix back');
  await page.getByRole('button', { name: 'Mute track 2' }).click();
  await page.getByRole('slider', { name: 'Track 1 pan' }).fill('-1');
  await page.getByLabel("The bounce's title").fill('Show mix');
  await page.getByRole('button', { name: 'Bounce', exact: true }).click();
  await page
    .getByText(/^Bounced Show mix/)
    .first()
    .waitFor({ timeout: 15000 });
  check(/mute: true/.test(await bundle()), 'the mix kept with its bounce');
  const after = await files(DIR);
  const mixPage = Object.entries(after).find(([n, t]) => n.endsWith('.md') && /title: Show mix/.test(t));
  check(
    !!mixPage && /channels: 2/.test(mixPage[1]) && /bits: 32/.test(mixPage[1]) && mixPage[1].includes(`[[${DIR}/`),
    'the bounce a stereo 32-bit float recording, its source the bundle',
  );
  const levels = await page.evaluate(async (dir) => {
    let at = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    for (const p of dir.split('/')) at = await at.getDirectoryHandle(p);
    const f = await (await at.getFileHandle('show-mix.wav')).getFile();
    const v = new DataView(await f.arrayBuffer());
    let l = 0;
    let r = 0;
    for (let i = 44; i + 8 <= v.byteLength; i += 8) {
      l = Math.max(l, Math.abs(v.getFloat32(i, true)));
      r = Math.max(r, Math.abs(v.getFloat32(i + 4, true)));
    }
    return { l, r };
  }, DIR);
  check(levels.l > levels.r * 1.5, `its left louder than its right, track 1 panned there (${levels.l.toFixed(2)} against ${levels.r.toFixed(2)})`);
  await shot('3-bounce');
} catch (e) {
  await Promise.resolve(shot('failed')).catch(() => {});
  fail.push(String(e));
  console.error(e);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`${fail.length} failed:\n${fail.join('\n')}`);
  process.exit(1);
}
