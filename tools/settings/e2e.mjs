// The settings (decision 050) in headless Chromium, run by hand, not by verify (about 20 s): a fresh library has no
// settings.md; a look chosen writes it with only that, and Undo takes the page away again; A4 set by its slider is written once on
// release; the page edited by hand with a value no setting takes and a key the app doesn't know is read with the value
// set aside and said, the key kept through the next change; a picture turned off on Record is kept in this browser and
// leaves the page alone; the editor's picture chosen is what a recording's page opens with. SHOTS=<dir> keeps pictures.
//   node tools/settings/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));

// a second of A3, to import
const RATE = 48000;
const pcm = new Int16Array(RATE);
for (let i = 0; i < pcm.length; i++) pcm[i] = Math.round(0.4 * 32767 * Math.sin((2 * Math.PI * 220 * i) / RATE));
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
const wav = join(mkdtempSync(join(tmpdir(), 'settings-')), 'a3.wav');
writeFileSync(wav, Buffer.concat([head, Buffer.from(pcm.buffer)]));

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  const file = () =>
    page.evaluate(async () => {
      try {
        const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
        return await (await (await lib.getFileHandle('settings.md')).getFile()).text();
      } catch {
        return null;
      }
    });
  const until = async (ok, ms = 5000) => {
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(50)) if (ok(await file())) return true;
    return false;
  };
  const row = (key) => page.locator(`[data-setting="${key}"]`);

  await page.goto(`http://localhost:${port}/#/settings`);
  await page.getByText('Everything is at its default').waitFor({ timeout: 30000 });
  check((await file()) === null, 'a fresh library has no settings.md');

  await row('look').locator('select').selectOption('phosphor');
  check(await until((t) => !!t && /settings:\n {2}look: phosphor\n---/.test(t)), 'a look chosen writes settings.md with that alone');
  await page.getByRole('button', { name: 'Undo' }).click();
  check(await until((t) => t === null), 'Undo takes the page it made away again (decision 062)');
  await page
    .getByText(/^Undone: /)
    .first()
    .waitFor({ timeout: 5000 });

  const slider = row('a4').locator('input[type=range]');
  await slider.evaluate((el) => {
    for (const v of [441, 442]) {
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  check(await until((t) => !!t && t.includes('  a4: 442\n')), 'A4 dragged to 442 is written on release');
  let shownAs = false;
  for (const end = Date.now() + 3000; !shownAs && Date.now() < end; await page.waitForTimeout(50)) shownAs = (await row('a4').innerText()).includes('442 Hz');
  check(shownAs, 'and shown as 442 Hz');

  // by hand, as in SilverBullet: a value no setting takes, and a key of someone else's
  await page.evaluate(async () => {
    const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const w = await (await lib.getFileHandle('settings.md')).createWritable();
    await w.write('---\ntitle: Settings\ntags: []\nsettings:\n  a4: 500\n  mine: kept\n---\nBy hand.\n');
    await w.close();
  });
  await page.reload();
  await row('a4').waitFor();
  const seen = (l) =>
    l.waitFor({ timeout: 10000 }).then(
      () => true,
      () => false,
    );
  check(await seen(page.locator('.warn', { hasText: 'a4 is 500' })), 'A4 500 set by hand is set aside and said');
  check((await row('a4').innerText()).includes('440 Hz'), 'and A4 reads its default, 440 Hz');
  check(await seen(page.getByText('mine, which this app doesn’t read')), 'a key the app does not know is said');
  await row('pitch-colour').locator('input').uncheck();
  check(await until((t) => !!t && t.includes('  mine: kept\n') && t.includes('  pitch-colour: false\n') && t.includes('By hand.')), 'a change keeps that key and the prose');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'settings.png'), fullPage: true });

  const before = await file();
  await row('record-waterfall').locator('input').uncheck();
  const kept = await page.evaluate(() => localStorage.getItem('cell-universe.settings'));
  check(kept === '{"record-waterfall":false}', `a picture turned off for Record is kept in this browser: ${kept}`);
  check((await file()) === before, 'and settings.md is left alone');

  await row('editor-picture').locator('select').selectOption('scalogram');
  check(await until((t) => !!t && t.includes('  editor-picture: scalogram\n')), 'the editor’s picture chosen is written');
  await page.goto(`http://localhost:${port}/#/import`);
  await page.locator('input[type=file][accept^=".wav"]').setInputFiles(wav);
  await page.goto(`http://localhost:${port}/#/recordings`);
  await page.getByRole('button', { name: 'Table', exact: true }).click({ timeout: 15000 }); // the table lens, not the atlas (decision 103)
  await page.getByRole('link', { name: 'a3' }).first().click({ timeout: 15000 });
  check(await seen(page.getByLabel("a3's scalogram").first()), 'a recording’s page opens with the scalogram');
  await page.getByRole('button', { name: /^Open .* large$/ }).click();
  check(/Scalogram/.test((await page.getByRole('button', { name: 'Under the waveform' }).textContent()) ?? ''), 'and its editor with it under the waveform');
  await page.locator('a[href="#/settings/editor"]').click();
  check(await seen(page.locator('#settings-editor.here')), 'its settings link opens the editor’s group');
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
console.log('ok');
