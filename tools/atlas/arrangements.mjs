// The atlas's arrangements end to end (decision 103), run by hand, not by verify: it needs Chromium and takes about 90 s.
// A library of 240 synthetic sounds (kicks, snares, hats, basses, leads, pads, textures) and an album of eight synthetic
// pieces is imported, and crates made of them: on the recordings' view the 240 balance into at most 120 marks, none
// overlapping, the crowds clusters named by their sounds; a crate of twelve drums shows each one's waveform at the whole
// atlas; the album stacks its pieces a row each, in its order or by length, from the left, centred or shifted by tone,
// each waveform shaded along its time; a crate of 48 sounds on the EP-133's pads and one of 64 on the Circuit Tracks'.
// SHOTS=<dir> keeps a picture of each.
//   node tools/atlas/arrangements.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const RATE = 16000;
let seed = 7;
const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32) * 2 - 1;
/** A 16-bit mono WAV of `seconds` of `f(t, i)`. */
function wavOf(seconds, f) {
  const frames = Math.round(seconds * RATE);
  const b = Buffer.alloc(44 + frames * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + frames * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) b.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, f(i / RATE, i)))), 44 + i * 2);
  return b;
}
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const sine = (f, t) => Math.sin(2 * Math.PI * f * t);
/** A one-pole lowpass over noise, `a` near 1 the darker. */
const noise = (a) => {
  let y = 0;
  return () => (y = a * y + (1 - a) * rand()) / Math.sqrt((1 - a) / (1 + a));
};

// the sounds: a kind each, with a few of its parameters drawn at random
const KINDS = {
  kick: (g) => wavOf(0.3 + 0.4 * Math.random(), (t) => g * Math.exp(-t / 0.08) * sine(45 + 90 * Math.exp(-t / 0.02), t)),
  snare: (g) => {
    const n = noise(0.3);
    return wavOf(0.25 + 0.2 * Math.random(), (t) => g * Math.exp(-t / 0.07) * (0.6 * n() + 0.4 * sine(190, t)));
  },
  hat: (g) => {
    const n = noise(0);
    let p = 0;
    return wavOf(0.06 + 0.2 * Math.random(), (t) => {
      const x = n();
      const y = x - p;
      p = x;
      return g * Math.exp(-t / 0.03) * y * 0.7;
    });
  },
  bass: (g) => {
    const f = hz(33 + Math.floor(Math.random() * 15));
    return wavOf(0.6 + 1.2 * Math.random(), (t) => g * Math.exp(-t / 0.9) * (0.8 * sine(f, t) + 0.2 * sine(2 * f, t)));
  },
  lead: (g) => {
    const f = hz(60 + Math.floor(Math.random() * 20));
    return wavOf(0.8 + 2 * Math.random(), (t) => g * Math.min(1, t * 40) * Math.exp(-t / 2) * (sine(f, t) + 0.3 * sine(3 * f, t)) * 0.7);
  },
  pad: (g) => {
    const f = hz(48 + Math.floor(Math.random() * 24));
    const s = 4 + 8 * Math.random();
    return wavOf(s, (t) => g * Math.min(1, t / 1.5, (s - t) / 1.5) * (sine(f, t) + sine(f * 1.5, t) * 0.5 + sine(f * 1.007, t) * 0.6) * 0.4);
  },
  texture: (g) => {
    const n = noise(0.9 + 0.09 * Math.random());
    const s = 3 + 10 * Math.random();
    return wavOf(s, (t) => g * Math.min(1, t / 0.5, (s - t) / 0.5) * n() * 0.5);
  },
};
const COUNTS = { kick: 40, snare: 30, hat: 40, bass: 35, lead: 35, pad: 30, texture: 30 };

// the album: eight pieces, each sections of a chord's tone, a beat, and noise, so its shade moves along its time
const SCALE = [57, 60, 62, 64, 67, 69, 72];
function piece(i) {
  const seconds = [192, 96, 238, 64, 150, 118, 44, 210][i];
  const noisy = [0.1, 0.5, 0.2, 0.8, 0.3, 0.05, 0.6, 0.15][i];
  const loud = [0.7, 0.5, 0.9, 0.35, 0.8, 0.6, 0.4, 0.75][i];
  const n = noise(0.5);
  const section = 6 + (i % 3) * 4;
  return wavOf(seconds, (t) => {
    const s = Math.floor(t / section);
    const f = hz(SCALE[(s * (i + 2)) % SCALE.length]);
    const beat = (t * 2) % 1;
    const tone = 0.5 * sine(f, t) + 0.25 * sine(f * 1.25, t) + 0.2 * sine(f / 2, t);
    const kick = Math.exp(-beat / 0.06) * sine(55, beat);
    const wash = ((s + i) % 4 === 0 ? 1 : noisy) * n();
    const swell = 0.55 + 0.45 * Math.sin((2 * Math.PI * t) / (seconds / 2));
    return loud * Math.min(1, t / 2, (seconds - t) / 3) * swell * (tone * (1 - noisy) + 0.5 * kick + 0.4 * wash);
  });
}
const TITLES = ['dawn', 'drift', 'long-hall', 'static', 'tide', 'glass', 'interlude', 'coda'];

const dir = mkdtempSync(join(tmpdir(), 'atlas-arrangements-'));
const sounds = [];
for (const [kind, count] of Object.entries(COUNTS))
  for (let i = 0; i < count; i++) {
    const name = `${kind}-${String(i + 1).padStart(2, '0')}`;
    writeFileSync(join(dir, `${name}.wav`), KINDS[kind](0.15 + 0.8 * Math.random()));
    sounds.push(name);
  }
const pieces = TITLES.map((t, i) => {
  const name = `${String(i + 1).padStart(2, '0')}-${t}`;
  writeFileSync(join(dir, `${name}.wav`), piece(i));
  return name;
});

const fail = [];
const check = (ok, what) => (ok ? console.log(`✓ ${what}`) : fail.push(what));
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.locator('main .lens').screenshot({ path: `${process.env.SHOTS}/arrange-${name}.png` }));
const until = async (f, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 200))) if (await f()) return true;
  return false;
};
// every frame the atlas draws, sampled in the page: its zoom and each mark's centre, until `watched` stops it
const watch = (atlas) =>
  atlas.evaluate((el) => {
    const frames = (window.__frames = []);
    const r = el.getBoundingClientRect();
    const tick = () => {
      const at = {};
      for (const g of el.querySelectorAll('[data-item]')) {
        const b = g.querySelector('rect:not(.halo), circle.disc')?.getBoundingClientRect();
        if (b) at[g.getAttribute('data-item')] = [b.x + b.width / 2 - r.x, b.y + b.height / 2 - r.y];
      }
      frames.push({ k: Number(el.dataset.zoom), at });
      if (!window.__stop) requestAnimationFrame(tick);
    };
    window.__stop = false;
    requestAnimationFrame(tick);
  });
// the most a mark moved on its own in one frame: against the view's own move that frame (its zoom, and the shift most
// marks share), so a zoom or a pan carrying every mark doesn't count
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
async function watched(page) {
  const frames = await page.evaluate(() => ((window.__stop = true), window.__frames));
  let worst = 0;
  for (let i = 1; i < frames.length; i++) {
    const f = frames[i].k / frames[i - 1].k;
    const both = Object.entries(frames[i].at).filter(([key]) => frames[i - 1].at[key]);
    const tx = median(both.map(([key, [x]]) => x - frames[i - 1].at[key][0] * f));
    const ty = median(both.map(([key, [, y]]) => y - frames[i - 1].at[key][1] * f));
    for (const [key, [x, y]] of both) {
      const [wx, wy] = frames[i - 1].at[key];
      worst = Math.max(worst, Math.hypot(x - wx * f - tx, y - wy * f - ty));
    }
  }
  return { frames: frames.length, worst };
}
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 2 });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));

  step(`importing ${sounds.length} sounds and ${pieces.length} pieces`);
  await page.goto(`http://localhost:${port}/#/import`);
  await page.locator('input[type=file][accept^=".wav"]').setInputFiles([...sounds, ...pieces].map((n) => join(dir, `${n}.wav`)));
  await page
    .getByText(/^Imported/)
    .first()
    .waitFor({ timeout: 120000 });

  step('crates made of them');
  const shuffled = [...sounds].sort(() => Math.random() - 0.5);
  const crates = {
    drums: ['kick-01', 'kick-02', 'kick-03', 'snare-01', 'snare-02', 'snare-03', 'hat-01', 'hat-02', 'hat-03', 'hat-04', 'kick-04', 'snare-04'],
    album: pieces,
    kit: shuffled.slice(0, 48),
    pack: shuffled.slice(48, 112),
  };
  await page.evaluate(async (crates) => {
    const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const dir = await lib.getDirectoryHandle('crates', { create: true });
    for (const [name, members] of Object.entries(crates)) {
      const w = await (await dir.getFileHandle(`${name}.md`, { create: true })).createWritable();
      await w.write(`---\nkind: crate\ntitle: ${name[0].toUpperCase()}${name.slice(1)}\nmembers:\n${members.map((m) => `  - "[[recordings/imported/${m}]]"`).join('\n')}\n---\n`);
      await w.close();
    }
  }, crates);
  await page.reload();

  step('the recordings’ view by sound');
  await page.evaluate(() => (location.hash = '#/recordings'));
  const atlas = page.locator('main .atlas');
  await atlas.waitFor({ timeout: 15000 });
  await watch(atlas);
  check(await until(async () => !(await page.getByText(/^measuring/).count()), 180000), 'every recording measured');
  await page.waitForTimeout(500);
  const loading = await watched(page);
  check(loading.worst < 24, `no mark jumps as the recordings arrive, measured one by one (${loading.frames} frames; the most a frame moved one: ${loading.worst.toFixed(0)} px)`);
  // the last arrival's layout eased into, its marks setting off one after another
  await until(async () => !(await atlas.evaluate((el) => el.hasAttribute('data-moving'))), 5000);
  const marks = await atlas.locator('[data-item]').count();
  check(marks <= 120, `at most 120 marks drawn (${marks})`);
  check((await atlas.locator('.cluster').count()) > 0, 'the crowds clusters');
  const overlapping = await atlas.evaluate((el) => {
    // circles by their centres, pills by their boxes
    const r = [...el.querySelectorAll('[data-item] > rect:not(.halo), [data-item] > circle.disc')].map((e) => e.getBoundingClientRect());
    let n = 0;
    for (let i = 0; i < r.length; i++)
      for (let j = i + 1; j < r.length; j++) {
        const a = r[i];
        const b = r[j];
        const round = (x) => Math.abs(x.width - x.height) < 1;
        const apart =
          round(a) && round(b)
            ? Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) - (a.width + b.width) / 2
            : Math.max(Math.max(a.left, b.left) - Math.min(a.right, b.right), Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
        if (apart < -2) n++;
      }
    return n;
  });
  check(overlapping === 0, `no marks overlapping (${overlapping})`);
  await shot(page, '1-library');
  const box = await atlas.boundingBox();
  // a slow zoom in and back out, in small steps
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.35);
  await watch(atlas);
  for (const dy of [...Array(24).fill(-30), ...Array(24).fill(30)]) {
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(500);
  const zooming = await watched(page);
  check(zooming.worst < 24, `no mark jumps as the zoom moves in small steps (${zooming.frames} frames; the most a frame moved one on its own: ${zooming.worst.toFixed(0)} px)`);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -200);
  await page.waitForTimeout(500);
  await shot(page, '2-library-zoomed');

  const crate = async (name, title) => {
    await page.evaluate((n) => (location.hash = `#/crates/crates/${n}`), name);
    await page.getByRole('button', { name: 'Atlas', exact: true }).click({ timeout: 15000 });
    await atlas.waitFor();
    await page.waitForTimeout(400);
    step(title);
  };
  const arrange = async (label) => {
    await page.getByRole('button', { name: 'Arrange' }).click();
    await page
      .getByRole('menuitemradio')
      .filter({ has: page.locator('.words > span', { hasText: new RegExp(`^${label}$`) }) })
      .click();
    await page.waitForTimeout(500);
  };

  await crate('drums', 'a crate of twelve drums, by sound');
  check(await until(async () => (await atlas.locator('path.wave').count()) === 12, 8000), `each drum’s waveform at the whole atlas (${await atlas.locator('path.wave').count()})`);
  await shot(page, '3-drums');

  await crate('album', 'an album, in its order, shifted by tone');
  await arrange('Album');
  const rowsY = async () =>
    atlas.evaluate((el) => [...el.querySelectorAll('[data-key]')].map((g) => [g.getAttribute('data-key'), g.querySelector('rect:not(.halo)').getBoundingClientRect().y]));
  const ys = await rowsY();
  check(ys.length === 8 && ys.every(([, y], i) => i === 0 || y > ys[i - 1][1]), 'its eight pieces a row each, in its order');
  check(await until(async () => (await atlas.locator('linearGradient').count()) === 8, 20000), 'each waveform shaded along its time');
  await shot(page, '4-album-tone');
  await arrange('Album, left');
  await shot(page, '5-album-left');
  await arrange('Album by length');
  await shot(page, '6-album-length');

  await crate('kit', 'a crate of 48 on the EP-133’s pads');
  await arrange('EP-133 pads');
  check((await atlas.locator('circle.cell').count()) === 48, 'its 48 pads');
  check((await atlas.locator('[data-key]').count()) === 48, 'a sound on each');
  await shot(page, '7-ep133');

  await crate('pack', 'a crate of 64 on the Circuit Tracks’ pads');
  await arrange('Circuit Tracks pads');
  check((await atlas.locator('circle.cell').count()) === 64, 'its 64 pads, two pages of 32');
  await shot(page, '8-circuit-tracks');
  await page.reload();
  await atlas.waitFor({ timeout: 15000 }).catch(() => {});
  check(await until(async () => (await atlas.locator('circle.cell').count()) === 64, 8000), 'the arrangement kept across a reload');
} catch (e) {
  fail.push(String(e).split('\n')[0]);
  if (process.env.SHOTS)
    await browser
      .contexts()[0]
      ?.pages()[0]
      ?.screenshot({ path: `${process.env.SHOTS}/arrange-failed.png` });
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
