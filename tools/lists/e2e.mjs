// Long lists and what is for reference (decision 043), run by hand, not by verify: it needs Chromium and takes about
// 40 s. A library of 2000 recordings in one folder (a device's factory samples, imported) and 30 in another is opened:
// the recordings' view opens with its two folders folded with no long task over 100 ms, the large one opened draws at most 120 rows of its 2000, and
// it is scrolled to its end with no long task over 50 ms. Then cells is added: the scores' view lists none of its seed
// and offers its 302 scores for reference, which one click shows, grouped by folder. SHOTS=<dir> keeps pictures.
//   node tools/lists/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const FACTORY = Number(process.env.FACTORY ?? 2000);
const TAKES = 30;
/** The most rows a table of thousands may draw at once. */
const DRAWN_AT_MOST = 120;
/** Opening a view draws the shell's view afresh: 0 to 65 ms with 30 recordings (2026-12-06), so its bound is wider than a scroll's. */
const OPEN_AT_MOST = 100;

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => ({ at: e.startTime, ms: e.duration })))).observe({ type: 'longtask', buffered: true });
  });
  const now = () => page.evaluate(() => performance.now());
  const longSince = async (t, what, most = 50) => {
    const long = await page.evaluate((t) => window.__long.filter((e) => e.at >= t).map((e) => e.ms), t);
    const longest = Math.max(0, ...long);
    console.log(`${what}: ${long.length} long tasks, the longest ${longest.toFixed(0)} ms`);
    if (longest > most) fail.push(`a long task of ${longest.toFixed(0)} ms ${what}, over ${most}`);
  };
  const rows = () => page.locator('main tbody tr.item:not(.group)').count();

  step(`a library of ${FACTORY + TAKES} recordings`);
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.getByRole('toolbar', { name: 'Actions' }).first().waitFor({ timeout: 30000 });
  await page.evaluate(
    async ({ FACTORY, TAKES }) => {
      const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library', { create: true });
      const recs = await lib.getDirectoryHandle('recordings', { create: true });
      const put = async (dir, name, text) => {
        const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
        await w.write(text);
        await w.close();
      };
      const page = (title, frames) => `---\nkind: recording\ntitle: ${title}\nrate: 48000\nframes: ${frames}\n---\n`;
      const factory = await recs.getDirectoryHandle('ep133-factory', { create: true });
      const takes = await recs.getDirectoryHandle('takes', { create: true });
      const jobs = [];
      for (let i = 0; i < FACTORY; i++) jobs.push(put(factory, `${String(i).padStart(4, '0')}.md`, page(`factory ${String(i).padStart(4, '0')}`, 4800 + i)));
      for (let i = 0; i < TAKES; i++) jobs.push(put(takes, `take-${i}.md`, page(`take ${i}`, 96000)));
      await Promise.all(jobs);
    },
    { FACTORY, TAKES },
  );
  await page.reload();
  await page.getByRole('toolbar', { name: 'Actions' }).first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(1000);

  step('the recordings’ view, its folders folded');
  let t = await now();
  await page.evaluate(() => (location.hash = '#/recordings'));
  const factoryHead = page.locator('main tr.group', { hasText: 'ep133-factory' });
  await factoryHead.waitFor({ timeout: 15000 });
  await longSince(t, 'opening the view', OPEN_AT_MOST);
  if ((await page.locator('main tr.group').count()) !== 2) fail.push(`${await page.locator('main tr.group').count()} groups, not 2`);
  if (await rows()) fail.push(`${await rows()} rows drawn with every group folded`);

  step('the factory folder opened, and scrolled to its end');
  t = await now();
  await factoryHead.getByRole('button').click();
  await page.locator('main tbody tr.item', { hasText: 'factory 0000' }).waitFor();
  const drawn = await rows();
  console.log(`drawn: ${drawn} rows of ${FACTORY}`);
  if (drawn > DRAWN_AT_MOST) fail.push(`${drawn} rows drawn, more than ${DRAWN_AT_MOST}`);
  await page.mouse.move(700, 600);
  for (let i = 0; i < 60; i++) await page.mouse.wheel(0, 1500);
  await page.locator('main tbody tr.item', { hasText: `factory ${String(FACTORY - 1).padStart(4, '0')}` }).waitFor({ timeout: 10000 });
  await longSince(t, 'opening and scrolling 2000 rows');
  if ((await rows()) > DRAWN_AT_MOST) fail.push(`${await rows()} rows drawn at the end, more than ${DRAWN_AT_MOST}`);
  await shot(page, 'lists-recordings');

  step('cells added: its seed for reference');
  await page.evaluate(() => (location.hash = '#/repositories'));
  const actions = page.getByRole('toolbar', { name: 'Actions' });
  await actions.getByRole('button', { name: 'Add cells…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
  await page.getByText(/365 pages read by cells at/).waitFor({ timeout: 30000 });
  await page.evaluate(() => (location.hash = '#/scores'));
  const more = page.getByRole('button', { name: /^And \d+ for reference$/ });
  await more.waitFor({ timeout: 10000 });
  console.log(`scores: ${(await more.textContent()).trim()}`);
  if (!/And 302 for reference/.test(await more.textContent())) fail.push(`the scores offer ${await more.textContent()}`);
  if (!(await page.getByText(/Nothing of yours yet/).count())) fail.push('the scores’ view lists something of cells’ seed');
  t = await now();
  await more.click();
  await page.getByRole('row', { name: 'repositories/cells/examples 100' }).waitFor({ timeout: 10000 });
  await longSince(t, 'showing 302 for reference');
  await shot(page, 'lists-reference');
} catch (e) {
  fail.push(String(e));
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
