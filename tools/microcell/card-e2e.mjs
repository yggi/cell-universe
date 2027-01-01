// The files on fifth's card end to end (decision 218), run by hand and nightly, not by verify: it needs Chromium and takes
// about 20 s. A fake fifth whose firmware gives its files (its model, held to microcell's own receiver by the transcript
// its tests share, losing every fifth part as a wire might) is added: its card listed, backed up in one press; a file
// erased, asked first, and shown as in the backup only; put back; erased again and undone; a second backup says nothing
// changed; the backup put back onto an empty card whole. SHOTS=<dir> keeps pictures.
//   node tools/microcell/card-e2e.mjs      (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fakeDevices } from '../fakes/devices.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (s) => console.log(`· ${s}`);
const port = 5200 + Math.floor(Math.random() * 700);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));

const kept = JSON.parse(JSON.parse(readFileSync(new URL('../../src/core/devices/microcell/manifests.json', import.meta.url), 'utf8')).manifests.fifth.text);
const manifest = JSON.stringify({ ...kept, files: kept.files ?? { folders: ['/sets', '/patterns', '/patches', '/touch', '/layouts'], largest: 262144 } });
const file = (kind, name, more = {}) => JSON.stringify({ format: `microcell-${kind}`, version: 1, name, ...more });
const CARD = {
  '/sets/2026-12-30 2114.json': file('set', '2026-12-30 2114', { tracks: [], about: 'x'.repeat(1500) }),
  '/sets/Basement.json': file('set', 'Basement', { tracks: [] }),
  '/sets/.playing.json': file('set', 'playing'),
  '/patterns/four on the floor.json': file('pattern', 'four on the floor', { steps: [] }),
  '/patches/cells/soft keys.json': file('patch', 'soft keys', { for: 'cells', set: { program: 5 } }),
};
const card = (page) => page.goto(`http://localhost:${port}/#/devices/devices/fifth/~manage/microcell-card`);
const sent = (page, cmd) => page.evaluate((c) => window.__sent.filter((m) => m[0] === 0xf0 && m[1] === 0x7d && m[4] === c).length, cmd);

try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [{ driver: 'microcell-fifth', options: { manifest, card: CARD, dropPiece: 5 } }]);
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.getByText(/fifth/).filter({ visible: true }).first().waitFor({ timeout: 30000 });
  await page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click();
  await page.waitForTimeout(2500);
  const panel = page.getByRole('region', { name: 'Card' });
  const dialog = page.getByRole('dialog');
  const row = (name) => panel.locator('li', { hasText: name });

  step('its card listed, folder by folder, its own files left out');
  await card(page);
  await row('four on the floor').waitFor({ timeout: 15000 });
  expect((await panel.locator('li').count()) === 4, `four files: ${await panel.locator('li').allTextContents()}`);
  await panel.getByText('4 files, 3.0 GB free').waitFor({ timeout: 5000 });
  expect((await sent(page, 0x5a)) + (await sent(page, 0x5f)) === 0, 'nothing written by looking');

  step('backed up in one press');
  await panel.getByRole('button', { name: 'Back up' }).click();
  await page.getByText('4 files of fifth’s card backed up').first().waitFor({ timeout: 15000 });
  await shot(page, '1-backed-up');

  step('one erased: asked first, then in the backup only; put back');
  await row('Basement').getByRole('button', { name: 'Erase' }).click();
  await dialog.getByText(/read back and kept in the library first/).waitFor({ timeout: 5000 });
  await dialog.getByRole('button', { name: 'Erase' }).click();
  await row('Basement').getByText('in the backup only').waitFor({ timeout: 10000 });
  await shot(page, '2-erased');
  await row('Basement').getByRole('button', { name: 'Put Basement back' }).click();
  await dialog.getByRole('button', { name: 'Put back' }).click();
  await row('Basement').getByRole('button', { name: 'Erase' }).waitFor({ timeout: 10000 });

  step('erased again and undone');
  await page.waitForTimeout(500);
  await row('soft keys').getByRole('button', { name: 'Erase' }).click();
  await dialog.getByRole('button', { name: 'Erase' }).click();
  await row('soft keys').getByText('in the backup only').waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await row('soft keys').getByRole('button', { name: 'Erase' }).waitFor({ timeout: 10000 });

  step('a second backup: nothing changed, and all of it there already');
  await panel.getByRole('button', { name: 'Back up' }).click();
  await page.getByText('unchanged since the last backup').first().waitFor({ timeout: 15000 });
  await panel.getByRole('button', { name: 'Put it back' }).click();
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await page.getByText('fifth’s card already holds them as they were').first().waitFor({ timeout: 15000 });

  step('every file erased, then the backup put back whole');
  const before = await sent(page, 0x5d);
  for (const name of ['2026-12-30 2114', 'Basement', 'four on the floor', 'soft keys']) {
    await row(name).getByRole('button', { name: 'Erase' }).click();
    await dialog.getByRole('button', { name: 'Erase' }).click();
    await row(name).getByText('in the backup only').waitFor({ timeout: 10000 });
    await page.waitForTimeout(300);
  }
  await panel.getByRole('button', { name: 'Put it back' }).click();
  await dialog.getByRole('button', { name: 'Put back' }).click();
  await page.getByText('4 files put back on fifth’s card').first().waitFor({ timeout: 15000 });
  expect((await sent(page, 0x5d)) - before === 4, 'four files written');
  await panel.getByText('4 files, 3.0 GB free').waitFor({ timeout: 5000 });

  step('on a phone');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(500);
  await shot(page, '3-phone');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide <= 390, `no wider than the phone: ${wide}`);
} catch (e) {
  fail.push(String(e));
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
console.log(fail.length ? `FAILED\n${fail.join('\n')}` : 'ok');
process.exit(fail.length ? 1 : 0);
