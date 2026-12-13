// Folders as pages, and the atlas's rubber band, end to end (decisions 108 and 103), run by hand, not by verify: it needs
// Chromium and takes about 30 s. The seed is added; a folder's row in the tree opens its page, its recordings on an atlas
// and a tap away in a table; a folder of folders shows each as a link and what is below it; a folder of scores is a
// table; the crumbs lead up through the folders. On the atlas, zooming out past the whole and dragging past its edge
// give a little and spring back. SHOTS=<dir> keeps pictures.
//   node tools/folders/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (ok ? console.log(`✓ ${what}`) : fail.push(what));
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/folders-${name}.png` }));
const until = async (f, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) if (await f()) return true;
  return false;
};
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));

  step('the seed added from the palette');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  // (the seed lands on this computer's Manage, which brings it, #272)
  await page.waitForURL(/#\/devices\/computer\/~manage/, { timeout: 30000 });

  step('a folder’s row in the tree opens its page');
  await page.evaluate(() => (location.hash = '#/recordings'));
  await page
    .locator('.tree .path', { hasText: /^recordings\/seed\/drums$/ })
    .first()
    .click();
  await until(async () => (await page.evaluate(() => location.hash)) === '#/folders/recordings/seed/drums', 5000);
  check((await page.evaluate(() => location.hash)) === '#/folders/recordings/seed/drums', `the address is the folder’s (${await page.evaluate(() => location.hash)})`);
  const atlas = page.locator('main .atlas');
  check(await until(() => atlas.isVisible(), 8000), 'a folder of recordings opens on its atlas');
  check(await until(async () => !(await page.getByText(/^measuring/).count()), 30000), 'its recordings measured');
  await until(async () => !(await atlas.evaluate((el) => el.hasAttribute('data-moving'))), 5000);
  check((await atlas.locator('[data-key]').count()) === 9, `its nine drums drawn (${await atlas.locator('[data-key]').count()})`);
  check((await page.locator('.tree [aria-selected="true"] .path').allTextContents()).join() === 'recordings/seed/drums', 'its row chosen in the tree');
  await shot(page, '1-drums');

  step('the rubber band at the whole atlas');
  const box = await atlas.boundingBox();
  const mark = atlas.locator('[data-key]').first();
  const centre = async () => {
    const b = await mark.locator('rect:not(.halo)').boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const before = await centre();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 120);
  await page.waitForTimeout(60);
  const pulled = await centre();
  const moved = Math.hypot(pulled[0] - before[0], pulled[1] - before[1]);
  check(moved > 4, `zooming out past the whole gives a little (${moved.toFixed(0)} px)`);
  check(Number(await atlas.getAttribute('data-zoom')) === 1, 'and the zoom stays the whole');
  await page.waitForTimeout(900);
  const back = await centre();
  check(Math.hypot(back[0] - before[0], back[1] - before[1]) < 1, 'and springs back once let go');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 300, box.y + box.height / 2, { steps: 8 });
  const dragged = await centre();
  const gave = dragged[0] - before[0];
  check(gave > 4 && gave < 150, `dragging past the edge gives less than it is dragged (${gave.toFixed(0)} of 300 px)`);
  await page.mouse.up();
  await page.waitForTimeout(700);
  const after = await centre();
  check(Math.hypot(after[0] - before[0], after[1] - before[1]) < 1, 'and springs back on release');

  step('a tap away, its table');
  await page
    .getByRole('radio', { name: 'Table' })
    .or(page.getByRole('button', { name: 'Table', exact: true }))
    .first()
    .click();
  check(
    await until(async () => (await page.locator('main table tbody tr.item').count()) === 9, 5000),
    `its nine drums in a table (${await page.locator('main table tbody tr.item').count()})`,
  );
  await page
    .getByRole('radio', { name: 'Atlas' })
    .or(page.getByRole('button', { name: 'Atlas', exact: true }))
    .first()
    .click();

  step('the crumbs lead up to a folder of folders');
  await page.locator('nav.crumbs a', { hasText: /^seed$/ }).click();
  await until(async () => (await page.evaluate(() => location.hash)) === '#/folders/recordings/seed', 5000);
  await until(async () => (await page.locator('main nav.folders a').count()) > 0, 5000);
  const folders = await page.locator('main nav.folders a').allTextContents();
  check(folders.length === 5, `its five folders, each a link (${folders.map((f) => f.trim().split(/\s/)[0]).join(' ')})`);
  check(await until(async () => (await atlas.locator('[data-key]').count()) + (await atlas.locator('.cluster').count()) > 0, 8000), 'and what is below it on an atlas');
  await shot(page, '2-seed');
  await page.locator('main nav.folders a', { hasText: 'pads/' }).click();
  check(await until(async () => (await page.evaluate(() => location.hash)) === '#/folders/recordings/seed/pads', 5000), 'a folder’s link opens it');

  step('a folder of scores');
  await page.evaluate(() => (location.hash = '#/folders/scores/seed'));
  check(await until(async () => (await page.locator('main table tbody tr.item').count()) > 5, 5000), 'is a table');
  check(!(await page.locator('main .atlas').count()), 'with no atlas');
  await shot(page, '3-scores');

  step('the library’s top, and a folder that isn’t');
  await page.evaluate(() => (location.hash = '#/folders'));
  check(await until(async () => (await page.locator('main nav.folders a', { hasText: 'recordings/' }).count()) === 1, 5000), 'the top lists the library’s folders');
  await page.evaluate(() => (location.hash = '#/folders/nowhere'));
  check(await until(async () => (await page.getByText('No page is kept in nowhere/').count()) === 1, 5000), 'a path with nothing in it says so');
} catch (e) {
  fail.push(String(e).split('\n')[0]);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
