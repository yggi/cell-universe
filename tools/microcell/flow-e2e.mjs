// A device's Stage set at its nodes end to end (decision 200), run by hand, not by verify: it needs Chromium and takes
// about 20 s. A fake protocell (its model, its clock running) is added; a node chosen opens its face under the graph, one
// at a time: a level turned at the mixer, an instrument's own knob, a part given the Sequencer from the "+" before its
// instrument. Its sequence is read from the device, lit as the clock goes, drawn on, asked once, sent whole to the
// channel's own slot, undone, drawn again, taken from a score and taken off; the same on a phone. SHOTS=<dir> keeps
// pictures.
//   node tools/microcell/flow-e2e.mjs      (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeDevices } from '../fakes/devices.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

/** The clock's controls, by their numbers (yggi/microcell devices/protocell/src/controls.h). */
const [CLOCK_BPM, CLOCK_PLAY, PANIC] = [16, 17, 48];
const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (s) => console.log(`· ${s}`);
const port = 5200 + Math.floor(Math.random() * 700);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
/** The parameters set by NRPN since the `from`th message, as [number, value], each once its value is whole. */
const set = (page, from) =>
  page.evaluate((n) => {
    const at = {};
    return window.__fakes.log.slice(n).flatMap(({ bytes: [s, a, v] }) => {
      if ((s & 0xf0) !== 0xb0) return [];
      at[a] = v;
      return a === 38 ? [[(at[99] << 7) | at[98], (at[6] << 7) | v]] : [];
    });
  }, from);
const sentSoFar = (page) => page.evaluate(() => window.__fakes.log.length);
/** How many pieces were begun to be sent, by slot. */
const pieces = (page) => page.evaluate(() => window.__sent.filter((m) => m[0] === 0xf0 && m[1] === 0x7d && m[4] === 0x74).map((m) => (m[5] << 7) | m[6]));

try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2 })).newPage();
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [{ driver: 'microcell-protocell', options: { clock: true } }]);
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/protocell/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 30000 });
  await page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click();
  await page.waitForTimeout(1000);
  // (the seed's scores, to take steps from)
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.keyboard.press('Enter');
  await page.waitForURL(/~manage\/engines/, { timeout: 30000 });
  await page.goto(`http://localhost:${port}/#/devices/devices/protocell/~control`);
  await page.getByRole('group', { name: 'How it is drawn' }).getByRole('button', { name: 'Net' }).click();
  const flow = page.locator('[data-stage-graph]');
  const face = page.locator('[data-node-face]');
  const placeAt = (id) => (id.includes('/') ? flow.locator(`[data-node="${id.split('/')[0]}"] [data-row="${id.split('/')[1]}"] .row`) : flow.locator(`[data-node="${id}"] .title`));
  const open = (id) => placeAt(id).click();
  await placeAt('voices/ch1').waitFor({ timeout: 10000 });

  step('a level turned at the mixer');
  expect((await face.getAttribute('data-node-face')) === 'voices/ch1', 'opened at the instrument its keys play');
  await open('mixer');
  const level = face.getByRole('group', { name: 'Channel 1', exact: true }).getByRole('slider');
  await level.focus();
  let from = await sentSoFar(page);
  await page.keyboard.press('Home');
  await page.waitForTimeout(300);
  expect(
    (await set(page, from)).some(([n, v]) => n === 128 && v === 0),
    `channel 1's level by its NRPN, 128: ${JSON.stringify(await set(page, from))}`,
  );
  await shot(page, 'flow-1-mixer');

  step('its clock over the graph: stopped as it runs, started again, its tempo turned');
  const clock = page.getByRole('group', { name: 'Its clock' });
  from = await sentSoFar(page);
  await clock.getByRole('button', { name: 'Stop' }).click();
  await page.waitForTimeout(300);
  const ended = await set(page, from);
  expect(ended.some(([n, v]) => n === CLOCK_PLAY && v === 0) && ended.some(([n, v]) => n === PANIC && v > 0), `stopped, and what is held let go: ${JSON.stringify(ended)}`);
  await clock.getByRole('slider', { name: /tempo/ }).focus();
  from = await sentSoFar(page);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(300);
  expect(
    (await set(page, from)).some(([n]) => n === CLOCK_BPM),
    `its tempo: ${JSON.stringify(await set(page, from))}`,
  );
  await shot(page, 'flow-1b-clock');

  step('an instrument and its own knob');
  await open('voices/ch1');
  expect((await face.count()) === 1, 'one face at a time');
  const bright = face.getByRole('slider', { name: /bright/ });
  await bright.waitFor({ timeout: 5000 });
  await bright.focus();
  from = await sentSoFar(page);
  await page.keyboard.press('End');
  await page.waitForTimeout(300);
  expect((await sentSoFar(page)) > from, 'the knob it brought sent');
  await shot(page, 'flow-2-instrument');

  step('the Sequencer before channel 1, chosen at its row');
  await open('processors/ch1');
  // (it stays while the device is read, every second and a half)
  await page.waitForTimeout(4000);
  expect((await face.count()) === 1, 'its face still open after four seconds');
  await face.getByRole('button', { name: 'Sequencer', exact: true }).click();
  const node = placeAt('processors/ch1');
  await node.getByText('Sequencer').waitFor({ timeout: 5000 });
  await node.getByRole('img', { name: /^16 steps/ }).waitFor({ timeout: 8000 });
  const notes = face.locator('[data-lane="note"]');
  const slider = (n) => face.getByRole('slider', { name: `Step ${n}`, exact: true });
  await notes.waitFor({ timeout: 5000 });
  await notes.locator('.now').waitFor({ timeout: 5000 });
  const lit = () => notes.locator('.step').evaluateAll((x) => x.findIndex((e) => e.classList.contains('now')));
  const first = await lit();
  await page.waitForTimeout(700);
  expect((await lit()) !== first, 'the step heard moves with the clock');
  const was = await slider(3).getAttribute('aria-valuenow');

  step('drawn on: asked once, sent whole on letting go, the channel set to it');
  await notes.scrollIntoViewIfNeeded();
  const box = await notes.boundingBox();
  const at = (n) => box.x + ((n - 0.5) / 16) * box.width;
  await page.mouse.move(at(3), box.y + box.height * 0.8);
  await page.mouse.down();
  await page.mouse.move(at(3), box.y + 6, { steps: 4 });
  await page.mouse.move(at(5), box.y + 6, { steps: 6 });
  expect((await pieces(page)).length === 0, 'nothing sent under the hand');
  from = await sentSoFar(page);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Change them' }).click({ timeout: 5000 });
  await page.waitForFunction(() => window.__sent.some((m) => m[0] === 0xf0 && m[1] === 0x7d && m[4] === 0x74), undefined, { timeout: 5000 });
  await page.waitForTimeout(2500);
  expect((await pieces(page)).join() === '1041', `sent once, to channel 1's own slot: ${await pieces(page)}`);
  expect(!(await set(page, from)).some(([n]) => n === 144), "its processor as it was: the sequencer plays the channel's own");
  const drawn = await slider(3).getAttribute('aria-valuenow');
  expect(drawn !== was && drawn === (await slider(4).getAttribute('aria-valuenow')), `steps 3 to 5 as drawn, read back: ${was} ${drawn}`);
  expect((await face.getByRole('button', { name: 'Sequencer', exact: true }).getAttribute('aria-pressed')) === 'true', 'the channel on its sequencer');
  await shot(page, 'flow-3-sequence');

  step('undone: its steps empty again');
  // (kept in the history, no message a stroke: undone as the bell's list does)
  expect(await page.evaluate(async () => /sequence of channel 1/.test((await import('/src/app/changes.svelte.ts')).changes.latest?.what ?? '')), 'the change in the history');
  await page.evaluate(async () => (await import('/src/app/changes.svelte.ts')).changes.undo(undefined, 'person'));
  await page.waitForTimeout(3000);
  expect((await slider(3).getAttribute('aria-valuenow')) === was, `step 3 as it was: ${await slider(3).getAttribute('aria-valuenow')}`);
  expect((await face.getByRole('button', { name: 'Sequencer', exact: true }).getAttribute('aria-pressed')) === 'true', 'the channel on its sequencer still');

  step('changed again: not asked again, shorter');
  const long = face.getByRole('slider', { name: /: steps$/ });
  await long.focus();
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(3000);
  expect((await notes.locator('.step').count()) === 15, `15 steps: ${await notes.locator('.step').count()}`);
  expect((await page.getByRole('button', { name: 'Change them' }).count()) === 0, 'asked once');

  step('a bassline taken from a score as its steps, sent whole');
  const before = (await pieces(page)).length;
  await face.getByRole('button', { name: /steps from a score/ }).click();
  await page
    .locator('dialog.pick[open]')
    .getByRole('option', { name: /^Bassline(?!,)/ })
    .first()
    .click();
  await page.waitForTimeout(3000);
  expect((await pieces(page)).slice(before).join() === '1041', `sent once more: ${await pieces(page)}`);
  expect((await notes.locator('.step').count()) === 32, `four bars of eighths, 32 steps: ${await notes.locator('.step').count()}`);
  const rate = face.getByRole('slider', { name: /: rate$/ });
  expect(
    /^2\b/.test((await rate.getAttribute('aria-valuetext')) ?? (await rate.getAttribute('aria-valuenow')) ?? ''),
    `two steps a beat: ${await rate.getAttribute('aria-valuetext')}, ${await rate.getAttribute('aria-valuenow')}`,
  );
  await shot(page, 'flow-3a-score');

  step('run by the transport, transposed by the chord held');
  from = await sentSoFar(page);
  await face.getByRole('button', { name: 'Transport', exact: true }).click();
  await face.getByRole('button', { name: 'Chord', exact: true }).click();
  await page.waitForTimeout(2000);
  const by = await set(page, from);
  expect(by.some(([n]) => n === 160) && by.some(([n, v]) => n === 176 && v > 0), `160 and 176 set: ${JSON.stringify(by)}`);
  await shot(page, 'flow-3b-by-key');

  step('a key written into its steps as its clock runs, sent whole; the key itself not played into the channel');
  await face.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.waitForTimeout(3000);
  const sounded = (n) => page.evaluate((k) => window.__fakes.log.slice(k).filter((l) => (l.bytes[0] & 0xf0) === 0x90).length, n);
  const cleared = (await pieces(page)).length;
  from = await sentSoFar(page);
  await face.getByRole('button', { name: 'Record', exact: true }).click();
  await page.evaluate(() => window.__fakes.emit('microcell-protocell', [0x90, 67, 100], 'music'));
  await page.waitForTimeout(80);
  await page.evaluate(() => window.__fakes.emit('microcell-protocell', [0x80, 67, 0], 'music'));
  await page.waitForTimeout(3500);
  const kept = await notes.locator('.step').evaluateAll((x) => x.map((e) => e.getAttribute('aria-valuetext')).filter((t) => t !== 'a rest'));
  expect(kept.length === 1 && kept[0].startsWith('+7 '), `one note written, read back: ${kept}`);
  expect((await pieces(page)).slice(cleared).join() === '1041', `sent once: ${(await pieces(page)).slice(cleared)}`);
  expect((await sounded(from)) === 0, 'the key played into the channel');
  await shot(page, 'flow-3c-recorded');
  await face.getByRole('button', { name: 'Record', exact: true }).click();

  step('another sequence there by now, as when the device goes to another of its patterns: not written over, shown anew');
  await page.evaluate(async () => {
    const [{ channelCells }, { devices }, cells, seq, { encodeCore }] = await Promise.all([
      import('/src/app/drivers/microcell/channels-cells.svelte.ts'),
      import('/src/app/devices.svelte.ts'),
      import('/src/core/devices/microcell/cells.ts'),
      import('/src/core/cells/sequence.ts'),
      import('/@id/@yggi/cells'),
    ]);
    const device = devices.pages().find((x) => x.name === 'protocell') ?? devices.pages()[0];
    const { text, sequence } = channelCells.processor(device, 1);
    const five = sequence.steps.slice(0, 5);
    const why = await devices.withLink(device, (link) => cells.sendPiece(link, 1041, { name: 'Other', code: encodeCore(seq.withSequence(text, { steps: five, params: {} })) }));
    if (why) throw new Error(why);
    channelCells.draw(device, 1, { steps: sequence.steps.slice(0, 9) });
    void channelCells.lift(device, 1);
  });
  await page.getByText(/plays another sequence there by now/).waitFor({ timeout: 5000 });
  await page.waitForTimeout(3000);
  expect((await notes.locator('.step').count()) === 5, `the other one's five steps: ${await notes.locator('.step').count()}`);

  step('on a phone');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no page wider than the phone');
  await face.scrollIntoViewIfNeeded();
  await shot(page, 'flow-4-phone');
  await page.setViewportSize({ width: 1440, height: 1100 });

  step('taken off');
  await face
    .getByRole('group', { name: /: processor$/ })
    .getByRole('button', { name: /^(off|none)$/i })
    .click();
  await node.getByRole('img').waitFor({ state: 'detached', timeout: 5000 });
  expect(!(await node.getByText('Sequencer').count()), 'its row says so');

  step('the channels without an instrument of their own: channel 1 by another name, drawn when asked');
  const rows = (id) => flow.locator(`[data-node="${id}"] [data-row]`).count();
  const few = [await rows('channels'), await rows('voices')];
  await flow.getByRole('button', { name: /more, as Channel 1$/ }).click();
  await page.waitForTimeout(400);
  expect((await rows('channels')) === 17 && (await rows('voices')) === few[1], `all sixteen on the router alone: ${few}, then ${await rows('channels')}, ${await rows('voices')}`);
  expect((await flow.locator('[data-wire="channels/ch4>voices/ch1"]').count()) === 1, 'channel 4 led to channel 1’s instrument');
  await shot(page, 'flow-5-all');
  await open('channels/ch4');
  await face.getByText('plays').first().waitFor({ timeout: 5000 });
  await flow.getByRole('button', { name: /leave them out$/ }).click();
  await page.waitForTimeout(400);
  expect((await rows('channels')) === few[0], 'as few as before');
} catch (e) {
  fail.push(e.message);
  for (const c of browser.contexts()) for (const p of c.pages()) await shot(p, 'flow-failed');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.map((f) => `✗ ${f}`).join('\n'));
  process.exit(1);
}
console.log('✓ Stage set at its nodes');
