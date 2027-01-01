// The LiveTrak L6max's mixer as heard end to end (decision 055), run by hand, not by verify: it needs Chromium and takes
// about 60 s. Web MIDI is stubbed with the driver's model of an L6max, its three ports as Zoom's manual names them on macOS; the device is
// added as a page by its Mixer Control Port alone; the mixer sends control changes by the default CC map as its faders
// and mutes move and a program change as a scene is switched, and the page follows them, sending nothing; then a heard
// control set at once, an unheard one asked first, what is heard kept as a preset page and sent from it, and scene B
// recalled after asking (decision 056); then Show's limits held: a fader pushed past its range, and a feedback loop's
// send derived from its routes (decision 169); and its Stage, its channels, sends, effect and mix as heard, a send turned at
// its node (decision 200).
// SHOTS=<dir> keeps pictures.
//   node tools/livetrak/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeDevices } from '../fakes/devices.mjs';
import { keepNow } from '../setups/keep-now.mjs';
import { choose } from '../pick.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

// the L6max's model (decision 112), its three ports as Zoom's manual names them on macOS; what the app sends, by port
const L6MAX = [{ driver: 'zoom-livetrak-l6max' }];
const CONTROL = 'L6max Mixer Control Port';
const set = (parameter, value) => ({ kind: 'set', parameter, value });

const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, L6MAX);

  step('the devices view: one L6max found, by its Mixer Control Port');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/LiveTrak L6max/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 30000 });
  expect((await page.getByText(/LiveTrak L6max/).count()) >= 1, 'the L6max found');
  await page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click();
  await page.waitForTimeout(1500);
  await shot(page, '1-devices');

  step('its page: the mixer listening, nothing heard yet');
  const name = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
    for await (const [n] of dir.entries()) if (n.endsWith('.md')) return n.slice(0, -3);
  });
  // the mixer is a thing done with it, a page of its own under its Do (decision 091)
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~control/livetrak-mixer`);
  const mixer = page.locator('section.mixer');
  await mixer.getByText(/Listening: move a fader/).waitFor({ timeout: 10000 });

  step('read as it came over ZOOM L6 Editor’s port alone, as the editor was recorded asking: its firmware and three settings (decision 227)');
  const asked = await page.evaluate(() => window.__fakes.log.map((m) => [m.to, ...m.bytes]));
  expect(
    asked.length === 6 && asked.every((m) => m[0] === 'for L6 Editor Port') && asked[1].join() === ['for L6 Editor Port', 0xf0, 0x52, 0, 0, 0x2b, 0xf7].join(),
    `the identity request, the dump's and four pads': ${JSON.stringify(asked)}`,
  );
  await page.evaluate(() => (location.hash = location.hash.replace(/\/~.*$/, '') + '/~manage/menus'));
  const settings = page.getByRole('table', { name: /settings set on the device/ });
  const row = (text) => settings.getByRole('row').filter({ hasText: text });
  await row('Monitor Point').getByText(/^read/).waitFor({ timeout: 10000 });
  expect(/not known/.test(await row('Hall · Decay').innerText()), 'what its dump is not known to hold stands unknown');
  await shot(page, '1b-settings');
  await page.evaluate(() => (location.hash = location.hash.replace(/\/~.*$/, '') + '/~control/livetrak-mixer'));
  await mixer.getByText(/Listening: move a fader/).waitFor({ timeout: 10000 });

  step('CH 1 level and CH 4 mute moved on the mixer: followed');
  await page.evaluate(
    (ops) => ops.forEach((op) => window.__fakes.operate('zoom-livetrak-l6max', op)),
    [set('level-1', 100), set('mute-4', 127), set('pan-1', 40), set('efx-type', 30)],
  );
  await mixer.getByText(/Heard 4 of 94 controls/).waitFor({ timeout: 5000 });
  expect((await mixer.locator('.strip').nth(3).locator('.mute').textContent()).trim() === 'Muted', 'CH 4 muted');
  expect((await mixer.locator('.strip').nth(0).getAttribute('class')).includes('muted') === false, 'CH 1 not muted');
  expect((await mixer.locator('.strip').nth(0).textContent()).includes('L24'), 'CH 1 panned L24');
  expect((await mixer.locator('.foot').textContent()).includes('Effect: Hall'), 'the effect heard as Hall');
  const fader = await mixer.getByLabel('LEVEL CH 1', { exact: true }).inputValue();
  expect(fader === '100', `CH 1's fader at 100: ${fader}`);
  await shot(page, '2-heard');

  step('what it was heard set to kept as its history once it has stayed still 30 s, read in Manage › History (decisions 087, 147 and 151)');
  await page.waitForTimeout(31500);
  const kept = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('snapshots');
    const out = [];
    for await (const [n, h] of dir.entries()) if (n.endsWith('.md')) out.push(await (await h.getFile()).text());
    return out;
  });
  expect(kept.length === 2 && kept.every((k) => /\nparameters:/.test(k)), `its read and what was heard, each with its parameters: ${kept.length}`);
  // its history on Manage › History since decision 151
  await page.evaluate(() => (location.hash = location.hash.replace(/\/~.*$/, '') + '/~manage/history'));
  // (three of them read on its editor's port as it came, decision 227)
  await page.getByText(/Began with 0 slots and 3 parameters known/).waitFor({ timeout: 5000 });
  await shot(page, '2b-history');
  // its mixer, beside its Play page (decision 214)
  await page.evaluate(() => (location.hash = location.hash.replace(/\/~.*$/, '') + '/~control/livetrak-mixer'));
  await mixer.getByText(/Heard 4 of 94 controls/).waitFor({ timeout: 5000 });

  step('a scene switched on the mixer: Scene C, every control unknown again');
  await page.evaluate((op) => window.__fakes.operate('zoom-livetrak-l6max', op), set('scene', 2));
  await mixer.getByText('Scene C').waitFor({ timeout: 5000 });
  await mixer.getByText(/Listening: move a fader/).waitFor({ timeout: 5000 });
  await shot(page, '3-scene');

  step('another channel ignored until the channel is set to it');
  await page.evaluate(() => window.__fakes.operate('zoom-livetrak-l6max', { kind: 'channel', part: 'mixer', channel: 3 }));
  await page.evaluate((op) => window.__fakes.operate('zoom-livetrak-l6max', op), set('level-1', 10));
  await page.waitForTimeout(300);
  expect(!(await mixer.getByText(/Heard/).count()), 'a message on channel 3 ignored on channel 1');
  await mixer.getByLabel('The MIDI channel set in L6 Editor').selectOption('3');
  await page.evaluate((op) => window.__fakes.operate('zoom-livetrak-l6max', op), set('level-1', 10));
  await mixer.getByText(/Heard 1 of 94/).waitFor({ timeout: 5000 });

  const sentSince = (n) =>
    page.evaluate(
      ([k, control]) =>
        window.__fakes.log
          .filter((m) => m.to === control)
          .slice(k)
          .map((m) => [m.to, ...m.bytes]),
      [n, CONTROL],
    );
  const sent = await sentSince(0);
  expect(sent.length === 0, `nothing sent to the mixer while listening: ${JSON.stringify(sent)}`);

  step('CH 1 level, heard, set here: sent at once on the control port and channel 3');
  await mixer.getByLabel('LEVEL CH 1', { exact: true }).fill('100');
  await page.waitForTimeout(200);
  let out = await sentSince(0);
  expect(JSON.stringify(out) === JSON.stringify([[CONTROL, 0xb2, 81, 100]]), `CH 1's level sent: ${JSON.stringify(out)}`);

  step('CH 2 EQ hi, never heard, set here: a parameter, sent at once by default (decision 073)');
  await mixer.getByLabel('EQ HI LEVEL CH 2', { exact: true }).fill('90');
  await page.waitForTimeout(200);
  expect((await mixer.getByRole('alertdialog').count()) === 0, 'nothing asked');
  out = await sentSince(1);
  expect(JSON.stringify(out) === JSON.stringify([[CONTROL, 0xb2, 2, 90]]), `CH 2's EQ hi sent: ${JSON.stringify(out)}`);

  step('with the person asked before parameters (Settings → Acting on devices), CH 3 EQ hi held until yes');
  const allow = async (free) => {
    await page.goto(`http://localhost:${port}/#/settings`);
    await page.getByLabel('You: done at once, up to').selectOption(free);
    await page.waitForTimeout(100);
    await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~control/livetrak-mixer`);
    await mixer.getByLabel('EQ HI LEVEL CH 3', { exact: true }).waitFor({ timeout: 10000 });
  };
  await allow('toggle');
  await mixer.getByLabel('EQ HI LEVEL CH 3', { exact: true }).fill('80');
  await mixer.getByRole('alertdialog').waitFor({ timeout: 5000 });
  expect((await sentSince(2)).length === 0, 'nothing sent before the answer');
  await shot(page, '4-asked');
  await mixer.getByRole('alertdialog').getByRole('button', { name: 'Send', exact: true }).click();
  await page.waitForTimeout(200);
  out = await sentSince(2);
  expect(JSON.stringify(out) === JSON.stringify([[CONTROL, 0xb2, 3, 80]]), `CH 3's EQ hi sent once answered: ${JSON.stringify(out)}`);
  await allow('parameter');

  step('what is heard kept as a preset page, then sent from it');
  await mixer.getByLabel("The preset's name").fill('Podcast');
  await mixer.getByRole('button', { name: 'Keep 3 controls' }).click();
  await page.getByRole('button', { name: 'Send to LiveTrak L6max' }).waitFor({ timeout: 10000 });
  const preset = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('processors');
    return (await (await dir.getFileHandle('podcast.md')).getFile()).text();
  });
  expect(preset.includes('kind: layer') && preset.includes('mixer-preset') && preset.includes('.level-1": 100') && preset.includes('.eq-hi-2": 90'), `the preset page:\n${preset}`);
  await shot(page, '5-preset');
  await page.getByRole('button', { name: 'Send to LiveTrak L6max' }).click();
  await page.waitForTimeout(300);
  out = await sentSince(3);
  expect(
    JSON.stringify(out) ===
      JSON.stringify([
        [CONTROL, 0xb2, 2, 90],
        [CONTROL, 0xb2, 3, 80],
        [CONTROL, 0xb2, 81, 100],
      ]),
    `the preset sent in the map's order: ${JSON.stringify(out)}`,
  );
  await page
    .getByText(/^Sent Podcast to LiveTrak L6max: 3 controls/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 5000 });

  step('scene B recalled on the mixer: a parameter, at once by default (decision 073)');
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~control/livetrak-mixer`);
  await mixer.getByRole('button', { name: 'B', exact: true }).click();
  await mixer.getByText('Scene B').waitFor({ timeout: 5000 });
  out = await sentSince(6);
  expect(JSON.stringify(out) === JSON.stringify([[CONTROL, 0xc2, 1]]), `scene B recalled by Program Change 1: ${JSON.stringify(out)}`);
  await mixer.getByRole('button', { name: 'D', exact: true }).click();
  await mixer.getByText('Scene D').waitFor({ timeout: 5000 });
  out = await sentSince(7);
  expect(JSON.stringify(out) === JSON.stringify([[CONTROL, 0xc2, 3]]), `scene D recalled by the next Program Change, 3: ${JSON.stringify(out)}`);
  await mixer.getByRole('button', { name: 'B', exact: true }).click();
  await mixer.getByText('Scene B').waitFor({ timeout: 5000 });
  await shot(page, '6-scene-b');

  step("the presets listed on the device's page, one sent from there");
  await mixer.getByRole('list', { name: 'Mixer presets' }).getByText('Podcast').waitFor({ timeout: 5000 });
  const before = (await sentSince(0)).length;
  await mixer.getByRole('button', { name: 'Send Podcast' }).click();
  // nothing is heard since the recall: parameters all the same, sent at once; the toast says Undo can't set them back
  await page.waitForTimeout(300);
  out = await sentSince(before);
  expect(
    JSON.stringify(out) ===
      JSON.stringify([
        [CONTROL, 0xb2, 2, 90],
        [CONTROL, 0xb2, 3, 80],
        [CONTROL, 0xb2, 81, 100],
      ]),
    `the preset sent from the device's page: ${JSON.stringify(out)}`,
  );

  step("USB 1/2 lit on the mixer: the current setup says INPUT 7 is the computer's channels now, not its jack (decision 074)");
  await page.evaluate((op) => window.__fakes.operate('zoom-livetrak-l6max', op), set('usb-1-2', 127));
  await page.waitForTimeout(200);
  await page.goto(`http://localhost:${port}/#/setups/now/~settings/modes`);
  const known = page.getByRole('status').filter({ hasText: 'USB 1/2 in its place' });
  await known.waitFor({ timeout: 10000 });
  const words = await known.innerText();
  expect(/USB 1\/2 on, heard from it/.test(words), `the mode the mixer is known in: ${words}`);
  await shot(page, '7-mode-known');

  step('saved as Show, loading scene B then Podcast: asked once, the recall first, then the preset, undone by sending back what was known (decision 074)');
  await keepNow(page, port, 'Show');
  // its loads on Use › Settings since decision 152
  await page.evaluate(() => (location.hash = '#/setups/setups/show/~settings'));
  await page.getByLabel("LiveTrak L6max's slot to recall").selectOption({ label: 'SCENE B' });
  await page.getByText('recalls SCENE B').waitFor({ timeout: 5000 });
  await choose(page.getByLabel("LiveTrak L6max's preset"), 'Podcast');
  await page.getByText('recalls SCENE B, then sets 3 parameters').waitFor({ timeout: 5000 });
  const show = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('setups');
    return (await (await dir.getFileHandle('show.md')).getFile()).text();
  });
  expect(/loads:\n {2}- device: "\[\[devices\/livetrak-l6max\]\]"\n {4}slot: 1\n {4}preset: "\[\[processors\/podcast\]\]"/.test(show), `the load written:\n${show}`);
  const beforeLoad = (await sentSince(0)).length;
  await page.getByRole('button', { name: 'Load Show' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('LiveTrak L6max recalls SCENE B, then sets 3 parameters').waitFor({ timeout: 5000 });
  await dialog.getByRole('button', { name: 'Load', exact: true }).click();
  await page.getByText('Loaded Show.').first().waitFor({ timeout: 5000 });
  out = await sentSince(beforeLoad);
  expect(
    JSON.stringify(out) ===
      JSON.stringify([
        [CONTROL, 0xc2, 1],
        [CONTROL, 0xb2, 2, 90],
        [CONTROL, 0xb2, 3, 80],
        [CONTROL, 0xb2, 81, 100],
      ]),
    `the load sent: ${JSON.stringify(out)}`,
  );
  // the mixer's model holds what the load sent: the app's state and the device's agree (decision 112)
  const holds = await page.evaluate(() => window.__fakes.state('zoom-livetrak-l6max').values);
  expect(
    holds.scene?.value === 1 && holds['level-1']?.value === 100 && holds['eq-hi-2']?.value === 90 && holds['eq-hi-3']?.value === 80 && !holds['usb-1-2'],
    `the mixer holds scene B and the preset, USB 1/2 forgotten by the recall: ${JSON.stringify(holds)}`,
  );
  const beforeUndo = (await sentSince(0)).length;
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(500);
  out = await sentSince(beforeUndo);
  expect(
    out.some((m) => m[1] === 0xb2 && m[2] === 113 && m[3] === 127),
    `the undo sends back USB 1/2 as heard: ${JSON.stringify(out)}`,
  );
  await shot(page, '8-loaded');

  step("a limit on Show's Settings › Ranges, CH 2's level at most 80, held once switched on: the fader pushed past it comes back (decision 169)");
  await page.evaluate(() => (location.hash = '#/setups/setups/show/~settings/ranges'));
  const form = page.locator('form.add');
  await choose(form.getByLabel('The device a range is kept on'), 'LiveTrak L6max');
  await form.getByLabel('The parameter kept in range').selectOption({ label: 'LEVEL CH 2' });
  await form.getByLabel('Its highest value').fill('80');
  await form.getByLabel('How the range acts').selectOption('limit');
  await form.getByRole('button', { name: 'Keep in range' }).click();
  await page.getByRole('table', { name: "Show's ranges" }).getByText('LEVEL CH 2').waitFor({ timeout: 5000 });
  await page.getByLabel('Hold its limits while the app runs on it').check();
  await page.getByRole('table', { name: "Show's ranges" }).getByText('· held').waitFor({ timeout: 5000 });
  const beforePush = (await sentSince(0)).length;
  await page.evaluate((op) => window.__fakes.operate('zoom-livetrak-l6max', op), set('level-2', 120));
  await page.getByText('Show holds LiveTrak L6max’s LEVEL CH 2 at 80.').first().waitFor({ timeout: 5000 });
  out = await sentSince(beforePush);
  const level2 = await page.evaluate(() => window.__fakes.state('zoom-livetrak-l6max').values['level-2']?.value);
  expect(out.length === 1 && out[0][3] === 80 && level2 === 80, `the edge sent back once, the mixer at 80: ${JSON.stringify(out)}, ${level2}`);
  await shot(page, '9-limit-held');

  step('pushed again and again within a second: corrections at most ten a second, one notice counted');
  const beforeMany = (await sentSince(0)).length;
  for (const v of [100, 110, 127, 90, 120]) await page.evaluate((op) => window.__fakes.operate('zoom-livetrak-l6max', op), set('level-2', v));
  await page.waitForTimeout(400);
  out = await sentSince(beforeMany);
  expect(out.length >= 1 && out.length <= 5 && out.every((m) => m[3] === 80), `paced corrections, each 80: ${JSON.stringify(out)}`);
  expect((await page.evaluate(() => window.__fakes.state('zoom-livetrak-l6max').values['level-2']?.value)) === 80, 'the mixer held at 80');

  step("its notice's Switch off for now: pushed past, nothing sent back, until switched on again");
  await page.getByRole('button', { name: 'Switch off for now' }).first().click();
  await page.getByRole('table', { name: "Show's ranges" }).getByText('· off for now').waitFor({ timeout: 5000 });
  const beforeOff = (await sentSince(0)).length;
  await page.evaluate((op) => window.__fakes.operate('zoom-livetrak-l6max', op), set('level-2', 110));
  await page.waitForTimeout(400);
  out = await sentSince(beforeOff);
  expect(out.length === 0, `nothing sent while off: ${JSON.stringify(out)}`);
  await page.getByRole('button', { name: 'Hold them again' }).click();
  await page.getByRole('table', { name: "Show's ranges" }).getByText('· held').waitFor({ timeout: 5000 });
  await shot(page, '10-limit-off-for-now');

  step("a feedback loop in Show's routes, AUX SEND 1 through this computer back into INPUT 3: CH 3's send to AUX 1 held at 0, derived");
  await page.evaluate(() => (location.hash = '#/setups/setups/show/~cables'));
  const routes = page.locator('form.add');
  const route = async (from, out, to, into) => {
    await routes.getByLabel('What the cable carries').selectOption('audio');
    await choose(routes.getByLabel('Cable from'), from);
    if (out) await routes.getByLabel('Its output').selectOption({ label: out });
    await choose(routes.getByLabel('Cable to'), to);
    if (into) await routes.getByLabel('Its input').selectOption({ label: into });
    await routes.getByRole('button', { name: 'Add a cable' }).click();
    await page.waitForTimeout(500);
  };
  await route('LiveTrak L6max', 'AUX SEND 1', 'this computer', undefined);
  await route('this computer', undefined, 'LiveTrak L6max', 'INPUT 3');
  await page.evaluate(() => (location.hash = '#/setups/setups/show/~settings/ranges'));
  const ranges = page.getByRole('table', { name: "Show's ranges" });
  await ranges.getByText('from its cables').waitFor({ timeout: 5000 });
  const beforeLoop = (await sentSince(0)).length;
  await page.evaluate((op) => window.__fakes.operate('zoom-livetrak-l6max', op), set('aux-1-3', 100));
  await page
    .getByText(/Show holds LiveTrak L6max’s .* at 0/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 5000 });
  out = await sentSince(beforeLoop);
  const send = await page.evaluate(() => window.__fakes.state('zoom-livetrak-l6max').values['aux-1-3']?.value);
  // CH 3's send to AUX 1 is CC 51; CH 2's level, left past 80 while off, is brought back with it as the mixer is heard again
  expect(out.some((m) => m[2] === 51 && m[3] === 0) && send === 0, `the loop's send held at 0: ${JSON.stringify(out)}, ${send}`);
  await shot(page, '11-feedback-held');

  step('its Play page: its channels as heard, its AUX and SUB MIX out by their jacks, its EFX by its type back into the master (cell-universe#442)');
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~control/play`);
  const graph = page.getByRole('region', { name: 'Its inside' });
  await graph.waitFor({ timeout: 15000 });
  await graph.getByRole('group', { name: 'How it is drawn' }).getByRole('button', { name: 'Net' }).click();
  const flow = graph.locator('[data-stage-graph]');
  const said = async (id) => (await flow.locator(`[data-node="${id}"]`).innerText()).replace(/\s+/g, ' ');
  await flow.locator('[data-node="mixer"]').waitFor({ timeout: 10000 });
  await page.evaluate(
    (ops) => ops.forEach((op) => window.__fakes.operate('zoom-livetrak-l6max', op)),
    [set('level-1', 100), set('mute-4', 127), set('efx-1', 90), set('efx-type', 90), set('usb-1-2', 127)],
  );
  await page.waitForTimeout(600);
  const cell = (row, column) => flow.locator(`[data-node="mixer"] [data-row="${row}"] [data-cell="${column}"]`);
  const told = {
    level: await cell('ch-1', 'level').locator('.bar').getAttribute('aria-label'),
    mute: await cell('ch-4', 'mute').innerText(),
    unread: await cell('ch-5', 'level').innerText(),
  };
  expect(/Level \d+%/.test(told.level) && told.mute === 'on' && told.unread === '–', `its strips: ${JSON.stringify(told)}`);
  const into = async (id) => flow.locator(`[data-wire^="${id}"]`).count();
  expect(
    (await into('mixer/aux-1>out:aux-1')) === 1 && (await into('mixer/sub-mix>sub-out')) === 1 && (await into('sub-out/out>out:sub-out')) === 1,
    'its sends out by their jacks',
  );
  expect(/EFX Delay/.test(await said('efx')), `its EFX by its type: ${await said('efx')}`);
  const dim = (id) => flow.locator(`[data-wire^="${id}"]`).evaluate((g) => g.classList.contains('unheard'));
  expect((await dim('in:input-7/')) && !(await dim('in:usb/usb/audio/1-2')) && (await dim('in:usb/usb/audio/3-4')), 'the computer heard in INPUT 7’s place, not in INPUT 8’s');
  await shot(page, '12-flow');
  await page.getByRole('group', { name: 'How it is drawn' }).getByRole('button', { name: 'Grid' }).click();
  const grid = page.locator('[data-stage-grid]');
  const dimmed = (l, i) =>
    grid
      .locator(`[data-line="${l}"] [data-node^="ch-"] .row`)
      .nth(i)
      .evaluate((x) => Number(getComputedStyle(x).opacity) < 1);
  await grid.locator('[data-line="CH 7"]').waitFor({ timeout: 5000 });
  expect((await dimmed('CH 7', 0)) && !(await dimmed('CH 7', 1)) && !(await dimmed('CH 8', 0)) && (await dimmed('CH 8', 1)), 'its grid: the same on the lines of CH 7 and CH 8');
  await page.getByRole('group', { name: 'How it is drawn' }).getByRole('button', { name: 'Rack' }).click();
  const rack = page.locator('[data-stage-rack]');
  await rack.locator('[data-column="CH 1"]').getByRole('slider').first().waitFor({ timeout: 5000 });
  expect((await rack.locator('.band[data-node="efx"]').count()) === 1, 'its rack: a column a channel, its EFX across them');
  await shot(page, '12-rack');
  await page.getByRole('group', { name: 'How it is drawn' }).getByRole('button', { name: 'Net' }).click();
  await flow.locator('[data-node="mixer"]').waitFor({ timeout: 5000 });

  step('what only its menus set stands where it acts, said and not turned (decision 227)');
  await flow.locator('[data-node="monitor-point"] .title').first().click();
  const point = page.locator('[data-node-face="monitor-point"]');
  await point.getByText('Pre Master Fader + Comp', { exact: true }).waitFor({ timeout: 5000 });
  expect((await point.getByRole('slider').count()) === 0, 'Monitor Point has nothing to turn');
  await shot(page, '12-monitor-point');
  await flow.locator('[data-node="pads"] .title').first().click();
  await page.locator('[data-node-face^="pads"]').waitFor({ timeout: 5000 });
  await shot(page, '12-pads');

  step('a send turned under AUX 2, sent as its CC and nothing else');
  await flow.locator('[data-node="mixer"] [data-row="aux-2"] button').click();
  const knob = page.locator('[data-node-face="mixer/aux-2"]').getByRole('slider', { name: 'CH 2' });
  await knob.waitFor({ timeout: 5000 });
  const beforeSend = (await sentSince(0)).length;
  await knob.focus();
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(400);
  out = await sentSince(beforeSend);
  expect(out.length === 1 && out[0][1] === 0xb2 && out[0][2] === 58, `CH 2's send to AUX 2 is CC 58 on channel 3: ${JSON.stringify(out)}`);
  await shot(page, '13-aux-2');

  step('the preset’s page as a layer, its values at its device’s address (decision 210): listed, shown and sent as before');
  await page.evaluate(async (device) => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('processors');
    const w = await (await dir.getFileHandle('podcast.md')).createWritable();
    const at = (id, v) => `  "[[devices/${device}]].${id}": ${v}`;
    await w.write(
      ['---', 'kind: layer', 'title: Podcast', 'tags: [mixer-preset, zoom-livetrak-l6max]', 'set:', at('level-1', 100), at('eq-hi-2', 90), at('eq-hi-3', 80), '---', ''].join('\n'),
    );
    await w.close();
  }, name);
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~control/livetrak-mixer`);
  await page.reload();
  const listed = mixer.getByRole('list', { name: 'Mixer presets' }).getByRole('button', { name: 'Podcast', exact: true });
  await listed.waitFor({ timeout: 15000 });
  await listed.click();
  await page.getByText("3 of the L6max's controls").waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: 'Send to LiveTrak L6max' }).waitFor({ timeout: 10000 });
  const beforeLayer = (await sentSince(0)).length;
  await page.getByRole('button', { name: 'Send to LiveTrak L6max' }).click();
  await page.waitForTimeout(500);
  out = await sentSince(beforeLayer);
  expect(
    JSON.stringify(out.slice(-3)) ===
      JSON.stringify([
        [CONTROL, 0xb2, 2, 90],
        [CONTROL, 0xb2, 3, 80],
        [CONTROL, 0xb2, 81, 100],
      ]),
    `the layer sent: ${JSON.stringify(out)}`,
  );
  await shot(page, '14-layer');
  await page.close();

  step('an L6, the foundation: its six strips by its own map, and nearly all of its settings read (decision 227)');
  const small = await (await browser.newContext({ viewport: { width: 1440, height: 1100 } })).newPage();
  small.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await small.addInitScript(fakeDevices, [{ driver: 'zoom-livetrak-l6' }]);
  await small.goto(`http://localhost:${port}/#/devices`);
  await small.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click({ timeout: 30000 });
  await small.waitForTimeout(1500);
  await small.goto(`http://localhost:${port}/#/devices/devices/livetrak-l6/~manage/menus`);
  await small.getByRole('row').filter({ hasText: 'Hall · Decay' }).getByText(/^read/).waitFor({ timeout: 10000 });
  await shot(small, '15-l6-settings');
  await small.goto(`http://localhost:${port}/#/devices/devices/livetrak-l6/~control/livetrak-mixer`);
  const six = small.locator('section.mixer');
  await six.getByText(/Listening: move a fader/).waitFor({ timeout: 10000 });
  await small.evaluate((op) => window.__fakes.operate('zoom-livetrak-l6', op), set('level-1', 100));
  await six.getByText(/Heard 1 of 66 controls/).waitFor({ timeout: 5000 });
  expect((await six.locator('.strip').count()) === 6, 'six strips');
  await six.getByLabel('LEVEL CH 2', { exact: true }).fill('90');
  await small.waitForTimeout(200);
  const last = await small.evaluate(() => window.__fakes.log.at(-1));
  expect(last.to === 'L6 Mixer Control Port' && last.bytes.join() === '176,84,90', `the L6's own LEVEL CC: ${JSON.stringify(last)}`);
  await shot(small, '16-l6-mixer');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('✓ the L6max end to end');
