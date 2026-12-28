// The person's cells pages end to end (decision 039), run by hand, not by verify: it needs Chromium and takes about
// 30 s. A fragment of their own (cells' root bass under another id), a piece (cells' tone example) and a bare .cells
// text are imported; the Cells view lists the fragment beside the seed as theirs, files it under bass, opens it with
// its place and its neighbours (bass lines, cells' root bass the nearest), and hears it; the piece is rendered by cells into a recording page, and a
// piece naming that recording, `s=sound(a-tone-one-note-one-voice)`, rendered with it heard (decision 071); and no long task over 50 ms while
// cells reads, finds or renders, since all of it runs in the worker. SHOTS=<dir> keeps pictures.
//   node tools/cells/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = dirname(require.resolve('@yggi/cells/package.json'));

const dir = mkdtempSync(join(tmpdir(), 'cells-e2e-'));
const files = {
  'my-bass.md': readFileSync(join(root, 'fragments/bass/01-root-bass.md'), 'utf8').replace('id: root_bass', 'id: my_bass').replace('source: seed', 'source: me'),
  'tone.md': readFileSync(join(root, 'examples/tone.md'), 'utf8'),
  'hum.cells': '&a loop=A3\n',
  // a recording of the library as a voice (decision 071): the tone rendered below, by its page's name
  'tone-again.cells': '&bar meter("4/4") step=120bpm\n&v s=sound(a-tone-one-note-one-voice) root=C3 oneshot=1\n&n step=4n 0 ~ 7 0\n&out map=sample [&n * &v]\n',
  'notes.md': '# Just prose\n',
};
const paths = Object.entries(files).map(([n, t]) => {
  const p = join(dir, n);
  writeFileSync(p, t);
  return p;
});

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(() => {
    window.__long = [];
    new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => ({ at: e.startTime, ms: e.duration })))).observe({ type: 'longtask', buffered: true });
  });
  const longSince = async (t, what) => {
    const long = await page.evaluate((t) => window.__long.filter((e) => e.at >= t).map((e) => e.ms), t);
    const longest = Math.max(0, ...long);
    console.log(`${what}: ${long.length} long tasks, the longest ${longest.toFixed(0)} ms`);
    if (longest > 50) fail.push(`a long task of ${longest.toFixed(0)} ms while ${what}`);
  };
  const now = () => page.evaluate(() => performance.now());

  await page.goto(`http://localhost:${port}/#/import`);
  await page.locator('input[type=file][accept^=".md,.cells"]').waitFor();
  step('importing two Markdown files, a bare text and prose');
  let t0 = await now();
  await page.locator('input[type=file][accept^=".md,.cells"]').setInputFiles(paths);
  const status = page.getByText(/^Imported 1 fragment and 3 pieces/).first();
  await status.waitFor({ timeout: 30000 });
  if (!/notes\.md: no cells block/.test((await status.textContent()) ?? '')) fail.push(`the prose wasn't refused: ${await status.textContent()}`);
  await longSince(t0, 'cells read the files');

  step('the Cells view');
  t0 = await now();
  await page.evaluate(() => (location.hash = '#/cells'));
  const label = page.locator('.viewhead .label');
  await label.getByText(/ 1 yours · 3 pieces/).waitFor({ timeout: 30000 });
  console.log((await label.textContent())?.replace(/\s+/g, ' ').trim());
  await longSince(t0, 'cells filed the layer');
  await page.getByRole('group', { name: 'Source' }).getByRole('button', { name: 'Yours' }).click();
  await page.locator('ol.list button.row', { hasText: 'my_bass' }).click();
  const detail = page.locator('section.detail');
  step('filing it under bass');
  await detail.getByLabel('File under').selectOption('bass');
  await page
    .getByText(/is now at cells\/bass\/my-bass/)
    .first()
    .waitFor({ timeout: 10000 });
  await detail.getByText(/^bass$/).waitFor({ timeout: 10000 });
  // the list stands as it was until cells has filed the layer anew (and names a fragment `bass`, so the line above can't
  // tell): waited for till it is the new one, and read as it stands if it never is
  await page.waitForFunction(() => document.querySelector('section.detail ol.near li')?.textContent.trim().startsWith('root_bass'), undefined, { timeout: 10000 }).catch(() => {});
  const near = (await detail.locator('ol.near li').allTextContents()).map((n) => n.trim());
  console.log(`its neighbours: ${near.slice(0, 3).join(' · ')}`);
  if (!near[0]?.startsWith('root_bass')) fail.push(`root_bass isn't my_bass's nearest: ${near.join(', ')}`);
  // unfiled, its nearest were a form, drums and a cadence (period, synth_pop_drums, authentic_cadence): its facet now keeps them out
  if (near.some((n) => /^(period|synth_pop_drums|authentic_cadence) /.test(n))) fail.push(`a neighbour of another facet: ${near.join(', ')}`);
  if (!(await detail.getByText(/^Nearest /).count())) fail.push('no presets named near it');

  step('hearing it, twice: the first starts the page’s audio, the second is cells alone');
  for (const time of ['first', 'second']) {
    t0 = await now();
    // the page's own Hear ("Hear 8 s"), not a neighbour's ("Hear root_bass")
    await detail.getByRole('button', { name: /^Hear \d/ }).click();
    await detail.getByRole('button', { name: /Stop/ }).waitFor({ timeout: 20000 });
    if (time === 'second') await longSince(t0, 'cells rendered a fragment');
    await detail.getByRole('button', { name: /Stop/ }).click();
  }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/cells-view.png` });

  step('rendering the piece to a recording');
  t0 = await now();
  await page
    .locator('section.pieces li', { hasText: 'A tone' })
    .getByRole('button', { name: /Render/ })
    .click();
  await page.waitForURL(/#\/recordings\/recordings\/rendered\//, { timeout: 60000 });
  await page
    .getByText(/rendered: \d+\.\d\d s/)
    .first()
    .waitFor({ timeout: 10000 });
  await longSince(t0, 'cells rendered a piece');
  console.log(`it landed at ${new URL(page.url()).hash}`);

  step('a piece playing that recording, by its name, rendered (decision 071)');
  await page.evaluate(() => (location.hash = '#/scores/cells/tone-again'));
  await page.getByRole('button', { name: 'Render to a recording' }).click();
  await page.waitForURL(/#\/recordings\/recordings\/rendered\/tone-again/, { timeout: 60000 });
  const said =
    (await page
      .getByText(/Rendered by cells from/)
      .first()
      .textContent({ timeout: 10000 })) ?? '';
  const peak = Number(/peak (-?[\d.]+|-Infinity) dBFS/.exec(said)?.[1]);
  if (!(peak > -40) || /no recording of the library/.test(said)) fail.push(`the recording wasn't heard in the piece: ${said}`);
  console.log(`played the tone as a voice: peak ${peak} dBFS`);

  step('the piece’s own page');
  await page.evaluate(() => (location.hash = '#/scores/cells/hum'));
  await page.getByRole('button', { name: 'Render to a recording' }).waitFor({ timeout: 10000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/cells-page.png` });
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
