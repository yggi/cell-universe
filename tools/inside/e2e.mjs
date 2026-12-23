// What a play's processors of events hold, on their nodes of its graph (cell-universe#442), run by hand, not by verify:
// it needs Chromium and takes about 110 s. The seed's band as it plays: an arpeggiator on its chords says the notes held,
// a processor of chords on its lead the chord it gives, a sequencer on its bass its steps and the one heard; an
// arpeggiator on every part says each part's on its row; the keys by hand are said over the score's.
// SHOTS=<dir> keeps pictures.
//   node tools/inside/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pickIn } from '../pick.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  const perform = page.locator('section[aria-label="Perform"]').first();
  const go = async (hash) => {
    await page.goto(`http://localhost:${port}/#/${hash}`);
    await perform.waitFor({ timeout: 20000 }).catch(() => fail.push(`${hash} has no stage`));
  };
  const play = () => perform.getByRole('button', { name: 'Play', exact: true }).click();

  step('the seed added from the palette');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForURL(/#\/devices\/computer\/~manage\/engines/, { timeout: 30000 }).catch(() => fail.push('the seed does not land on this computer’s Manage › Engines'));

  step('the band: an arpeggiator, chords and a sequencer, each on a part, each showing what it holds');
  await page.setViewportSize({ width: 2200, height: 1200 });
  await go('scores/scores/seed/band-a-minor');
  for (const [part, name] of [
    ['Channel 3', 'Arpeggiator'],
    ['Channel 1', 'Chords'],
    ['Channel 2', 'Sequencer'],
  ])
    await pickIn(perform.getByLabel(`${part}: through a processor`), name);
  await perform.getByRole('button', { name: 'Graph', exact: true }).click();
  const graph = perform.locator('[data-stage-graph]');
  const node = (title) => graph.locator('[data-kind="events"]').filter({ hasText: title });
  await node('Arpeggiator').locator('[data-holds="held"]').waitFor({ timeout: 20000 });
  await node('Chords').locator('[data-holds="chord"]').waitFor({ timeout: 5000 });
  if (!/none held/.test(await node('Arpeggiator').innerText())) fail.push(`the arpeggiator holds something before it plays: ${await node('Arpeggiator').innerText()}`);
  if (
    !(await node('Sequencer')
      .getByRole('img', { name: /16 steps/ })
      .count())
  )
    fail.push('the sequencer’s node has not its steps');
  await play();
  /** What a node says as it plays, each different saying kept, for some seconds. */
  const said = async (at, seconds) => {
    const all = new Set();
    for (let i = 0; i < seconds * 10; i++) {
      all.add((await at.locator('[data-holds]').first().innerText()).replace(/\s+/g, ' ').trim());
      await page.waitForTimeout(100);
    }
    return [...all];
  };
  await node('Sequencer')
    .locator('svg .now')
    .waitFor({ timeout: 45000 })
    .catch(() => fail.push('no step is lit as it plays'));
  const [held, chords] = await Promise.all([said(node('Arpeggiator'), 8), said(node('Chords'), 8)]);
  console.log(`  (held: ${held.join(' | ')})\n  (chords: ${chords.join(' | ')})`);
  if (!held.some((x) => /^Am A\d C\d E\d$|Am/.test(x)) || held.length < 3) fail.push(`the arpeggiator's held notes: ${held.join(' | ')}`);
  if (chords.filter((x) => /^[A-G]\S* ([A-G][♯♭]?\d ?){4}$/.test(x)).length < 2) fail.push(`the chords given: ${chords.join(' | ')}`);
  await shot(page, 'inside');
  // each strip within its node, no node over another
  const over = await graph.evaluate((g) => {
    const boxes = [...g.querySelectorAll('.node')].map((n) => ({ id: n.dataset.node, r: n.getBoundingClientRect() }));
    const out = [...g.querySelectorAll('.inside')]
      .filter((x) => x.getBoundingClientRect().bottom > x.closest('.node').getBoundingClientRect().bottom + 1)
      .map(() => 'a strip past its node');
    for (const a of boxes)
      for (const b of boxes) if (a !== b && a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) out.push(`${a.id} over ${b.id}`);
    return out;
  });
  if (over.length) fail.push(over.join(', '));

  step('on every part: each part’s on its row');
  for (const name of ['Arpeggiator', 'Chords', 'Sequencer']) await graph.getByRole('button', { name: `Take ${name} off` }).click();
  await perform.getByRole('button', { name: 'Table', exact: true }).click();
  await pickIn(perform.getByLabel('Every part: through a processor'), 'Arpeggiator');
  await perform.getByRole('button', { name: 'Graph', exact: true }).click();
  const rows = graph.locator('[data-kind="every"] li [data-holds="held"]');
  await rows
    .first()
    .waitFor({ timeout: 20000 })
    .catch(() => fail.push('no row says what is held'));
  await page.waitForTimeout(1000);
  await shot(page, 'inside-every');

  step('the keys by hand, over the score’s');
  await graph.getByRole('button', { name: 'Take Arpeggiator off' }).click();
  await perform.getByRole('button', { name: 'Table', exact: true }).click();
  await perform.getByRole('button', { name: 'Choose Channel 3' }).click();
  await pickIn(perform.getByLabel('Channel 3: through a processor'), 'Arpeggiator');
  await perform.getByRole('button', { name: 'Graph', exact: true }).click();
  await node('Arpeggiator').locator('[data-holds="held"]').waitFor({ timeout: 20000 });
  await perform.getByRole('button', { name: 'Stop', exact: true }).click();
  const key = perform.getByRole('group', { name: 'Channel 3’s keys' }).getByRole('button', { name: 'C4', exact: true });
  await key.scrollIntoViewIfNeeded();
  await key.hover({ force: true, timeout: 5000 });
  await page.mouse.down();
  await node('Arpeggiator')
    .getByText('C4', { exact: true })
    .waitFor({ timeout: 10000 })
    .catch(async () => fail.push(`C4 held by hand: ${await node('Arpeggiator').innerText()}`));
  await shot(page, 'inside-hand');
  await page.mouse.up();

  step('stopped while a change is still being loaded: nothing said to fail (#455)');
  for (const after of [220, 300, 450, 700]) {
    await play();
    await node('Arpeggiator')
      .locator('[data-holds]')
      .getByText(/[A-G]\S*\d/)
      .first()
      .waitFor({ timeout: 45000 });
    await node('Arpeggiator').getByRole('button', { name: 'Take Arpeggiator off' }).click();
    await page.waitForTimeout(after);
    await perform.getByRole('button', { name: 'Stop', exact: true }).click();
    await page.waitForTimeout(500);
    if (await page.getByText('the shell was closed').count()) fail.push(`stopped ${after} ms after a change: the shell was closed`);
    await perform.getByRole('button', { name: 'Table', exact: true }).click();
    await pickIn(perform.getByLabel('Channel 3: through a processor'), 'Arpeggiator');
    await perform.getByRole('button', { name: 'Graph', exact: true }).click();
    await node('Arpeggiator').locator('[data-holds="held"]').waitFor({ timeout: 20000 });
  }
} catch (e) {
  fail.push(e.stack ?? String(e));
} finally {
  await browser.close();
  try {
    process.kill(-vite.pid);
  } catch {
    // (gone already)
  }
}
console.log(fail.length ? `\n${fail.length} failed:\n${fail.join('\n')}` : 'ok');
process.exit(fail.length ? 1 : 0);
