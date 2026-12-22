// Arrange and Merge end to end (decision 193 step 4), run by hand, not by verify: it needs Chromium and takes about 40 s.
// The seed's chords split by key on their stage: the edge moved by its keys, the notes above it through the Arpeggiator,
// played live on cells' shell and read back from its onset probe (those below as written, those above as steps); Merge set
// to the newest note, one sounding at a time; the group kept by this browser over a reload, drawn on the graph, kept as a
// play; a part of drums split by drum; the seed's page of a group, its edge moved there and kept. SHOTS=<dir> keeps pictures.
//   node tools/arrange/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { offeredBy, pickIn } from '../pick.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
/** What plays under a performer for some seconds, each note by its key, its start and its end in seconds from the piece's. */
const heard = async (page, perform, seconds) => {
  await page.evaluate(() => ((window.__onsets = []), (window.__probeLive = true)));
  await perform.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForFunction(() => window.__onsets.length > 0, null, { timeout: 45000 }).catch(() => fail.push('nothing played'));
  await page.waitForTimeout(seconds * 1000);
  await perform
    .getByRole('button', { name: /^(Stop|Pause)$/ })
    .first()
    .click();
  const got = await page.evaluate(() => ((window.__probeLive = false), window.__onsets.filter((o) => !o.pressed)));
  return got.map((o) => ({
    key: Math.round(69 + 12 * Math.log2(o.freq / 440)),
    at: o.time - o.start,
    frames: o.end === null ? null : o.end - o.frame,
    frame: o.frame,
    end: o.end,
  }));
};
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  const go = async (hash) => {
    await page.goto(`http://localhost:${port}/#/${hash}`);
    const perform = page.locator('section[aria-label="Perform"]').first();
    await perform.waitFor({ timeout: 20000 }).catch(() => fail.push(`${hash} has no stage`));
    return perform;
  };

  step('the seed added from the palette');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForURL(/#\/devices\/computer\/~manage\/engines/, { timeout: 30000 }).catch(() => fail.push('the seed does not land on this computer’s Manage › Engines'));

  step('the chords split by key, the notes above the edge through the Arpeggiator');
  let perform = await go('scores/scores/seed/chords-am-f-c-g');
  const plain = await heard(page, perform, 3);
  await pickIn(perform.getByLabel(/^(?!Every part|The main chain).*: through a processor$/).first(), 'Arrange');
  let group = perform.getByRole('group', { name: /, arranged$/ });
  await group.waitFor({ timeout: 5000 }).catch(() => fail.push('no Arrange card'));
  const edge = group.getByRole('slider', { name: /split at/ });
  const reads = () => edge.getAttribute('aria-valuetext');
  if ((await reads()) !== 'C4') fail.push(`a new Arrange splits at ${await reads()}, not C4`);
  await edge.focus();
  await edge.press('ArrowLeft');
  if ((await reads()) !== 'B3') fail.push(`its edge a key down reads ${await reads()}`);
  await edge.press('ArrowRight');
  await pickIn(group.getByLabel(/part 2 through a processor/), 'Arpeggiator');
  await group.locator('[data-group-part="1"] [data-event="processors/seed/arpeggiator"]').waitFor({ timeout: 5000 });
  await shot(page, 'arrange-chords');
  if (process.env.SHOTS) {
    await group.screenshot({ path: `${process.env.SHOTS}/arrange-card.png` });
    await page.setViewportSize({ width: 420, height: 900 });
    await page.waitForTimeout(500);
    await group.screenshot({ path: `${process.env.SHOTS}/arrange-card-narrow.png` });
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  const split = await heard(page, perform, 3);
  const count = (xs, f) => xs.filter(f).length;
  console.log(
    `  (in 3 s: ${count(plain, (n) => n.key < 60)} notes below C4 and ${count(plain, (n) => n.key >= 60)} from it up; arranged, ${count(split, (n) => n.key < 60)} and ${count(split, (n) => n.key >= 60)})`,
  );
  if (!(count(split, (n) => n.key >= 60) > 2 * count(plain, (n) => n.key >= 60))) fail.push('the notes above the edge are not arpeggiated');
  if (Math.abs(count(split, (n) => n.key < 60) - count(plain, (n) => n.key < 60)) > 3) fail.push('the notes below the edge are not played as written');

  step('a third part and off again; Merge set to the newest note: one sounds at a time');
  await group.getByRole('button', { name: /^One more part/ }).click();
  if ((await group.locator('[data-group-part]').count()) !== 3) fail.push('no third part');
  await group.getByRole('button', { name: /^Take part 3 off/ }).click();
  if ((await reads()) !== 'C4') fail.push(`the edge moved to ${await reads()} as a part came and went`);
  await group.getByRole('button', { name: 'Newest' }).click();
  const one = (await heard(page, perform, 3)).sort((a, b) => a.frame - b.frame);
  const over = one.filter((n, i) => one[i + 1] && n.end !== null && n.end > one[i + 1].frame + 2);
  console.log(`  (${one.length} notes, ${over.length} of them sounding into the next)`);
  if (!one.length || over.length) fail.push(`${over.length} of ${one.length} notes sound into the next though Merge lets the newest alone`);

  step('kept by this browser over a reload, drawn on the graph, opened there');
  await page.reload();
  perform = page.locator('section[aria-label="Perform"]').first();
  group = perform.getByRole('group', { name: /, arranged$/ });
  await group.waitFor({ timeout: 20000 }).catch(() => fail.push('the group is gone after a reload'));
  if (!(await group.locator('[data-event="processors/seed/arpeggiator"]').count())) fail.push('its part’s Arpeggiator is gone after a reload');
  await page.setViewportSize({ width: 2200, height: 1100 });
  await perform.getByRole('button', { name: 'Graph', exact: true }).click();
  const node = perform.locator('[data-node^="events-"]').filter({ hasText: 'Arrange' });
  await node.waitFor({ timeout: 10000 }).catch(() => fail.push('no Arrange on the graph'));
  if (!(await node.textContent())?.includes('by key · into 2')) fail.push(`the graph's Arrange says ${await node.textContent()}`);
  await shot(page, 'arrange-graph');
  await perform.getByRole('button', { name: 'Table', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });

  step('kept as a play: written as a split, its parts and a join, read back on its page');
  await perform.getByLabel('The performance’s title').or(perform.getByLabel("The performance's title")).fill('Chords arranged');
  await perform.getByRole('button', { name: 'Keep this performance' }).click();
  await page.waitForTimeout(1500);
  const pages = await page.evaluate(async () => {
    const out = [];
    const walk = async (dir) => {
      for await (const [name, h] of dir.entries()) {
        if (h.kind === 'directory') await walk(h);
        else if (name.endsWith('.md')) out.push(await (await h.getFile()).text());
      }
    };
    await walk(await navigator.storage.getDirectory());
    return out;
  });
  const kept = pages.find((t) => t.includes('title: Chords arranged')) ?? '';
  for (const word of ['split:', 'engine: arrange', 'join:', 'engine: merge', 'processors/seed/arpeggiator'])
    if (!kept.includes(word)) fail.push(`the play kept has no ${word}:\n${kept}`);

  step('a part of drums split by drum');
  perform = await go('scores/scores/seed/band-a-minor');
  const drums = perform.getByLabel('Drums: through a processor');
  const offered = await offeredBy(drums);
  if (offered.join('|') !== 'Arrange|Merge') fail.push(`a part of drums is offered ${offered.join(', ')}`);
  await pickIn(drums, 'Arrange');
  group = perform.getByRole('group', { name: 'Drums, arranged' });
  const kick = group.getByRole('button', { name: /^kick: part/ });
  if (!(await kick.getAttribute('aria-label'))?.endsWith('part 2')) fail.push('a drum no part names does not go to the last');
  await kick.click();
  if (!(await group.locator('[data-group-part="0"]').textContent())?.includes('kick')) fail.push('the kick given to part 1 is not named there');
  await shot(page, 'arrange-drums');
  const band = await heard(page, perform, 2);
  if (band.length < 10) fail.push(`the band plays ${band.length} notes in 2 s with its drums arranged`);

  step('the seed’s page of a group: its edge moved, kept on its page');
  perform = await go('processors/processors/seed/arpeggio-above');
  const face = page.getByRole('group', { name: 'Low notes held, arpeggio above, arranged' });
  await face.waitFor({ timeout: 10000 }).catch(() => fail.push('the group’s page has no face'));
  const own = face.getByRole('slider', { name: /split at/ });
  await own.focus();
  await own.press('ArrowRight');
  await page.waitForTimeout(2500);
  await shot(page, 'arrange-page');
  await page.reload();
  await own.waitFor({ timeout: 20000 });
  if ((await own.getAttribute('aria-valuetext')) !== 'C#4') fail.push(`its edge kept reads ${await own.getAttribute('aria-valuetext')}, not C#4`);
  await page.locator('section[aria-label="Perform"]').first().waitFor({ timeout: 20000 });
  const above = await heard(page, page.locator('section[aria-label="Perform"]').first(), 2);
  if (above.length < 8) fail.push(`the group's page plays ${above.length} notes in 2 s`);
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
