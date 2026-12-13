// The sample recorder in headless Chromium (decision 090, cell-universe#115), run by hand, not by verify (about 45 s):
// Chromium's fake microphone loops a file of three hits (0.3 s of noise at 0.5, 2.0 and 3.5 s of every 6 s); the
// sheet opened, a rolling buffer of 5 s, a margin of 100 ms. Unarmed: three slices marked and nothing written, one
// soon let go and later gone; one kept by hand while held; armed: three takes, each its slice and its margins; direct:
// one take of 7 s cut at every slice in it, its cuts the editor's slices; one named and tagged on its card and kept by
// Edit, the editor's sheet opening on it; no long task over 50 ms while it previews. Then (decision 110) the slice kept
// stays at the flow's left, dropping it asks, a slice chosen to be dropped is in limbo once let go and dropped when
// another is chosen, and Pause holds the buffer.
// SHOTS=<dir> keeps pictures; PHONE=1 runs it on a phone's screen (`tools/phone.mjs`).
//   node tools/sampler/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pageOptions } from '../phone.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const RATE = 48000;
const HITS = [0.5, 2.0, 3.5];
const pcm = new Int16Array(6 * RATE);
let seed = 1;
for (const h of HITS)
  for (let i = h * RATE; i < (h + 0.3) * RATE; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    pcm[i] = ((seed >>> 16) % 16384) - 8192 || 1;
  }
const dir = mkdtempSync(join(tmpdir(), 'sampler-e2e-'));
const file = join(dir, 'hits.wav');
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
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${file}`, '--autoplay-policy=no-user-gesture-required'],
});
let shot = () => {};
try {
  const page = await browser.newPage(pageOptions({ viewport: { width: 1280, height: 900 } }));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });
  const until = async (ok, ms = 15000) => {
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(100)) if (await ok()) return true;
    return false;
  };
  /** The takes written and saved: each recording's frames in `recordings/takes`. */
  const saved = () =>
    page.evaluate(async () => {
      const out = [];
      try {
        let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
        for (const p of ['recordings', 'takes']) d = await d.getDirectoryHandle(p);
        for await (const [name, h] of d.entries())
          if (name.endsWith('.wav')) {
            const b = new DataView(await (await h.getFile()).arrayBuffer());
            out.push({ name, frames: b.getUint32(40, true) / (b.getUint16(22, true) * (b.getUint16(34, true) / 8)) });
          }
      } catch {
        /* none yet */
      }
      return out.sort((a, b) => a.name.localeCompare(b.name));
    });
  const chips = page.locator('dialog .cards .card');
  await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => e.duration))).observe({ type: 'longtask', buffered: true });
  });

  await page.goto(`http://localhost:${port}/#/record`);
  await page.getByRole('button', { name: 'Open the sample recorder' }).click();
  await page.getByRole('tab', { name: 'Input' }).click();
  await page.getByLabel('Channels').selectOption('1');
  await page.getByRole('slider', { name: 'Rolling buffer seconds' }).fill('5');
  await page.getByRole('tab', { name: 'Trigger' }).click();
  await page.getByRole('checkbox', { name: 'Release on' }).check();
  await page.getByRole('slider', { name: 'Release', exact: true }).fill('200');
  await page.getByRole('slider', { name: 'Margin', exact: true }).fill('100');
  await page.getByRole('button', { name: 'Open the input' }).first().click();
  await page.evaluate(() => (window.__long = []));

  // unarmed: three slices, nothing written; one soon let go, then gone
  // the 5 s picture holds the three hits of a loop: wait until all three have ended
  const ended = () => chips.evaluateAll((cs) => cs.slice(0, 3).map((c) => c.textContent));
  check(await until(async () => (await chips.count()) >= 3 && (await ended()).every((t) => /550 ms/.test(t))), 'three slices marked while previewing');
  const lengths = await ended();
  check(
    lengths.every((t) => /550 ms/.test(t)),
    `each 550 ms: its 50 ms pre-roll, 300 ms of sound and 200 ms of release (${lengths.map((t) => t.match(/\d+ ms/)?.[0]).join(', ')})`,
  );
  check(
    await until(() =>
      page
        .locator('dialog .card.soon')
        .count()
        .then((n) => n > 0),
    ),
    'a slice in the ring’s oldest quarter shown soon let go, its time left',
  );
  check(
    await until(() =>
      page
        .locator('dialog .card.gone')
        .count()
        .then((n) => n > 0),
    ),
    'a slice past the ring shown let go',
  );
  const long = await page.evaluate(() => window.__long);
  check(!long.some((d) => d > 50), `no long task over 50 ms while previewing (${long.map((d) => Math.round(d)).join(', ') || 'none'})`);
  check((await saved()).length === 0, 'nothing written while previewing');
  await shot('1-preview');

  // by hand: the newest held slice, its margins with it: 550 + 2 × 100 ms
  const held = page.locator('dialog .card:not(.gone):not(.kept):not(.open)');
  await until(() => held.count().then((n) => n > 0));
  await held
    .last()
    .getByRole('button', { name: /^Choose slice/ })
    .click();
  await page.getByRole('button', { name: /^Keep \d+$/ }).click();
  check(await until(() => saved().then((s) => s.length === 1)), 'one slice kept by hand');
  const hand = (await saved())[0];
  check(Math.abs(hand.frames / RATE - 0.75) < 0.03, `kept with its margins: ${(hand.frames / RATE).toFixed(3)} s, about 0.75`);
  await shot('2-kept');

  // the slice kept stays in view once the ring lets it go: the keep area at the flow's left (decision 110)
  const keptCells = page.locator('dialog .flow .kept-cell.kept');
  check(await until(() => keptCells.count().then((n) => n === 1), 12000), 'the slice kept stays at the flow’s left once the buffer lets it go');
  // dropping it asks first; No leaves it kept
  await page
    .locator('dialog .card.kept')
    .first()
    .getByRole('button', { name: /kept, press to drop it/ })
    .click();
  const ask = page.getByRole('dialog', { name: /^Drop / });
  check(await until(() => ask.isVisible(), 5000), 'dropping a kept slice asks first');
  await ask.getByRole('button', { name: 'Cancel' }).click();
  check((await saved()).length === 1, 'and No leaves it kept');

  // the slice chosen, to be dropped, is in limbo once the ring lets it go: held and said so until another is chosen
  const drop = page.locator('dialog .card.drop:not(.gone):not(.open):not(.limbo)');
  await until(() => drop.count().then((n) => n > 0));
  await drop
    .first()
    .getByRole('button', { name: /^Choose slice/ })
    .click();
  check(
    await until(
      () =>
        page
          .locator('dialog .card.limbo')
          .count()
          .then((n) => n === 1),
      12000,
    ),
    'the slice chosen in limbo once the buffer lets it go',
  );
  check(/has left the buffer/.test((await page.locator('dialog .status').textContent()) ?? ''), 'and said so at the foot');
  check((await page.locator('dialog .flow .kept-cell.limbo').count()) === 1, 'and shown at the flow’s left, in limbo');
  await page
    .locator('dialog .card:not(.limbo):not(.gone)')
    .last()
    .getByRole('button', { name: /^Choose slice/ })
    .click();
  check(
    await until(
      () =>
        page
          .locator('dialog .card.limbo')
          .count()
          .then((n) => n === 0),
      3000,
    ),
    'choosing another drops it',
  );

  // paused, the buffer holds: no slice comes, the flow says so; let go, they come again
  await page.getByRole('button', { name: 'Pause the buffer' }).click();
  check(await until(() => page.locator('dialog .flow .held-word').isVisible(), 3000), 'Pause holds the buffer, the flow saying so');
  // (the page says held at once; the worker gets the pause after the blocks already sent it, and a slice sounding then
  // may still end and come: a second for it to, on a slow runner, before counting, then two held, cell-universe#266)
  await page.waitForTimeout(1000);
  const pausedCount = await chips.count();
  await page.waitForTimeout(2000);
  check((await chips.count()) === pausedCount, `nothing comes while it is held (${pausedCount} slices)`);
  await page.getByRole('button', { name: 'Let the buffer run on' }).click();
  check(await until(() => chips.count().then((n) => n > pausedCount), 8000), 'let go, slices come again');
  await shot('2-keep-area');

  // armed: three slices kept, each with its margins
  await page.getByRole('button', { name: 'Arm', exact: true }).click();
  check(await until(() => saved().then((s) => s.length >= 4), 20000), 'three takes armed');
  await page.getByRole('button', { name: 'Armed', exact: true }).click();
  const armed = (await saved()).slice(1, 4);
  check(
    armed.every((t) => Math.abs(t.frames / RATE - 0.75) < 0.03),
    `each its slice and its margins (${armed.map((t) => (t.frames / RATE).toFixed(3)).join(', ')} s)`,
  );
  await shot('3-armed');

  // direct: 7 s, nothing let go, each slice that starts in it a cut
  const before = (await saved()).length;
  await page.locator('.foot').getByRole('button', { name: 'Record', exact: true }).click();
  await page.waitForTimeout(7000);
  await page.locator('.foot').getByRole('button', { name: 'Stop recording', exact: true }).click();
  check(await until(() => saved().then((s) => s.length === before + 1)), 'one direct take');
  const direct = (await saved()).at(-1);
  check(Math.abs(direct.frames / RATE - 7) < 0.3, `of about 7 s (${(direct.frames / RATE).toFixed(2)} s), longer than the ring`);
  await page.keyboard.press('Escape');
  const row = page.locator('.takes article.take').first();
  const edit = await row.getByRole('button', { name: /^Edit ·/ }).textContent();
  const cuts = Number(edit.match(/· (\d+)/)?.[1] ?? 0) - 1;
  check(cuts >= 3 && cuts <= 5, `its row's Edit says its ${cuts + 1} slices`);
  await shot('4-direct');
  await row.getByRole('button', { name: 'Open', exact: true }).click();
  await page.getByRole('button', { name: /^Open .* large$/ }).click({ timeout: 15000 });
  await page.locator('.editor .cards').waitFor({ timeout: 15000 });
  const cards = await page.locator('.editor .cards .card').count();
  check(cards === cuts + 1, `the editor opened with its cuts: ${cards} slices`);
  await shot('5-editor');

  // named and tagged on its card, then Edit: kept as named and handed to the editor, its sheet open (decision 093)
  await page.goto(`http://localhost:${port}/#/record`);
  await page.getByRole('button', { name: 'Open the sample recorder' }).click();
  const named = page.locator('dialog .card:not(.gone):not(.kept):not(.open)');
  await until(() => named.count().then((n) => n > 0));
  const card = named.last();
  await until(() =>
    card
      .locator('.tag')
      .count()
      .then((n) => n > 0),
  );
  const tag = (await card.locator('.tag').first().textContent()).trim();
  await card.getByRole('textbox').fill('My hit');
  await card.getByRole('textbox').press('Enter');
  await card.locator('.tag').first().click();
  check((await card.locator('.tag[aria-pressed="true"]').count()) === 1, `a tag suggested from its sound ticked (${tag})`);
  await page.locator('.foot').getByRole('button', { name: 'Edit', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'My hit, edited' });
  check(await until(() => sheet.isVisible(), 15000), "Edit kept it as named and opened the editor's sheet");
  const md = await page.evaluate(async () => {
    let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    for (const p of ['recordings', 'takes']) d = await d.getDirectoryHandle(p);
    for await (const [name, h] of d.entries()) if (name.endsWith('.md') && name.startsWith('my-hit')) return (await h.getFile()).text();
    return '';
  });
  check(new RegExp(`tags: \\[recorded, ${tag}\\]`).test(md), `its page tagged recorded and ${tag}`);
  await shot('6-edit');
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
console.log('\nThe sample recorder: all checks passed.');
