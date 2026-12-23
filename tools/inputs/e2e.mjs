// What plays a part (decision 202) end to end, run by hand, not by verify: it needs Chromium and takes about 45 s. The
// seed's band and a fake protocell: its pins put on the drums by the "+" of their input cell, the keys following the part
// chosen, a pin's note heard on the drums while another part is chosen and nothing on that one, on the graph as nodes
// wired into their parts, kept over a reload; a live part's further input, a part of the score put on its
// instrument and taken off again. SHOTS=<dir> keeps pictures.
//   node tools/inputs/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeDevices } from '../fakes/devices.mjs';
import { offeredBy, pickIn } from '../pick.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));

try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(() => {
    // cells' live shell started: its worklet, or the fallback's processor on the page's thread
    window.__live = 0;
    const Worklet = window.AudioWorkletNode;
    if (Worklet)
      window.AudioWorkletNode = class extends Worklet {
        constructor(...a) {
          super(...a);
          window.__live++;
        }
      };
    const script = BaseAudioContext.prototype.createScriptProcessor;
    BaseAudioContext.prototype.createScriptProcessor = function (...a) {
      window.__live++;
      return script.apply(this, a);
    };
  });
  await page.addInitScript(fakeDevices, [{ driver: 'microcell-protocell', options: {} }]);
  const base = `http://localhost:${port}/#/`;

  step('protocell and the seed added');
  await page.goto(`${base}devices`);
  await page
    .getByText(/protocell/)
    .first()
    .waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: /^Add/ }).first().click();
  await page.waitForTimeout(1000);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForURL(/~manage\/engines/, { timeout: 30000 });

  await page.goto(`${base}scores/scores/seed/band-a-minor`);
  const perform = page.locator('section[aria-label="Perform"]').first();
  await perform.waitFor({ timeout: 20000 });
  const columns = perform.locator('.part[role="listitem"]:has(.who)');
  const names = await columns.locator('.who .name').allTextContents();
  const drums = names.findIndex((n) => /drum/i.test(n));
  const other = drums === 0 ? 1 : 0;
  const column = (i) => columns.nth(i);
  const plus = (i) => column(i).getByRole('button', { name: `${names[i]}: played by` });
  const chips = (i) =>
    column(i)
      .locator('.col.input [data-input]')
      .evaluateAll((all) => all.map((c) => c.getAttribute('data-input')));
  const choosePart = (i) =>
    column(i)
      .getByRole('button', { name: `Choose ${names[i]}` })
      .click();

  step(`${names.join(', ')}: the keys on the part chosen, moving with it`);
  await choosePart(other);
  expect((await chips(other)).join() === 'score,keys' && (await chips(drums)).join() === 'score', `the keys on ${names[other]}: ${await chips(other)} · ${await chips(drums)}`);
  const offered = await offeredBy(plus(drums));
  expect(offered.some((t) => /protocell/.test(t)) && !offered.some((t) => names.includes(t)), `its "+" offers ${offered}`);
  // (a cell worked in chooses its part, so the keys are there already and not offered again)
  expect((await chips(drums)).join() === 'score,keys' && !(await chips(other)).includes('keys'), 'the keys moved to the drums');
  await choosePart(other);

  step('protocell’s pins on the drums, heard there and not on the part chosen');
  const protocell = offered.find((t) => /protocell/.test(t));
  await pickIn(plus(drums), protocell);
  await choosePart(other);
  expect((await chips(drums)).join() === 'score,devices/protocell', `the drums’ inputs: ${await chips(drums)}`);
  const pin = (on, note = 38) => page.evaluate(([on, note]) => window.__fakes.emit('microcell-protocell', [on ? 0x90 : 0x80, note, on ? 100 : 0], 'music'), [on, note]);
  const from = await page.evaluate(() => window.__fakes.log.length);
  await pin(true);
  await page.waitForTimeout(200);
  await pin(false);
  await page.waitForTimeout(300);
  const notes = await page.evaluate((n) => window.__fakes.log.slice(n).flatMap((l) => ([0x80, 0x90].includes(l.bytes[0] & 0xf0) ? [l.bytes.join(' ')] : [])), from);
  expect(notes.join() === '153 38 100,137 38 0', `a pin’s note on the drums’ channel alone: ${notes}`);
  // (and on an instrument of cells: a live shell of its own, the one the keys open left shut)
  await column(drums).locator('.ons .chooser-trigger').first().click();
  const kits = page.locator('.chooser-list').getByRole('option', { name: /^Drum kit/ });
  await kits.first().click();
  await choosePart(other);
  const shells = await page.evaluate(() => window.__live);
  await pin(true);
  await page.waitForFunction((n) => window.__live > n, shells, { timeout: 20000 }).catch(() => fail.push('a pin’s note sounds nothing on cells'));
  await pin(false);
  expect((await page.getByText(/^Played by hand on cells/).count()) === 0, 'the pin opened the keys’ shell too');
  await shot(page, '1-table');

  step('on the graph: the keys and the pins as nodes, wired into their parts');
  await perform.getByRole('button', { name: 'Graph', exact: true }).click();
  const node = (id) => page.locator(`.svelte-flow__node[data-id="${id}"]`);
  await node('input-devices/protocell').waitFor({ timeout: 5000 });
  expect((await node('input-#keys').count()) === 1, 'the keys’ node');
  await shot(page, '2-graph');
  await node('input-devices/protocell').click();
  const face = page.locator('[data-node-face]');
  await face.waitFor({ timeout: 5000 });
  expect(/protocell/.test((await face.textContent()) ?? ''), 'its face says what it plays');
  await shot(page, '3-face');
  await perform.getByRole('button', { name: 'Table', exact: true }).click();

  step('there after a reload, and taken off');
  await page.reload();
  await perform.waitFor({ timeout: 20000 });
  await plus(drums).waitFor();
  expect((await chips(drums)).includes('devices/protocell'), 'the pins gone from the drums after a reload');
  await column(drums)
    .getByRole('button', { name: new RegExp(`^Take .* off ${names[drums]}$`) })
    .last()
    .click();
  expect(!(await chips(drums)).includes('devices/protocell'), 'the pins not taken off');

  step('a live part: a further input, then a part of the score on its instrument, taken off again');
  await pickIn(perform.getByLabel('Add a part'), 'This computer’s keys');
  const live = perform.locator('[data-live-part="Live 1"]');
  await live.waitFor({ timeout: 5000 });
  const liveChips = () => live.locator('.col.input [data-input]').evaluateAll((all) => all.map((c) => c.getAttribute('data-input')));
  const livePlus = live.getByRole('button', { name: 'Live 1: played by' });
  await pickIn(livePlus, protocell);
  expect((await liveChips()).join() === 'computer,devices/protocell', `the live part’s inputs: ${await liveChips()}`);
  expect((await perform.locator('[data-live-part]').count()) === 1, 'its further input is a lane of its own');
  await shot(page, '4-live');
  // (as it plays, a pin's note goes on into its instrument: protocell's first channel)
  const before = await page.evaluate(() => window.__fakes.log.length);
  await perform.getByRole('button', { name: 'Play', exact: true }).click();
  await perform.getByRole('button', { name: 'Stop', exact: true }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
  await pin(true, 91);
  await page.waitForTimeout(200);
  await pin(false, 91);
  await page.waitForTimeout(300);
  const played = await page.evaluate(
    (n) =>
      window.__fakes.log
        .slice(n)
        .filter((l) => l.bytes[1] === 91)
        .map((l) => l.bytes.join(' ')),
    before,
  );
  expect(played.length === 2 && played[0] === '144 91 100', `the live part played by the pins: ${played}`);
  await perform
    .getByRole('button', { name: /^(Stop|Pause)$/ })
    .first()
    .click();
  await perform.getByRole('button', { name: 'Graph', exact: true }).click();
  await node('input-devices/protocell').waitFor({ timeout: 5000 });
  await shot(page, '5-live-graph');
  await perform.getByRole('button', { name: 'Table', exact: true }).click();
  await pickIn(livePlus, names[other]);
  await live.waitFor({ state: 'detached', timeout: 5000 });
  expect((await chips(other)).join() === 'score,keys,computer,devices/protocell', `the part on the live part’s instrument, played by its controllers: ${await chips(other)}`);
  await column(other)
    .getByRole('button', { name: `Take the score off ${names[other]}` })
    .click();
  await live.waitFor({ timeout: 5000 });
  expect((await liveChips()).join() === 'computer,devices/protocell', `the live part again: ${await liveChips()}`);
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
console.log(fail.length ? `FAILED:\n${fail.join('\n')}` : 'all good');
process.exit(fail.length ? 1 : 0);
