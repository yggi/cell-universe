// The sample editor's keeping (decision 075) in headless Chromium, run by hand, not by verify (about 30 s): a two-second
// take imported and opened; two fingers part on the waveform and it zooms, Fit takes it back; a mark dragged in from the
// time rail's start trims; a low-pass switched on and the edit heard, rendered by cells; New in Recipe keeps a page beside it
// whose recipe has the effect; Overwrite in Recipe replaces the take's recipe, the file as it was; Bounce's red
// Overwrite asks first, No sends nothing, Yes with "Don't ask again" writes the file shorter and turns the question off;
// Ctrl Z brings the file back; a second overwrite goes without asking; undone, two taps on the time rail chop it into
// three slices, a section toggled dead on the strip and back, a mark taken off by its ×, a fade and a duck made on the
// level rail, a mark's line dragged, a slice chosen by a tap and by its card, and New in Bounce makes three files of their own (decision 100). SHOTS=<dir> keeps pictures; PHONE=1 runs it on a phone's screen (`tools/phone.mjs`).
//   node tools/editor/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pageOptions, phone } from '../phone.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

// two seconds of noise under a tone, 16-bit at 48 kHz
const RATE = 48000;
const pcm = new Int16Array(2 * RATE);
let seed = 1;
for (let i = 0; i < pcm.length; i++) {
  seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  pcm[i] = Math.round(32767 * (0.3 * Math.sin((2 * Math.PI * 220 * i) / RATE) + 0.2 * (seed / 2 ** 31 - 1)));
}
const head = Buffer.alloc(44);
head.write('RIFF', 0);
head.writeUInt32LE(36 + pcm.byteLength, 4);
head.write('WAVEfmt ', 8);
head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20);
head.writeUInt16LE(1, 22);
head.writeUInt32LE(RATE, 24);
head.writeUInt32LE(RATE * 2, 28);
head.writeUInt16LE(2, 32);
head.writeUInt16LE(16, 34);
head.write('data', 36);
head.writeUInt32LE(pcm.byteLength, 40);
const wav = join(mkdtempSync(join(tmpdir(), 'editor-')), 'take.wav');
writeFileSync(wav, Buffer.concat([head, Buffer.from(pcm.buffer)]));

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
try {
  const page = await browser.newPage(pageOptions({ viewport: { width: 1280, height: 1100 } }));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  const text = (path) =>
    page.evaluate(async (p) => {
      try {
        let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
        const parts = p.split('/');
        for (const d of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(d);
        const f = await (await dir.getFileHandle(parts.at(-1))).getFile();
        return p.endsWith('.wav') ? String(f.size) : await f.text();
      } catch {
        return null;
      }
    }, path);
  const until = async (ok, ms = 10000) => {
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(100)) if (await ok()) return true;
    return false;
  };
  const shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });

  await page.goto(`http://localhost:${port}/#/import`);
  await page.locator('input[type=file][accept^=".wav"]').setInputFiles(wav);
  await page
    .getByText(/^Imported/)
    .first()
    .waitFor({ timeout: 15000 });
  await page.goto(`http://localhost:${port}/#/recordings`);
  await page.getByRole('button', { name: 'Table', exact: true }).click({ timeout: 15000 }); // the table lens, not the atlas (decision 103)
  await page.getByRole('link', { name: 'take' }).first().click({ timeout: 15000 });
  // small on the page, the whole editor in its sheet on a tap (decision 079)
  const peek = page.getByRole('button', { name: /^Open .* large$/ });
  await peek.locator('canvas').first().waitFor({ timeout: 15000 });
  const wave = page.locator('dialog .sheet-editor .wave');
  const sheet = async () => {
    if (!(await wave.isVisible())) await peek.click();
    await wave.locator('canvas').first().waitFor({ timeout: 15000 });
  };
  await shot('small');
  await sheet();
  const md = (await page.evaluate(() => location.hash)).replace(/^#\/recordings\//, '');
  const pagePath = `${decodeURIComponent(md)}.md`;
  const folder = pagePath.split('/').slice(0, -1).join('/');
  const filePath = () => text(pagePath).then((t) => `${folder ? `${folder}/` : ''}${/attachment: (.+)/.exec(t ?? '')?.[1]}`);
  const sizeOf = async () => Number(await text(await filePath()));
  const before = await sizeOf();
  check(before === 44 + pcm.byteLength, `the take's file is ${before} bytes`);

  // two fingers part on the waveform: it zooms, and Fit is offered
  const fit = page.getByRole('button', { name: 'Fit' });
  check(await fit.isDisabled(), 'the whole take is shown');
  const box = await wave.boundingBox();
  const y = box.y + box.height / 2;
  // real touches, as a phone's: two points down, parting, lifted
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, xs) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ x, y, id })) });
  const at = (f) => box.x + box.width * f;
  await touch('touchStart', [at(0.45), at(0.55)]);
  for (let k = 1; k <= 10; k++) await touch('touchMove', [at(0.45 - k * 0.02), at(0.55 + k * 0.02)]);
  await touch('touchEnd', []);
  check(await until(async () => !(await fit.isDisabled()), 3000), 'two fingers parting zoom the waveform in');
  await fit.click();

  // a mark dragged in from the time rail's start, a quarter of the way: the first from a side trims
  const start = page.getByRole('spinbutton', { name: 'Start ms' });
  const tab = page.getByRole('button', { name: 'Drag in a mark from the start' });
  const g = await tab.boundingBox();
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 4, g.y + g.height / 2, { steps: 8 });
  await page.mouse.up();
  const startMs = Number(await start.inputValue());
  check(startMs > 400 && startMs < 600, `a mark dragged in from the start trimmed to ${startMs} ms`);
  check((await page.locator('dialog .strip .cell:not(.on)').count()) === 1, 'the lead a dead section on the strip');
  await start.fill('500');
  await start.press('Enter');

  // the harmonograph, levelled and sized in the sheet: a 220 Hz tone at a third of full scale fills its frame (decision 079)
  await page.getByRole('button', { name: 'Under the waveform' }).click();
  await page.getByRole('menuitemradio', { name: /^Harmonograph/ }).click();
  check(await page.getByRole('slider', { name: "The figure's size" }).isVisible(), 'the harmonograph has its size');
  check((await page.getByRole('button', { name: 'Level' }).getAttribute('aria-pressed')) === 'true', 'and levels by default');
  const tuned = (await page.locator('dialog .figure p.tuned').last().textContent()) ?? '';
  check(/pitch, 2(19|20|21)\.\d Hz/.test(tuned), `its forks tuned to the take's 220 Hz through its noise: ${tuned.trim()}`);
  await page.getByRole('button', { name: 'The edit' }).click();
  await page.waitForTimeout(1200);
  if (shots) await page.locator('dialog .figure').screenshot({ path: join(shots, 'harmonograph.png') });
  await page.getByRole('button', { name: 'Level' }).click();
  await page.getByRole('button', { name: 'The edit' }).click();
  await page.waitForTimeout(1200);
  if (shots) await page.locator('dialog .figure').screenshot({ path: join(shots, 'harmonograph-unlevelled.png') });
  await page.getByRole('button', { name: 'Level' }).click();
  await page.getByRole('button', { name: 'Under the waveform' }).click();
  await page.getByRole('menuitemradio', { name: /^Spectrogram/ }).click();

  // nothing scrolls in the sheet, and its keeping is in view (decision 082)
  check(await page.locator('dialog .body').evaluate((b) => b.scrollHeight <= b.clientHeight + 1), 'the sheet does not scroll');
  check(await page.getByRole('button', { name: 'New', exact: true }).isVisible(), 'New is in view');
  check(/1 change/.test((await page.locator('dialog header .pill').textContent()) ?? ''), 'the head says one change');

  // a low-pass, heard
  await page.getByRole('tab', { name: /Effect/ }).click();
  await page.getByRole('button', { name: 'Low-pass' }).click();
  check(await page.getByRole('slider', { name: 'Low-pass' }).isVisible(), 'the low-pass has its slider');
  await page.getByRole('button', { name: 'The edit' }).click();
  check(await until(async () => (await page.getByRole('button', { name: 'Rendering the effect…' }).count()) === 0, 20000), 'the edit is heard, rendered by cells');
  check(
    (await page
      .locator('.problems, [role=alert]')
      .filter({ hasText: /cells|effect/i })
      .count()) === 0,
    'with nothing said against it',
  );
  await shot('editor');

  // New in Recipe: a page beside it with the effect
  await page.getByLabel('New title').fill('take dark');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const darkPath = `${folder ? `${folder}/` : ''}take-dark.md`;
  check(await until(async () => /effect:\n\s+lpf: \d+/.test((await text(darkPath)) ?? '')), 'New keeps a page beside it, its recipe with the effect');
  check(!(await wave.isVisible()), 'New puts the sheet away');
  await page.goBack();
  await sheet();
  await start.fill('500');
  await start.press('Enter');
  await page.getByRole('tab', { name: /Effect/ }).click();
  await page.getByRole('button', { name: 'Low-pass' }).click();

  // Overwrite in Recipe: amber, the recipe replaced, the file as it was
  await page.getByRole('button', { name: 'Overwrite', exact: true }).click();
  check(await until(async () => /recipe:[\s\S]*effect:/.test((await text(pagePath)) ?? '')), 'Overwrite in Recipe writes the take’s recipe');
  check((await sizeOf()) === before, 'and leaves its file alone');

  // Bounce: the red Overwrite asks; No sends nothing
  await sheet();
  await page.getByRole('button', { name: 'Bounce', exact: true }).click();
  const red = page.getByRole('button', { name: 'Overwrite the file' });
  await red.click();
  const dialog = page.locator('dialog.dialog');
  await dialog.waitFor();
  check(await dialog.getByText('Don’t ask again').isVisible(), 'the red Overwrite asks, with a box to tick');
  await shot('ask');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.waitForTimeout(300);
  check((await sizeOf()) === before, 'No leaves the file alone');

  // Yes with the box ticked: the file shorter, its recipe gone, the question off
  await red.click();
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Overwrite the file' }).click();
  check(await until(async () => (await sizeOf()) !== before, 20000), 'Yes overwrites the file');
  const after = await sizeOf();
  const frames = (after - 44) / 4;
  check(frames > 1.45 * RATE && frames < 1.6 * RATE + 4 * RATE, `the file is the edit, 32-bit float, ${frames} frames (1.5 s and a tail at most)`);
  const overwritten = (await text(pagePath)) ?? '';
  check(!overwritten.includes('recipe:') && overwritten.includes('bits: 32'), 'its page has no recipe and says 32 bits');
  const kept = await page.evaluate(() => localStorage.getItem('cell-universe.settings') ?? JSON.stringify(Object.fromEntries(Object.entries(localStorage))));
  check(kept.includes('editor-overwrite-warning'), `"Don't ask again" turned the question off: ${kept.slice(0, 120)}`);

  // Ctrl Z brings the file back
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  check(await until(async () => (await sizeOf()) === before), 'Ctrl Z brings the file back');

  // a second overwrite goes without asking
  await sheet();
  await page.getByRole('button', { name: 'Bounce', exact: true }).click();
  await start.fill('1500');
  await start.press('Enter');
  await red.click();
  await page.waitForTimeout(300);
  check((await dialog.count()) === 0 || !(await dialog.isVisible()), 'the second overwrite asks nothing');
  check(await until(async () => (await sizeOf()) < before * 0.75, 20000), 'and writes the file');

  // chopped in Bounce: a file of its own per slice
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  check(await until(async () => (await sizeOf()) === before), 'Ctrl Z brings the file back again');
  await sheet();
  const rail = await page.getByTitle('Tap to chop here').boundingBox();
  const tapRail = async (f) => (await page.mouse.click(rail.x + rail.width * f, rail.y + rail.height * 0.8), await page.waitForTimeout(250));
  for (const f of [0.4, 0.7]) await tapRail(f);
  if (shots) await page.screenshot({ path: join(shots, 'debug-chop.png') });
  check((await page.locator('dialog .cards .card').count()) === 3, 'two taps on the time rail, three slices in the legend');
  // a section turned dead on the strip and back
  const cells = page.locator('dialog .strip .cell');
  const middle = cells.nth(2);
  await middle.click();
  check((await page.locator('dialog .cards .card').count()) === 2, 'a section turned dead leaves two slices');
  await middle.click();
  check((await page.locator('dialog .cards .card').count()) === 3, 'and back on, three');
  // a third mark, taken off by its ×
  await tapRail(0.85);
  check((await page.locator('dialog .cards .card').count()) === 4, 'a third tap, four slices');
  // short of room (a phone's rail), a mark is a slim grip: a tap on it shows its ×
  if (phone) await page.getByRole('slider', { name: 'Mark 4 of 4' }).click();
  await page.getByRole('button', { name: 'Take mark 4 off' }).click();
  check((await page.locator('dialog .cards .card').count()) === 3, 'its × takes it off');
  // the level rail: a fade in near a slice's start, its edge at silence; a duck in its middle, the end edge shown beside it
  const level = await page.getByTitle(/^Tap: a fade in/).boundingBox();
  const tapLevel = (f) => page.mouse.click(level.x + level.width * f, level.y + level.height / 2);
  const silentEdge = page.locator('dialog .hull [aria-valuetext="silent"]');
  await tapLevel(0.43);
  check((await silentEdge.count()) === 1, 'a tap near a slice’s start fades it in: its start edge silent');
  await tapLevel(0.55);
  check((await page.locator('dialog .hull .pt:not(.edge)').count()) === 2, 'a tap in its middle ducks it: a knee and a duck between the edges');
  check((await page.locator('dialog .hull .pt.edge').count()) === 2, 'the slice’s two edges shown, the others hidden at full');
  await page.waitForTimeout(300); // the waveform redrawn as the hull leaves it
  await shot('chopped');
  // a point close to another shows its × once chosen
  await page.getByRole('button', { name: 'Edge level, silent' }).click();
  await page.getByRole('button', { name: 'Set the edge back to full' }).first().click();
  check((await silentEdge.count()) === 0, 'the edge’s × sets it back to full');
  // a mark's line grabbed on the waveform, away from its handle
  const markSlider = page.getByRole('slider', { name: /^Mark 3 of 3$/ });
  const was = Number(await markSlider.getAttribute('aria-valuenow'));
  const dur = Number(await markSlider.getAttribute('aria-valuemax'));
  const wb = await page.locator('dialog .pics .wave').boundingBox();
  const lx = wb.x + wb.width * (was / dur);
  await page.mouse.move(lx, wb.y + wb.height * 0.9);
  await page.mouse.down();
  await page.mouse.move(lx + wb.width * 0.05, wb.y + wb.height * 0.9, { steps: 6 });
  await page.mouse.up();
  const now = Number(await markSlider.getAttribute('aria-valuenow'));
  check(now > was + dur * 0.03, `a mark's line dragged anywhere along it moves it: ${was.toFixed(3)} s to ${now.toFixed(3)} s`);
  // a short tap on a slice in the waveform chooses it; a tap anywhere on its card too
  await page.mouse.click(wb.x + wb.width * 0.9, wb.y + wb.height * 0.9);
  check(await until(async () => (await page.locator('dialog .cards .card').nth(2).getAttribute('class')).includes('sel'), 2000), 'a tap on a slice chooses it');
  await page.locator('dialog .cards .card').nth(0).dispatchEvent('click');
  check(await until(async () => (await page.locator('dialog .cards .card').nth(0).getAttribute('class')).includes('sel'), 2000), 'a tap on a card chooses its slice');
  const name1 = page.getByRole('textbox', { name: "Slice 1's title" });
  // a tone under noise has no clear word: it is numbered, from the recording's title while the title is the one suggested
  check(await until(async () => (await page.locator('dialog .cards .card').first().getByText(/dB$/).count()) > 0, 3000), 'each slice measured');
  const named = await name1.inputValue();
  check(/^take 1( \S+)?$/.test(named), `a slice named from the recording and its sound: ${named}`);
  await page.getByRole('button', { name: 'Chop', exact: true }).click();
  await page.getByRole('button', { name: 'Name by sound' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Bounce', exact: true }).click();
  await page.getByLabel('New title').fill('take slice');
  await page.getByRole('button', { name: /^New · 3/ }).click();
  const slice = (n) => `${folder ? `${folder}/` : ''}take-slice-${n}`;
  check(await until(async () => !!(await text(`${slice(3)}.md`)), 20000), 'New in Bounce chops it into three pages');
  const sizes = await Promise.all([1, 2, 3].map((n) => text(`${slice(n)}.wav`).then(Number)));
  check(
    sizes.every((b) => b > 44),
    `each slice a file of its own: ${sizes.join(', ')} bytes`,
  );
  const sliceMd = (await text(`${slice(1)}.md`)) ?? '';
  check(!sliceMd.includes('recipe:') && sliceMd.includes('attachment: take-slice-1.wav'), 'a slice has no recipe and its own attachment');
  check((await sizeOf()) === before, 'and the take is as it was');
} catch (e) {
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
