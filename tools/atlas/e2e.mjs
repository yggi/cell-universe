// The recordings' atlas end to end (decision 103), run by hand, not by verify: it needs Chromium and takes about 30 s.
// The seed is added from the palette and the recordings' view opens on its atlas; every recording is measured and drawn
// with no long task over 50 ms, the drums at the top left and the pads lower right, few enough that each shows its
// waveform at the whole atlas; zoomed in about the pad, a region ticked into the selection, a sound chosen by a tap and the arrows, the table one tap away and the choice kept across a reload;
// a crate of the person's drawn in miniature as its icon in the tree, and its features kept so a reload measures nothing.
// SHOTS=<dir> keeps pictures; PHONE=1 runs it on a phone's screen (`tools/phone.mjs`).
//   node tools/atlas/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pageOptions, phone } from '../phone.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (ok ? console.log(`✓ ${what}`) : fail.push(what));
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/atlas-${name}.png` }));
const until = async (f, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 150))) if (await f()) return true;
  return false;
};
try {
  const page = await browser.newPage(pageOptions({ viewport: { width: 1440, height: 1000 } }));
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => ({ at: e.startTime, ms: e.duration })))).observe({ type: 'longtask', buffered: true });
  });

  step('the seed added from the palette');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  // (the seed lands on this computer's Manage, which brings it, #272)
  await page.waitForURL(/#\/devices\/computer\/~manage/, { timeout: 30000 });

  step('the recordings’ view, on its atlas');
  const since = await page.evaluate(() => performance.now());
  await page.evaluate(() => (location.hash = '#/recordings'));
  const atlas = page.locator('main .atlas');
  await atlas.waitFor({ timeout: 15000 });
  const recordings = Number(await page.locator('main .view-head .num, main header .num').first().textContent());
  const drawn = async () => (await atlas.locator('[data-key]').count()) + Number((await atlas.locator('.cluster .count').allTextContents()).reduce((s, t) => s + Number(t), 0));
  check(await until(async () => !(await page.getByText(/^measuring/).count())), 'every recording measured');
  // and the atlas still, its last layout eased into
  await until(async () => !(await atlas.evaluate((el) => el.hasAttribute('data-moving'))), 5000);
  check((await drawn()) === recordings, `all ${recordings} recordings drawn (${await drawn()})`);
  const long = await page.evaluate((t) => window.__long.filter((e) => e.at > t && e.ms > 50).map((e) => Math.round(e.ms)), since);
  check(!long.length, `no long task while measuring (${long.join(', ') || 'none'})`);
  await shot(page, '1-whole');

  step('where the drums and the pads stand');
  const placeOf = async (title) => {
    const box = await atlas.boundingBox();
    const at = await atlas.evaluate((el, title) => {
      for (const g of el.querySelectorAll('[data-key]')) if (g.getAttribute('data-key').endsWith(title)) return g.firstElementChild.getBoundingClientRect().toJSON();
      return null;
    }, title);
    return at && { x: (at.x + at.width / 2 - box.x) / box.width, y: (at.y + at.height / 2 - box.y) / box.height };
  };
  const hat = await placeOf('/drums/closed-hat');
  const pad = await placeOf('/pads/warm-pad-a3');
  check(!!hat && !!pad, 'the closed hat and the warm pad each drawn alone at the whole atlas');
  if (hat && pad) check(hat.x < pad.x && hat.y < pad.y, `the hat above and left of the pad (${JSON.stringify(hat)} ${JSON.stringify(pad)})`);
  // few, the marks grow until each shows its waveform at the whole atlas (decision 103)
  const waves = await atlas.locator('path.wave').count();
  check(waves === recordings, `a waveform inside each cartouche at the whole atlas (${waves})`);
  await shot(page, '3-waves');
  const box = await atlas.boundingBox();
  // zoomed about the warm pad, the pointer kept on it, the pad still drawn
  await page.mouse.move(box.x + (pad?.x ?? 0.5) * box.width, box.y + (pad?.y ?? 0.5) * box.height);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -200);
  await page.waitForTimeout(200);
  await until(async () => !(await atlas.evaluate((el) => el.hasAttribute('data-moving'))), 5000);
  check((await atlas.locator('[data-key$="/pads/warm-pad-a3"]').count()) === 1, 'zoomed in about it, the warm pad still drawn');
  await shot(page, '2-zoomed');
  await page.getByRole('button', { name: 'All of it' }).click();

  step('a region ticked');
  await page.keyboard.down('Shift');
  await page.mouse.move(box.x + 60, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 40, box.y + box.height - 20, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const ticked = page.getByRole('region', { name: 'Ticked' });
  check(await until(() => ticked.isVisible(), 3000), 'the ticked pages’ bar');
  check(/\b\d+\s+ticked/.test((await ticked.textContent()) ?? ''), `ticked: ${(await ticked.textContent())?.trim().slice(0, 40)}`);
  await shot(page, '4-ticked');
  await ticked.getByRole('button', { name: 'Clear' }).click();

  step('a tap hears and chooses one');
  await until(async () => !(await atlas.evaluate((el) => el.hasAttribute('data-moving'))), 5000);
  const one = atlas.locator('[data-key]').first();
  await one.click({ force: true });
  check(await until(() => page.locator('main .lens .foot .chosen').isVisible(), 3000), 'the chosen recording’s line under the atlas');
  // focused, an arrow chooses the nearest sound that way
  const was = await page.locator('main .lens .foot .chosen').textContent();
  await atlas.focus();
  for (const k of ['ArrowRight', 'ArrowDown']) await page.keyboard.press(k);
  check(await until(async () => (await page.locator('main .lens .foot .chosen').textContent()) !== was, 3000), 'the arrows step the choice to another sound');

  step('the table one tap away, kept across a reload');
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  await page.locator('main table').waitFor({ timeout: 5000 });
  await page.reload();
  await page.locator('main table').waitFor({ timeout: 15000 });
  check(!(await page.locator('main .atlas').count()), 'the table chosen stays chosen');
  await page.getByRole('button', { name: 'Atlas', exact: true }).click();
  await atlas.waitFor();
  check(await until(async () => (await drawn()) === recordings, 3000), 'and after a reload the atlas draws from what was kept, measuring nothing');

  step('a crate of mine in miniature');
  // (the seed has no crate, #272: one made from the kick's page, holding it)
  await page.evaluate(() => (location.hash = '#/recordings/recordings/seed/drums/kick'));
  const title = page
    .getByRole('textbox', { name: 'A new crate’s title' })
    .or(page.getByRole('textbox', { name: "A new crate's title" }))
    .first();
  await title.waitFor({ timeout: 15000 });
  await title.fill('Drums');
  await title.press('Enter');
  await page.waitForTimeout(800);
  // the tree's Crates opened, and what it holds, so the seed's crate's row is drawn; on a phone the tree is a drawer
  if (phone) await page.getByRole('button', { name: 'The library' }).click();
  const cratesRow = page.locator('.tree [role=treeitem][aria-level="1"]', { hasText: 'Crates' }).first();
  if ((await cratesRow.getAttribute('aria-expanded')) === 'false') {
    await cratesRow.focus();
    await page.keyboard.press('ArrowRight');
  }
  const mini = page.locator('.tree .mini').first();
  check(await until(() => mini.isVisible(), 8000), 'a crate’s icon is its atlas in miniature');
  await shot(page, '5-tree');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
