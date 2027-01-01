// The cells repository end to end (decisions 040 and 041, cell-universe#37 rungs 3 and 4), run by hand, not by verify:
// it needs Chromium and takes about 30 s. cells is added at the pinned tag from the repositories' view: its pages
// are read by cells in its worker with no long task over 50 ms on the page, and nothing is written home but the
// repository's page. A seed fragment is opened read-only, heard, and made the person's: copied home under cells/bass/
// with a fresh id and its source; its text is edited, cells naming the line of a mistake and then nothing, saved, and
// the save undone; no long task over 50 ms while it is written. SHOTS=<dir> keeps pictures.
//   node tools/repositories/cells-e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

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
  const opfs = (path) =>
    page.evaluate(async (path) => {
      let dir = await navigator.storage.getDirectory();
      const parts = path.split('/');
      try {
        for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
        return await (await (await dir.getFileHandle(parts.at(-1))).getFile()).text();
      } catch {
        return null;
      }
    }, path);
  const listing = (path) =>
    page.evaluate(async (path) => {
      let dir = await navigator.storage.getDirectory();
      for (const p of path.split('/')) dir = await dir.getDirectoryHandle(p);
      const out = [];
      for await (const [name] of dir.entries()) out.push(name);
      return out.sort();
    }, path);
  const longSince = async (t, what) => {
    const long = await page.evaluate((t) => window.__long.filter((e) => e.at >= t).map((e) => e.ms), t);
    const longest = Math.max(0, ...long);
    console.log(`${what}: ${long.length} long tasks, the longest ${longest.toFixed(0)} ms`);
    if (longest > 50) fail.push(`a long task of ${longest.toFixed(0)} ms ${what}`);
  };

  step('cells added at the pinned tag');
  await page.goto(`http://localhost:${port}/#/repositories`);
  const actions = page.getByRole('toolbar', { name: 'Actions' });
  await actions.getByRole('button', { name: 'Add cells…' }).waitFor({ timeout: 30000 });
  // the cells worker's code warmed first, as a person's first visit to Cells would: the listing is what is measured
  await page.waitForTimeout(500);
  const t0 = await page.evaluate(() => performance.now());
  await actions.getByRole('button', { name: 'Add cells…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
  await page.getByText(/\d+ pages read by cells at/).waitFor({ timeout: 30000 });
  await longSince(t0, 'while listing');
  await shot(page, 'cells-repository');
  const home = await listing('library/repositories');
  if (home.join() !== 'cells.md') fail.push(`home holds ${home.join(', ')} under repositories/, not only cells.md`);
  const text = await opfs('library/repositories/cells.md');
  if (!/adapter: cells/.test(text ?? '') || !/address: "?github:yggi\/cells#v\d+\.\d+\.\d+/.test(text ?? '')) fail.push(`its page: ${text}`);

  step('a seed fragment, read-only, heard');
  await page.evaluate(() => (location.hash = '#/scores/repositories/cells/fragments/bass/01-root-bass'));
  await page.getByRole('heading', { name: 'root_bass' }).waitFor({ timeout: 10000 });
  // (its text, folded, is in the page a moment after its name)
  const shown = page.locator('pre[aria-label="Its cells text"]').first().waitFor({ state: 'attached', timeout: 10000 });
  await shown.catch(() => fail.push('no cells text shown on the seed page'));
  if (await page.getByRole('button', { name: 'Save' }).count()) fail.push('a seed page offers Save');
  if (await actions.getByRole('button', { name: /Rename|Delete/ }).count()) fail.push('a seed page offers Rename or Delete');
  await page.getByRole('button', { name: 'Hear', exact: true }).click();
  // (heard on the one playback: its Stop in the bar, the page's Hear gone while it plays)
  const stop = page.locator('header.bar [aria-label="Playing"]').getByRole('button', { name: 'Stop' });
  await stop.waitFor({ timeout: 20000 });
  if (await page.getByRole('button', { name: 'Hear', exact: true }).count()) fail.push('Hear still offered while it plays');
  await stop.click();
  await shot(page, 'cells-seed');

  step('made mine');
  await actions.getByRole('button', { name: /Make it mine/ }).click();
  const editor = page.locator('textarea[aria-label="Its cells text"]');
  // (its text folded under its signature, decision 122)
  await page.getByLabel('Its cells text, folded').click();
  await editor.waitFor({ timeout: 15000 });
  const mine = await opfs('library/cells/bass/01-root-bass.md');
  if (!/^id: root_bass_mine$/m.test(mine ?? '')) fail.push(`its id: ${mine?.split('\n').slice(0, 6).join(' | ')}`);
  if (!mine?.includes('source: "[[repositories/cells/fragments/bass/01-root-bass]]"')) fail.push('its source is not the seed page');
  const said = page.getByLabel('What cells says');
  await said.getByText('cells finds nothing wrong.').waitFor({ timeout: 15000 });

  step('edited, cells reading each change');
  const before = await editor.inputValue();
  const t1 = await page.evaluate(() => performance.now());
  await editor.fill(before.replace('step=2n 0 0', 'step=2n 0 0 ((('));
  await said.locator('li.error').first().waitFor({ state: 'attached', timeout: 10000 });
  console.log(`it said: ${(await said.locator('li').first().textContent())?.trim()}`);
  await editor.fill(before.replace('step=2n 0 0', 'step=2n 0 4'));
  await said.getByText('cells finds nothing wrong.').waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Hear as edited' }).waitFor();
  await editor.press('Control+s');
  await page.getByText('root_bass_mine saved.').first().waitFor({ state: 'attached', timeout: 10000 });
  await longSince(t1, 'while editing');
  await shot(page, 'cells-edit');
  if (!(await opfs('library/cells/bass/01-root-bass.md'))?.includes('step=2n 0 4')) fail.push('the edit was not saved');

  step('the save undone');
  await page.locator('li.toast', { hasText: 'root_bass_mine saved.' }).getByRole('button', { name: 'Undo' }).click();
  await page.waitForFunction(
    async () => {
      const dir = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('cells')).getDirectoryHandle('bass');
      return (await (await (await dir.getFileHandle('01-root-bass.md')).getFile()).text()).includes('step=2n 0 0\n');
    },
    null,
    { timeout: 10000 },
  );
  // the library read again, the editor shows the page as it is kept
  const t2 = Date.now();
  while ((await editor.inputValue()) !== before && Date.now() - t2 < 5000) await page.waitForTimeout(100);
  if ((await editor.inputValue()) !== before) fail.push('the editor kept the undone text');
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
