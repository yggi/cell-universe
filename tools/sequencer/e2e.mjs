// A sequencer on a play's stage (decision 203) end to end, run by hand, not by verify: it needs Chromium and takes about
// 60 s. The seed's band and a fake protocell: a Sequencer put on a part, its steps drawn from a score, kept over a
// reload and played with the transport on protocell; the keys by hand starting it on an instrument of cells, each step
// pressed at its time; a live part from protocell's pins through it back into protocell, playing with no key held, moved
// by one at the next bar, silent by the gate till one is held. SHOTS=<dir> keeps pictures.
//   node tools/sequencer/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeDevices } from '../fakes/devices.mjs';
import { offeredBy, pickIn, pickKey, pickMatching, rowsOf } from '../pick.mjs';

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
  // (what is pressed on cells' live shells, each at the second it is asked for)
  await page.addInitScript(() => {
    window.__pressed = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (m, ...rest) {
      if (m?.type === 'press') window.__pressed.push([m.key, m.at]);
      return post.call(this, m, ...rest);
    };
  });
  await page.addInitScript(fakeDevices, [{ driver: 'microcell-protocell', options: {} }]);
  const base = `http://localhost:${port}/#/`;

  step('protocell and the seed added');
  await page.goto(`${base}devices`);
  await page
    .getByText(/protocell/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 30000 });
  await page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click();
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

  const lead = names.findIndex((n) => !/drum/i.test(n));
  step(`a Sequencer on ${names[lead]}, its steps from a score`);
  await column(lead)
    .getByRole('button', { name: `Choose ${names[lead]}` })
    .click();
  await pickIn(column(lead).getByRole('button', { name: `${names[lead]}: through a processor` }), 'Sequencer');
  await perform.getByRole('button', { name: 'Net', exact: true }).click();
  await page.locator('.svelte-flow__node .title', { hasText: 'Sequencer' }).first().click();
  const face = page.locator('[data-node-face]');
  await face.locator('.sequence').waitFor({ timeout: 10000 });
  await shot(page, '1-empty');
  step('drawn by hand: a chord, held over two steps more, a note of it taken off, cleared');
  {
    const lane = face.locator('.lane.notes');
    await lane.scrollIntoViewIfNeeded();
    const box = await lane.boundingBox();
    const count = await lane.locator('.step').count();
    // (the middle of a step, and of a note's height: an octave under the key to two over it)
    const at = (i, note) => [box.x + ((i + 0.5) * box.width) / count, box.y + box.height * (1 - (note + 12.5) / 37)];
    const said = (i) => lane.locator('.step').nth(i).getAttribute('aria-valuetext');
    for (const n of [0, 7, 12]) await page.mouse.click(...at(1, n));
    expect((await said(1)) === '0 +7 +12 semitones', `the chord drawn: ${await said(1)}`);
    await page.mouse.move(...at(1, 7));
    await page.mouse.down();
    await page.mouse.move(...at(3, 7), { steps: 5 });
    await page.mouse.up();
    expect((await said(1)) === '0 +7 +12 semitones, held 3 steps', `held: ${await said(1)}`);
    await shot(page, '1b-chord');
    await page.mouse.click(...at(1, 12));
    await page.mouse.click(...at(3, 0));
    expect((await said(1)) === '0 +7 semitones, held 2 steps', `one taken off, ended a step before: ${await said(1)}`);
    await page.mouse.move(...at(1, 7));
    await page.mouse.down();
    await page.mouse.move(...at(1, 9), { steps: 3 });
    await page.mouse.up();
    expect((await said(1)) === '0 +9 semitones, held 2 steps', `moved up: ${await said(1)}`);
    await lane.locator('.step').nth(1).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('+');
    expect((await said(1)) === '0 +9 +12 semitones, held 3 steps', `by the keys: ${await said(1)}`);
    await face.getByRole('button', { name: 'Clear' }).click();
    expect((await said(1)) === 'a rest', `cleared: ${await said(1)}`);
  }
  step('a part of the band snipped, its bars seen before they are taken, kept as a pattern and taken again');
  {
    const drawnOn = (where) => where.locator('.lane.notes .step').evaluateAll((all) => all.map((x) => x.getAttribute('aria-valuetext')));
    const steps = face.getByLabel(/steps from a score$/);
    await pickKey(steps, 'score:scores/seed/band-a-minor');
    const snip = face.locator('section.snip');
    await snip.waitFor({ timeout: 10000 });
    await shot(page, '1c-snip');
    const shown = await drawnOn(snip);
    expect(
      shown.some((x) => x !== 'a rest'),
      'the snip shows no steps',
    );
    await snip.getByRole('button', { name: 'Take these steps' }).click();
    await snip.waitFor({ state: 'detached', timeout: 5000 });
    await page.waitForTimeout(500);
    const taken = await drawnOn(face);
    expect(taken.join() === shown.join(), `taken ${taken} for ${shown}`);
    await face.getByRole('button', { name: 'Keep', exact: true }).click();
    await page.waitForTimeout(1500);
    await face.getByRole('button', { name: 'Clear', exact: true }).click();
    expect(
      (await drawnOn(face)).every((x) => x === 'a rest'),
      'not cleared',
    );
    const kept = (await rowsOf(steps)).find((r) => /bars 1 to 2$/.test(r.title));
    expect(kept, 'no pattern offered after it was kept');
    await pickKey(steps, kept.key);
    await page.waitForTimeout(700);
    expect((await drawnOn(face)).join() === taken.join(), 'the pattern taken again is another');
    await shot(page, '1d-kept');
    await face.getByRole('button', { name: 'Clear', exact: true }).click();
  }
  const choose = (name) =>
    face
      .getByRole('button', { name, exact: true })
      .or(face.getByRole('radio', { name, exact: true }))
      .first()
      .click();
  await pickIn(face.getByLabel(/steps from a score$/), 'Bassline');
  await page.waitForTimeout(500);
  const notesDrawn = () => face.locator('.lane.notes .step').evaluateAll((all) => all.map((x) => x.getAttribute('aria-valuetext')));
  const drawn = await notesDrawn();
  await choose('Transport');
  await shot(page, '2-steps');

  /** The note-ons protocell was sent on a channel from a place in its log: when, in ms, and which key. */
  const log = () => page.evaluate(() => window.__fakes.log.length);
  const sent = (from, channel = 0) =>
    page.evaluate(([n, c]) => window.__fakes.log.slice(n).flatMap((l) => (l.bytes[0] === (0x90 | c) && l.bytes[2] ? [[l.at, l.bytes[1]]] : [])), [from, channel]);
  const play = async () => {
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await perform
      .getByRole('button', { name: /^(Stop|Pause)$/ })
      .first()
      .waitFor({ timeout: 20000 });
  };
  const stop = async () => {
    await page.locator('header.bar [aria-label="Playing"]').getByRole('button', { name: 'Stop' }).click();
    await page.waitForTimeout(600);
  };

  step('played with the transport on protocell, kept over a reload');
  await page.reload();
  await perform.waitFor({ timeout: 20000 });
  await perform.getByRole('button', { name: 'Net', exact: true }).click();
  await page.locator('.svelte-flow__node .title', { hasText: 'Sequencer' }).first().click();
  await face.locator('.sequence').waitFor({ timeout: 10000 });
  const again = await notesDrawn();
  expect(drawn.some((n) => n !== 'a rest') && again.join() === drawn.join(), `its steps after a reload: ${again} for ${drawn}`);
  let from = await log();
  await play();
  await face
    .locator('.lane.notes .step.now')
    .waitFor({ timeout: 5000 })
    .catch(() => fail.push('the step heard is not lit'));
  await page.waitForTimeout(1500);
  await shot(page, '3-playing');
  expect((await sent(from)).length > 6, 'the pattern is not on protocell');
  await stop();

  step('its keys by hand on an instrument of cells: started by the first, each step pressed at its time, stopped with the last');
  await choose('Trigger');
  await perform.getByRole('button', { name: 'Grid', exact: true }).click();
  await pickMatching(column(lead).locator('.ons .voice-pick').first(), /^FM piano/);
  await column(lead)
    .getByRole('button', { name: `Choose ${names[lead]}` })
    .click();
  const pin = (on, note) => page.evaluate(([on, note]) => window.__fakes.emit('microcell-protocell', [on ? 0x90 : 0x80, note, on ? 100 : 0], 'music'), [on, note]);
  const pressed = () => page.evaluate(() => window.__pressed.length);
  await pin(true, 60);
  await page.waitForFunction(() => window.__pressed.length > 3, null, { timeout: 20000 }).catch(() => fail.push('a key by hand starts nothing'));
  await pin(false, 60);
  await page.waitForTimeout(300);
  const count = await pressed();
  await page.waitForTimeout(800);
  expect((await pressed()) === count, 'it goes on with no key held');
  const times = await page.evaluate(() => window.__pressed.map((x) => x[1]));
  const onGrid = times.every((t) => t !== undefined && Math.abs((t - times[0]) / 0.125 - Math.round((t - times[0]) / 0.125)) < 0.05);
  expect(onGrid, `its steps off the grid: ${times.map((t) => t?.toFixed(3))}`);

  step('its keys written into its steps while it stands: a chord on the step chosen, the next one then, toggled off, a step cleared');
  await perform.getByRole('button', { name: 'Net', exact: true }).click();
  await page.waitForTimeout(500);
  if (!(await face.count())) await page.locator('.svelte-flow__node .title', { hasText: 'Sequencer' }).first().click();
  await face.getByRole('button', { name: 'Clear', exact: true }).click();
  await face.getByRole('button', { name: 'Record', exact: true }).click();
  const said = (i) => face.locator('.lane.notes .step').nth(i).getAttribute('aria-valuetext');
  const chosenStep = () => face.locator('.numbers button[aria-pressed="true"]').textContent();
  {
    const before = await pressed();
    await pin(true, 60);
    await pin(true, 64);
    await page.waitForTimeout(300);
    expect((await chosenStep()) === '1', `moved on with keys held: ${await chosenStep()}`);
    await pin(false, 60);
    await pin(false, 64);
    await page.waitForTimeout(300);
    expect((await said(0)) === '0 +4 semitones' && (await chosenStep()) === '2', `written: ${await said(0)}, then step ${await chosenStep()}`);
    expect((await pressed()) - before === 2, `heard ${(await pressed()) - before} times, not as struck`);
    // (by the keys under the steps, on a step chosen)
    await face.getByRole('button', { name: 'Write on step 6' }).click();
    await face.locator('.keys, [role="group"][aria-label^="Keys written"]').first().locator('[aria-label^="C4"], [data-note="60"]').first().click();
    await page.waitForTimeout(300);
    expect((await said(5)) === '0 semitones' && (await chosenStep()) === '7', `by its own keys: ${await said(5)}, then step ${await chosenStep()}`);
    await shot(page, '3b-recording');
    await face.getByLabel('Keys toggle notes').check();
    await face.getByRole('button', { name: 'Write on step 1', exact: true }).click();
    await pin(true, 64);
    await pin(false, 64);
    await page.waitForTimeout(300);
    expect((await said(0)) === '0 semitones' && (await chosenStep()) === '1', `toggled: ${await said(0)}, step ${await chosenStep()}`);
    await face.getByRole('button', { name: 'Clear step' }).click();
    expect((await said(0)) === 'a rest', `cleared: ${await said(0)}`);
    await face.getByLabel('Keys toggle notes').uncheck();
    await face.getByRole('button', { name: 'Record', exact: true }).click();
    expect(!(await face.locator('.numbers').count()), 'still recording');
    await perform.getByRole('button', { name: 'Grid', exact: true }).click();
  }

  step('a live part from protocell’s pins through a Sequencer, back into protocell: playing with no key held, moved by one at the bar');
  await page.goto(`${base}scores/scores/seed/drums-half-time`);
  await perform.waitFor({ timeout: 20000 });
  await pickIn(perform.getByLabel('Add a part'), 'protocell');
  const live = perform.locator('[data-live-part="Live 1"]');
  await live.waitFor({ timeout: 5000 });
  await pickMatching(live.locator('.ons .voice-pick').first(), /Melody/);
  await pickIn(live.getByRole('button', { name: 'Live 1: through a processor' }), 'Sequencer');
  await perform.getByRole('button', { name: 'Net', exact: true }).click();
  await page.locator('.svelte-flow__node .title', { hasText: 'Sequencer' }).first().click();
  await pickIn(face.getByLabel(/steps from a score$/), 'Bassline');
  await choose('Transport');
  await choose('Bar');
  await shot(page, '4-live');
  from = await log();
  await play();
  await page.waitForTimeout(2500);
  const alone = await sent(from);
  expect(alone.length > 4, `nothing plays with no key held: ${JSON.stringify(alone)}`);
  const lowest = Math.min(...alone.map((x) => x[1]));
  from = await log();
  await pin(true, 72);
  await page.waitForTimeout(5000);
  const moved = await sent(from);
  const late = moved.slice(-8).map((x) => x[1]);
  expect(moved.length > 12 && late.every((k) => k >= lowest + 12), `not moved by the key: ${moved.map((x) => x[1])}, from ${lowest}`);
  await shot(page, '5-live-playing');

  step('the switch turned as it plays: by the gate, silent till a key is held');
  await pin(false, 72);
  await choose('Gate');
  await page.waitForTimeout(700);
  from = await log();
  await page.waitForTimeout(1200);
  expect((await sent(from)).length === 0, 'heard with its gate shut');
  await pin(true, 62);
  await page.waitForTimeout(2200);
  expect((await sent(from)).length > 2, 'not heard with its gate open');
  await pin(false, 62);

  step('keys written while it plays: heard at once, on the step nearest, not moving it; and by its input while it stands');
  await face.getByRole('button', { name: 'Clear', exact: true }).click();
  await face.getByRole('button', { name: 'Record', exact: true }).click();
  await page.waitForTimeout(500);
  from = await log();
  await pin(true, 65);
  await page.waitForTimeout(60);
  await pin(false, 65);
  await page.waitForTimeout(100);
  const atOnce = await sent(from);
  expect(atOnce.length === 1 && atOnce[0][1] === 65, `not heard once as struck: ${JSON.stringify(atOnce)}`);
  const written = (await notesDrawn()).flatMap((x, i) => (x === 'a rest' ? [] : [[i, x]]));
  expect(written.length === 1 && written[0][1].startsWith('+5 '), `written: ${JSON.stringify(written)}`);
  // (32 steps, two a beat at 120: 8 s a lap)
  await page.waitForTimeout(9000);
  const round = await sent(from);
  expect(round.length >= 2 && round.every((x) => x[1] === 65), `not played as it comes round: ${JSON.stringify(round)}`);
  await shot(page, '6-recorded');
  await stop();
  {
    const before = (await notesDrawn()).filter((x) => x !== 'a rest').length;
    await page.waitForTimeout(1000);
    await face.getByRole('button', { name: 'Write on step 3', exact: true }).click();
    from = await log();
    await pin(true, 67);
    await page.waitForTimeout(100);
    await pin(false, 67);
    await page.waitForTimeout(400);
    expect(
      (await sent(from)).some((x) => x[1] === 67),
      'not heard while it stands',
    );
    expect((await said(2)).startsWith('+7 ') || (await said(2)).includes('+7'), `not on step 3: ${await said(2)}, ${before} before`);
    await face.getByRole('button', { name: 'Record', exact: true }).click();
  }
  // (nothing left sounding: every note on let go)
  const open = await page.evaluate(() => {
    const down = new Map();
    for (const { bytes: b } of window.__fakes.log.toSorted((x, y) => x.at - y.at)) {
      const k = `${b[0] & 0x0f}:${b[1]}`;
      if ((b[0] & 0xf0) === 0x90 && b[2]) down.set(k, true);
      else if ((b[0] & 0xf0) === 0x80 || (b[0] & 0xf0) === 0x90) down.delete(k);
    }
    return [...down.keys()].filter((k) => k.startsWith('0:'));
  });
  expect(open.length === 0, `left sounding: ${open}`);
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
