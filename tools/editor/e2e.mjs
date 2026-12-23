// The sample editor's keeping (decision 075) in headless Chromium, run by hand, not by verify (about 30 s): a two-second
// take imported and opened; the waveform a quarter to a third of the sheet, its one card under it (decision 120); two
// fingers part on the waveform and it zooms, Fit takes it back; a tap near the time rail's start trims, the trim a step
// on the card; a low-pass switched on from the card's More and the edit heard, rendered by cells, its playhead shown at
// once; New in Recipe keeps a page beside it whose recipe has the effect; Overwrite in Recipe replaces the take's recipe, the file as it was; Bounce's red
// Overwrite asks first, No sends nothing, Yes with "Don't ask again" writes the file shorter and turns the question off;
// Ctrl Z brings the file back; a second overwrite goes without asking; undone, two taps on the time rail chop it into
// three slices, each card under its slice, a section toggled dead on the strip and back, a mark taken off by its ×, a
// fade and a duck made on the level rail, a mark's line dragged, a slice chosen by a tap and by its card, one slice's
// gain its own, a card's suggested chop making a fourth, and Keep all in Bounce makes files of their own (decision 100). SHOTS=<dir> keeps pictures; PHONE=1 runs it on a phone's screen (`tools/phone.mjs`).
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
  // the pictures a fixed share of the sheet, the waveform a quarter to a third of it; one card, the whole take (decision 120)
  const sheetBox = await page.locator('dialog.sheet').boundingBox();
  const waveBox = await wave.boundingBox();
  const share = waveBox.height / sheetBox.height;
  check(share >= 0.24 && share <= 0.34, `the waveform is ${(share * 100).toFixed(0)} % of the sheet`);
  check((await page.locator('dialog .cards .card').count()) === 1, 'one card, for the one slice');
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

  // a tap on the time rail a fifth of the way: near the start it trims (decision 110), a step on the card, unfolded to set it
  const start = page.getByRole('spinbutton', { name: 'Start ms' });
  // the trim's fields: its step unfolded, or the step made by the card's Trim where there is none yet
  const trimStep = async () => {
    if (await start.isVisible()) return;
    const step = page.locator('dialog .card .fold').filter({ hasText: 'Trim' });
    if (await step.count()) await step.click();
    else await page.getByRole('button', { name: 'Trim', exact: true }).click();
  };
  const g = await page.getByTitle('Tap: a trim near either end, a chop between').boundingBox();
  await page.mouse.click(box.x + box.width / 5, g.y + g.height * 0.8);
  await trimStep();
  const startMs = Number(await start.inputValue());
  check(startMs > 300 && startMs < 500, `a tap near the time rail's start trimmed to ${startMs} ms`);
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
  const hear = page.getByRole('button', { name: 'Hear slice 1' });
  await hear.click();
  await page.waitForTimeout(1200);
  if (shots) await page.locator('dialog .figure').screenshot({ path: join(shots, 'harmonograph.png') });
  await page.getByRole('button', { name: 'Level' }).click();
  await hear.click();
  await page.waitForTimeout(1200);
  if (shots) await page.locator('dialog .figure').screenshot({ path: join(shots, 'harmonograph-unlevelled.png') });
  await page.getByRole('button', { name: 'Level' }).click();
  await page.getByRole('button', { name: 'Under the waveform' }).click();
  await page.getByRole('menuitemradio', { name: /^Spectrogram/ }).click();

  // nothing scrolls in the sheet, and its keeping is in view (decisions 082 and 120)
  check(await page.locator('dialog .body').evaluate((b) => b.scrollHeight <= b.clientHeight + 1), 'the sheet does not scroll');
  check(await page.getByRole('button', { name: 'New', exact: true }).isVisible(), 'New is in view, on the card');
  check(/1 change/.test((await page.locator('dialog header .pill').textContent()) ?? ''), 'the head says one change');
  const offers = (await page.getByRole('group', { name: 'Next for slice 1' }).getByRole('button').allTextContents()).map((t) => t.trim());
  check(offers.some((t) => /^Chop /.test(t)) && offers.includes('Fade in') && offers.some((t) => /^Normalise/.test(t)), `the card offers what next: ${offers.join(', ')}`);

  // a low-pass from the card's More, heard, its playhead shown in the frame the tap lands in
  await page.getByRole('button', { name: 'More for slice 1' }).click();
  await page.getByRole('button', { name: 'Low-pass' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  check(await page.getByRole('slider', { name: 'Low-pass' }).isVisible(), 'the low-pass a step on the card, with its slider');
  // (the card drawn again once Done closes its More: its play waited for before it is hooked)
  await hear.waitFor({ timeout: 10000 });
  const playheadAt = page.evaluate(
    () =>
      new Promise((resolve) => {
        const b = document.querySelector('dialog [aria-label="Hear slice 1"]');
        b.addEventListener('click', () => requestAnimationFrame(() => requestAnimationFrame(() => resolve(document.querySelector('dialog .wave')?.innerHTML.length ?? 0))), {
          once: true,
        });
      }),
  );
  await hear.click();
  await playheadAt;
  check(await until(async () => (await page.getByRole('button', { name: 'Stop slice 1' }).count()) === 1, 20000), 'the edit is heard, rendered by cells, its card’s play a stop');
  check(
    (await page
      .locator('.problems, [role=alert]')
      .filter({ hasText: /cells|effect/i })
      .count()) === 0,
    'with nothing said against it',
  );
  // its head kept, so the next time it opens it starts at once (decision 121)
  check(await until(async () => /\.wav":\{"size":\d+/.test((await text('.heads/kept.json')) ?? '')), 'the effect’s head is kept in .heads/');
  await shot('editor');

  // New in Recipe: a page beside it with the effect, named on its card
  await page.getByLabel("Slice 1's title").fill('take dark');
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const darkPath = `${folder ? `${folder}/` : ''}take-dark.md`;
  check(await until(async () => /effect:\n\s+lpf: \d+/.test((await text(darkPath)) ?? '')), 'New keeps a page beside it, its recipe with the effect');
  check(!(await wave.isVisible()), 'New puts the sheet away');
  await page.goBack();
  await sheet();
  await trimStep();
  await start.fill('500');
  await start.press('Enter');
  await page.getByRole('button', { name: 'More for slice 1' }).click();
  await page.getByRole('button', { name: 'Low-pass' }).click();
  await page.getByRole('button', { name: 'Done' }).click();

  // the edit an open change of the page's recipe (decision 201, #466 item 2): listed with every page's, gone once kept
  const recipeOpen = () => page.evaluate(async (name) => (await import('/src/app/drafts.svelte.ts')).drafts.changesOf(`${name}#its recipe`).length, pagePath.replace(/\.md$/, ''));
  check(await until(async () => (await recipeOpen()) > 0), 'the edit is listed among the open changes, as the page’s recipe');

  // Overwrite in Recipe: amber, the recipe replaced, the file as it was
  await page.getByRole('button', { name: 'Overwrite', exact: true }).click();
  check(await until(async () => /recipe:[\s\S]*effect:/.test((await text(pagePath)) ?? '')), 'Overwrite in Recipe writes the take’s recipe');
  check(await until(async () => (await recipeOpen()) === 0), 'and its open change goes once it is kept');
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
  await trimStep();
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
  const rail = await page.getByTitle('Tap: a trim near either end, a chop between').boundingBox();
  const tapRail = async (f) => (await page.mouse.click(rail.x + rail.width * f, rail.y + rail.height * 0.8), await page.waitForTimeout(250));
  // the trim runs from a quarter: its first and last quarter trim (decision 110), so the chops fall between
  for (const f of [0.5, 0.65]) await tapRail(f);
  if (shots) await page.screenshot({ path: join(shots, 'debug-chop.png') });
  check((await page.locator('dialog .cards .card').count()) === 3, 'two taps on the time rail, three slices, a card each');
  // each card leans under its slice: its middle within a card's width of its slice's middle
  const under = await page.evaluate(() => {
    const w = document.querySelector('dialog .pics .wave').getBoundingClientRect();
    const marks = [...document.querySelectorAll('dialog [role=slider][aria-label^="Mark "]')].map(
      (m) => Number(m.getAttribute('aria-valuenow')) / Number(m.getAttribute('aria-valuemax')),
    );
    const edges = [Math.min(...marks), ...marks.slice(1), 1].sort((a, b) => a - b);
    return [...document.querySelectorAll('dialog .cards .card')].map((c, i) => {
      const r = c.getBoundingClientRect();
      const mid = w.left + w.width * ((edges[i] + (edges[i + 1] ?? 1)) / 2);
      return Math.abs(r.left + r.width / 2 - mid) <= r.width / 2 + 1;
    });
  });
  // short of room (a phone's), the cards keep their least width and the row scrolls instead
  if (await page.locator('dialog .cards.fitted').count()) check(under.length === 3 && under.every(Boolean), `each card under its slice: ${under.join(', ')}`);
  else check(!!phone, 'the cards scroll only where they do not fit');
  // a section turned dead on the strip and back
  const cells = page.locator('dialog .strip .cell');
  const middle = cells.nth(2);
  await middle.click();
  check((await page.locator('dialog .cards .card').count()) === 2, 'a section turned dead leaves two slices');
  await middle.click();
  check((await page.locator('dialog .cards .card').count()) === 3, 'and back on, three');
  // a third mark, taken off by its ×
  await tapRail(0.75);
  check((await page.locator('dialog .cards .card').count()) === 4, 'a third tap, four slices');
  // short of room (a phone's rail), a mark is a slim grip: a tap on it shows its ×
  if (phone) await page.getByRole('slider', { name: 'Mark 4 of 4' }).click();
  await page.getByRole('button', { name: 'Take mark 4 off' }).click();
  check((await page.locator('dialog .cards .card').count()) === 3, 'its × takes it off');
  // the level rail: a fade in near a slice's start, its edge at silence; a duck in its middle, the end edge shown beside it
  const level = await page.getByTitle(/^Tap: a fade in/).boundingBox();
  const tapLevel = (f) => page.mouse.click(level.x + level.width * f, level.y + level.height / 2);
  const silentEdge = page.locator('dialog .hull [aria-valuetext="silent"]');
  await tapLevel(0.51);
  check((await silentEdge.count()) === 1, 'a tap near a slice’s start fades it in: its start edge silent');
  await tapLevel(0.575);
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
  const name1 = page.getByLabel("Slice 1's title");
  // a tone under noise has no clear word: it is numbered, from the recording's title while the title is the one suggested
  check(await until(async () => (await page.locator('dialog .cards .card').first().getByText(/dB$/).count()) > 0, 3000), 'each slice measured');
  const named = await name1.inputValue();
  check(/^take 1( \S+)?$/.test(named), `a slice named from the recording and its sound: ${named}`);
  // one slice's gain its own: a step on its card alone
  await page.getByRole('button', { name: 'More for slice 2' }).click();
  await page.getByRole('button', { name: 'Gain', exact: true }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  const gain2 = page.getByRole('slider', { name: "Slice 2's gain" });
  await gain2.fill('-6');
  check((await page.getByRole('slider', { name: /'s gain$/ }).count()) === 1, 'a gain on slice 2 alone');
  check(/−6\.0 dB|-6\.0 dB/.test((await page.locator('dialog .cards .card').nth(1).locator('.step').filter({ hasText: 'Gain' }).textContent()) ?? ''), 'its step says −6 dB');
  // a card's suggested chop: its slice in two, both halves keeping its gain
  await page
    .getByRole('group', { name: 'Next for slice 2' })
    .getByRole('button', { name: /^Chop / })
    .click();
  check((await page.locator('dialog .cards .card').count()) === 4, 'the card’s chop makes four slices');
  check((await page.getByRole('slider', { name: /'s gain$/ }).count()) === 2, 'both halves keep its gain');
  await page.getByRole('button', { name: 'More for slice 1' }).click();
  await page.getByRole('button', { name: 'Name by sound' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.locator('dialog .card .kept').first().click();
  check((await page.locator('dialog .card .kept').first().textContent()).includes('Bounce'), 'every card kept as a bounce');
  await page.getByRole('button', { name: 'Keep all 4' }).click();
  const slice = (n) => `${folder ? `${folder}/` : ''}take-${n}`;
  check(await until(async () => !!(await text(`${slice(4)}.md`)), 20000), 'Keep all in Bounce chops it into four pages');
  const sizes = await Promise.all([1, 2, 3, 4].map((n) => text(`${slice(n)}.wav`).then(Number)));
  check(
    sizes.every((b) => b > 44),
    `each slice a file of its own: ${sizes.join(', ')} bytes`,
  );
  const sliceMd = (await text(`${slice(1)}.md`)) ?? '';
  check(!sliceMd.includes('recipe:') && sliceMd.includes('attachment: take-1.wav'), 'a slice has no recipe and its own attachment');
  check((await sizeOf()) === before, 'and the take is as it was');

  // a pack composed of it: its unsaved changes an open change of its bundle page (decision 201, #466 item 2)
  await page.goto(`http://localhost:${port}/#/compose`);
  await page.getByLabel('Name').fill('Pack A');
  await page.getByRole('button', { name: 'Save as a bundle' }).click();
  const bundle = await page.evaluate(async () => {
    const { composer } = await import('/src/app/composer.svelte.ts');
    for (let i = 0; i < 100 && !composer.current.bundle; i++) await new Promise((r) => setTimeout(r, 100));
    return composer.current.bundle ?? '';
  });
  check(!!bundle, `the pack saved as a bundle page (${bundle})`);
  await page.getByLabel('Name').fill('Pack B');
  const slotsOpen = () => page.evaluate(async (key) => (await import('/src/app/drafts.svelte.ts')).drafts.changesOf(key), `${bundle}#its slots`);
  check(await until(async () => (await slotsOpen()).some((c) => c.now === 'Pack B')), 'its name changed is an open change of its bundle page');
  await page.evaluate(async (key) => {
    const { drafts } = await import('/src/app/drafts.svelte.ts');
    drafts.revert(new Set(drafts.changesOf(key).map((c) => c.id)));
  }, `${bundle}#its slots`);
  check(await until(async () => (await page.getByLabel('Name').inputValue()) === 'Pack A'), 'reverted from the open changes, the composer is as saved');
  check(await until(async () => (await slotsOpen()).length === 0), 'and nothing is left open');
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
