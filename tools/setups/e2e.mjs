// Setups end to end (decision 048), run by hand, not by verify: it needs Chromium and takes about 25 s. Web MIDI is
// stubbed with the Circuit Tracks' model and the audio devices with the soundcard's as a "Scarlett 2i2 USB" whose input
// sounds while the Circuit Tracks sounds on its outputs and their cable is in (tools/fakes/devices.mjs, decision 112). Both are
// added as pages; the current setup is checked and saved; on its page's Cables (decision 156) a route from the
// Circuit Tracks to the Scarlett is declared from the free jacks offered and checked, then checked again with the cable
// pulled, and the failure is narrowed in words; its Devices and Settings are read, its Overview as its Grid and a device in it. SHOTS=<dir> keeps pictures.
//   node tools/setups/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeDevices, SCARLETT } from '../fakes/devices.mjs';
import { keepNow } from './keep-now.mjs';
import { choose, pickKey } from '../pick.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  const graph = page.locator('.net-graph').first();
  if (await graph.count()) await graph.screenshot({ path: `${process.env.SHOTS}/${name}-graph.png` });
};
const expect = (ok, what) => ok || fail.push(what);
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  // the Circuit Tracks' model and a Scarlett hearing it while their cable is in (decision 112)
  await page.addInitScript(fakeDevices, [{ driver: 'circuit-tracks' }, SCARLETT]);

  step('the devices view: the Circuit Tracks on MIDI and the Scarlett on audio, both added');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.locator('article.cell-ui-fold.fresh').filter({ hasText: 'Circuit Tracks' }).first().waitFor({ timeout: 30000 });
  await page.locator('article.cell-ui-fold.fresh').filter({ hasText: 'Circuit Tracks' }).getByRole('button', { name: /^Add/ }).click();
  await page.waitForTimeout(800);
  // the Scarlett, which no driver of its own claims, is this computer's: kept from its Edit › Audio (decision 167)
  await page.goto(`http://localhost:${port}/#/devices/computer/~manage/audio`);
  await page.getByRole('list', { name: 'Its interfaces' }).getByRole('listitem').filter({ hasText: 'Scarlett 2i2 USB' }).getByRole('button', { name: 'Keep a page' }).click();
  await page.waitForTimeout(800);

  step('the setups as a table, the current setup first; its page in tiers like any, its USB wires checked');
  await page.goto(`http://localhost:${port}/#/setups`);
  const first = page.locator('table tbody tr').first();
  await first.waitFor({ timeout: 10000 });
  expect(/Plugged in now/.test(await first.innerText()), `the current setup first: ${await first.innerText()}`);
  await shot(page, '0-setups');
  await page.goto(`http://localhost:${port}/#/setups/now`);
  const nowTiers = await page.locator('nav.parts a').evaluateAll((as) => as.map((a) => a.getAttribute('aria-label') ?? a.textContent.trim()));
  expect(nowTiers.join('|') === 'Overview|Devices|Cables|Settings', `the current setup's tiers: ${nowTiers.join(' | ')}`);
  await page.getByRole('button', { name: 'Check all' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Check all' }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('Checking…'), null, { timeout: 15000 });
  await page.goto(`http://localhost:${port}/#/setups/now/~routes`); // (its address before decision 208, led to Cables)
  await page.locator('[data-wire]').first().waitFor({ timeout: 10000 });
  const usb = await page.locator('[data-wire]').evaluateAll((xs) => xs.map((x) => `${x.dataset.state} ${x.dataset.wire}`));
  // a device's USB cable one row (decision 152), heard where the probe got both its MIDI wires through
  expect(
    usb.some((t) => /^heard usb:.*circuit/i.test(t)),
    `the Circuit Tracks' USB cable heard by the probe: ${usb.join(' | ')}`,
  );
  // the Scarlett is the computer's own interface (cell-universe#80): no USB wires of its own, its jacks the computer's
  expect(!usb.some((t) => /^\S+ usb:.*scarlett/i.test(t)), `no USB wires for the Scarlett: ${usb.join(' | ')}`);
  await page.goto(`http://localhost:${port}/#/setups/now`);
  await page.locator('.svelte-flow__node[data-id="computer"] .row').first().waitFor({ timeout: 10000 });
  const ports = await page.locator('.svelte-flow__node[data-id="computer"] .row').allInnerTexts();
  expect(ports.includes('Scarlett 2i2 USB inputs') && ports.includes('USB · Circuit Tracks'), `the Scarlett's inputs among the computer's rows: ${ports.join(' | ')}`);
  await shot(page, '1-current');

  step('saved as Studio: its page in tiers, the graph and a card a table its Overview');
  await keepNow(page, port, 'Studio');
  await page.locator('.svelte-flow__node').first().waitFor({ timeout: 10000 });
  const tiers = await page.locator('nav.parts a').evaluateAll((as) => as.map((a) => a.getAttribute('aria-label') ?? a.textContent.trim()));
  expect(tiers.join('|') === 'Overview|Devices|Cables|Settings', `its tiers (decision 156): ${tiers.join(' | ')}`);
  const tier = async (t) => {
    await page.evaluate((t) => (location.hash = `#/setups/setups/studio/~${t}`), t);
    await page.waitForTimeout(400);
  };

  step('its Overview as its Grid: a device a row, the Circuit Tracks unfolded onto its routes and settings');
  await page.getByRole('button', { name: 'Grid' }).click();
  await page.locator('.device article.cell-ui-fold').first().waitFor({ timeout: 5000 });
  const rowsShown = await page.locator('.device article.cell-ui-fold .t').allInnerTexts();
  expect(rowsShown.length === 2 && rowsShown.includes('Circuit Tracks') && rowsShown.includes('Scarlett 2i2 USB'), `a row a device: ${rowsShown.join(' | ')}`);
  expect((await page.locator('.svelte-flow__node').count()) === 0, 'no graph while the Table is shown');
  await page.locator('.device[data-device="devices/circuit-tracks"] button.toggle').click();
  const details = await page.locator('.device[data-device="devices/circuit-tracks"] .details').innerText();
  expect(/cables/i.test(details) && /USB/.test(details) && /settings/i.test(details), `its routes and settings unfolded: ${details}`);
  await shot(page, '1a-table');
  // kept for the setup across a visit
  await page.reload();
  await page.locator('.device article.cell-ui-fold').first().waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Net' }).click();
  await page.locator('.svelte-flow__node').first().waitFor({ timeout: 10000 });

  step('Devices › the Circuit Tracks: its routes and settings in the setup, its own page a link');
  await tier('devices/devices/circuit-tracks');
  await page.locator('.tier .who').waitFor({ timeout: 5000 });
  const crumbs = await page.locator('header').first().innerText();
  expect(/Circuit Tracks/.test(await page.locator('.tier .who').innerText()), 'the device named at its head');
  expect((await page.locator('.tier table').count()) >= 1, `its routes as a table: ${crumbs}`);
  // the tree: the setup's Devices, Cables and Settings, a device in it a row, chosen
  const kids = await page
    .locator('.treeview [role=treeitem]')
    .evaluateAll((rs) => rs.map((r) => `${r.dataset.id}${r.getAttribute('aria-selected') === 'true' ? '*' : ''}`).filter((id) => id.includes('setups/studio')));
  const tiersInTree = ['devices', 'cables', 'settings'].every((t) => kids.some((k) => k.endsWith(`setups/studio/${t}`)));
  expect(tiersInTree && kids.some((k) => k.endsWith('/devices/devices/circuit-tracks*')), `its tiers in the tree, the device chosen: ${kids.join(' | ')}`);

  // decision 152's addresses go where they went
  await tier('manage/devices');
  expect(/~devices$/.test(page.url()), `manage/devices redirected: ${page.url()}`);

  step('Devices: both devices in it and here');
  await tier('devices');
  const devs = await page.locator('table tbody tr:not(.group)').allInnerTexts();
  expect(devs.length === 2 && devs.every((d) => /in it, here/.test(d)), `the Circuit Tracks and the Scarlett in it and here: ${devs.join(' | ')}`);
  await shot(page, '1b-devices');

  step("Settings: a row for each of the Circuit Tracks' synths and its project (decision 153), loading nothing yet");
  await tier('settings');
  const loads = await page.locator('table').first().locator('tbody tr:not(.group)').allInnerTexts();
  expect(loads.length === 3 && loads.every((l) => /Circuit Tracks/.test(l) && /loads nothing/.test(l)), `a row a synth and the project: ${loads.join(' | ')}`);
  await shot(page, '1c-settings');

  step('Cables: a route from the Circuit Tracks to the Scarlett declared from the jacks offered');
  await tier('cables');
  await choose(page.locator('form.add [aria-label="Cable from"]'), 'Circuit Tracks');
  await choose(page.locator('form.add [aria-label="Cable to"]'), 'Scarlett 2i2 USB');
  const offered = await page.locator('form.add select[aria-label="Its input"] option').allInnerTexts();
  expect(offered.join('|') === 'Inputs', `the Scarlett's free inputs offered: ${offered.join(' | ')}`);
  await page.getByRole('button', { name: 'Add a cable' }).click();
  const routeRow = (key) => page.locator('table tbody tr').filter({ has: page.locator(`[data-wire="${key}"]`) });
  const CABLE = 'audio:cable:devices/circuit-tracks>computer:outputs.audio.out>devices/scarlett-2i2-usb#inputs.audio.in';
  const route = routeRow(CABLE);
  await route.waitFor({ timeout: 10000 });
  const stateOfRow = (key) => page.locator(`[data-wire="${key}"]`).getAttribute('data-state');
  expect((await stateOfRow(CABLE)) === 'declared', `the route declared: ${await stateOfRow(CABLE)}`);
  const offeredAfter = await page.locator('form.add select[aria-label="Its input"] option').allInnerTexts();
  expect(offeredAfter.join('|') === 'no free input', `the Scarlett's inputs taken: ${offeredAfter.join(' | ')}`);

  step('the route checked: a drum played, heard at the Scarlett');
  await route.getByRole('button', { name: 'Play and listen' }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('Checking…'), null, { timeout: 15000 });
  expect((await stateOfRow(CABLE)) === 'heard', `the route heard: ${await route.innerText()}`);
  const notes = await page.evaluate(() => window.__sent.filter((b) => (b[0] & 0xf0) === 0x90 && b[0] === 0x99 && b[1] === 60).length);
  expect(notes >= 1, `Drum 1 played on channel 10: ${notes} notes`);
  await shot(page, '2-checked');

  step('the graph: two nodes, the computer once, a USB cable one line, the route solid and still while nothing passes (cell-universe#282)');
  await page.evaluate(() => (location.hash = '#/setups/setups/studio'));
  await page.locator('.svelte-flow__node').first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(400);
  const nodes = await page.locator('.svelte-flow__node').count();
  expect(nodes === 2, `two nodes, the computer once and the Circuit Tracks: ${nodes}`);
  // the USB cable's two wires drawn as one line; each route a line of its own
  const drawn = () => page.locator('g.wire').count();
  expect((await drawn()) === 2, `a line for the USB cable and one for the route: ${await drawn()} drawn`);
  const cable = page.locator(`g.wire[data-wire="${CABLE}"]`);
  expect(
    await cable.evaluate((g) => g.dataset.state === 'verified' && !g.classList.contains('lit') && !g.querySelector('animateMotion')),
    'the route drawn verified, dim while idle',
  );

  step("the graph's jacks: the Circuit Tracks' outputs anchor the route, a USB cable chosen as one");
  const ctNode = page.locator('.svelte-flow__node[data-id="devices/circuit-tracks"]');
  const rows = await ctNode.locator('.row').allInnerTexts();
  expect(
    ['Inputs 1 and 2', 'Outputs L/Mono and R', 'Headphones', 'MIDI Thru', 'Sync'].every((r) => rows.includes(r)),
    `its jacks as rows: ${rows.join(' | ')}`,
  );
  const anchored = await cable.evaluate((g) => !!g.closest('.svelte-flow__edge'));
  expect(anchored, 'the route drawn between its jacks');
  const usbWire = page.locator('g.wire[data-wire="usb:devices/circuit-tracks"]');
  expect(!(await usbWire.locator('path').first().getAttribute('marker-end')), 'the USB cable drawn with no arrow: both ways');
  await usbWire.locator('path').first().dispatchEvent('click');
  await page.waitForTimeout(200);
  expect(await usbWire.evaluate((g) => g.classList.contains('chosen')), 'the USB cable chosen');
  await shot(page, '2b-jacks');

  step('the cable pulled: checked again on Routes, the failure in words');
  await page.evaluate(() => window.__fakes.plug('soundcard', 'circuit-tracks', false));
  await tier('cables');
  await route.getByRole('button', { name: 'Play and listen' }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('Checking…'), null, { timeout: 15000 });
  const said = await page.locator(`[data-finding="${CABLE}"]`).innerText();
  expect((await stateOfRow(CABLE)) === 'failed', `the route failed: ${said}`);
  expect(said.includes('Circuit Tracks answers MIDI and was played, but no sound from Circuit Tracks reached Scarlett 2i2 USB'), `the finding: ${said}`);
  expect(said.includes("Circuit Tracks' output, its level, or Scarlett 2i2 USB's input"), `narrowed to the one wire into the computer's Scarlett: ${said}`);
  const usbRow = await routeRow('usb:devices/circuit-tracks').innerText();
  expect(/USB/.test(usbRow) && /MIDI both ways/.test(usbRow), `the Circuit Tracks' USB cable one row: ${usbRow}`);
  await shot(page, '3-routes');
  await page.evaluate(() => (location.hash = '#/setups/setups/studio'));
  await cable.waitFor({ state: 'attached', timeout: 10000 });
  await page.waitForTimeout(300);
  expect(await cable.evaluate((g) => g.dataset.state === 'failed'), 'the route drawn failed');
  await shot(page, '3-failed');

  step("a route drawn from the Circuit Tracks' headphones to the Scarlett's inputs: added at once, its jacks named");
  await ctNode.locator('.svelte-flow__handle[data-handleid="out headphones.audio.out"]').click();
  await page.locator('.svelte-flow__node[data-id="computer"] .svelte-flow__handle[data-handleid="in devices/scarlett-2i2-usb#inputs.audio.in"]').click();
  for (let i = 0; i < 50 && (await drawn()) < 3; i++) await page.waitForTimeout(100);
  expect((await drawn()) === 3, `the drawn route drawn: ${await drawn()} lines`);
  const PHONES = 'audio:cable:devices/circuit-tracks>computer:headphones.audio.out>devices/scarlett-2i2-usb#inputs.audio.in';

  step('the places kept on the page, then back to columns');
  // the route's row below scrolled the page: the graph brought back before its node is dragged
  await page.locator('.net-graph').first().scrollIntoViewIfNeeded();
  const box = await ctNode.locator('header').boundingBox();
  await page.mouse.move(box.x + box.width - 30, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 30, box.y - 120, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Keep these places' }).click();
  await page.getByRole('button', { name: 'Back to columns' }).waitFor({ timeout: 10000 });
  const studio = () =>
    page.evaluate(async () => {
      // read again while the app is writing it: OPFS refuses a file mid-write (NotReadableError)
      for (let i = 0; ; i++)
        try {
          const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('setups');
          return await (await (await dir.getFileHandle('studio.md')).getFile()).text();
        } catch (e) {
          if (i > 20) throw e;
          await new Promise((r) => setTimeout(r, 50));
        }
    });
  const kept = await studio();
  expect(kept.includes('places:') && kept.includes('node: computer'), `the places kept:\n${kept}`);
  await shot(page, '4-kept');
  await page.getByRole('button', { name: 'Back to columns' }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('Back to columns'), null, { timeout: 10000 });
  expect(!(await studio()).includes('places:'), 'the places forgotten');

  step("Settings › Modes: the Circuit Tracks' MIDI Thru used as a duplicate of its Out, written on the page");
  await tier('settings/modes');
  await page.getByLabel("Circuit Tracks's MIDI Thru used as").selectOption('duplicate');
  for (let t = Date.now(); !(await studio()).includes('mode: duplicate');) {
    if (Date.now() - t > 10000) throw new Error('the mode never written');
    await page.waitForTimeout(100);
  }
  const moded = await studio();
  expect(moded.includes('jack: midi-thru') && moded.includes('device: "[[devices/circuit-tracks]]"'), `the mode written:\n${moded}`);

  step("the headphones route takes its left channel into both of the Scarlett's inputs: written on its plug, said on the wire (cell-universe#204)");
  await tier('cables');
  const phones = routeRow(PHONES);
  await phones.waitFor({ timeout: 10000 });
  await phones.getByLabel('Which channels it takes').selectOption({ label: 'L → L R, the same on each' });
  for (let t = Date.now(); !(await studio()).includes('#headphones]]/1');) {
    if (Date.now() - t > 10000) throw new Error('the channels never written');
    await page.waitForTimeout(100);
  }
  const chosen = await studio();
  expect(
    /from: \["\[\[devices\/circuit-tracks#outputs\]\]", "\[\[devices\/circuit-tracks#headphones\]\]\/1"\]\s+to: "\[\[devices\/scarlett-2i2-usb#inputs\]\]"/.test(chosen),
    `the two cables into one socket written as one, a splitter, the left channel on its plug (decision 209):\n${chosen}`,
  );
  expect((await page.locator('[data-splitter]').count()) === 2, 'both ways through the splitter say so');
  const left = await routeRow(`${PHONES}:1>*`).innerText();
  expect(left.includes('Headphones'), `its jack said by its label: ${left}`);
  await page.evaluate(() => (location.hash = '#/setups/setups/studio'));
  await page.locator('.svelte-flow__edge-label', { hasText: 'L → L R' }).first().waitFor({ timeout: 10000 });
  await shot(page, '5-channels');

  const text = await studio();
  expect(text.includes('kind: setup') && text.includes('cables:') && !text.includes('routes:'), `the page as written:\n${text}`);
  console.log(text);

  step('a layer on Studio (decision 168): what is plugged in kept as Phones, Studio chosen as its base, its routes from Studio');
  const phonesPage = () =>
    page.evaluate(async () => {
      for (let i = 0; ; i++)
        try {
          const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('setups');
          return await (await (await dir.getFileHandle('phones.md')).getFile()).text();
        } catch (e) {
          if (i > 20) throw e;
          await new Promise((r) => setTimeout(r, 50));
        }
    });
  const written = async (what, test) => {
    for (let t = Date.now(); !test(await phonesPage());) {
      if (Date.now() - t > 10000) throw new Error(`${what} never written:\n${await phonesPage()}`);
      await page.waitForTimeout(100);
    }
  };
  await keepNow(page, port, 'Phones');
  await choose(page.getByLabel('The setup Phones is a layer on'), 'Studio');
  await written('its base', (t) => t.includes('layers: ["[[setups/studio]]"]'));
  await page.evaluate(() => (location.hash = '#/setups/setups/phones/~cables'));
  await page.locator('a.from', { hasText: 'from Studio' }).first().waitFor({ timeout: 10000 });
  expect((await page.locator('a.from', { hasText: 'from Studio' }).count()) >= 2, "Studio's routes said to come from it");
  await shot(page, '6-layer-routes');

  step('a route that must not be heard, on Devices: written as `absent`');
  await page.evaluate(() => (location.hash = '#/setups/setups/phones/~devices'));
  const absent = page.getByRole('region', { name: 'What must be absent' });
  await choose(absent.getByLabel('Cable that must not be heard, from'), 'Circuit Tracks');
  await choose(absent.getByLabel('Cable that must not be heard, to'), 'Circuit Tracks');
  await absent.getByRole('button', { name: 'Must not be heard', exact: true }).click();
  await written('its absence', (t) => t.includes('absent:') && t.includes('signal: audio'));
  await absent.getByText('not heard').first().waitFor({ timeout: 5000 });
  await shot(page, '7-absent');

  step('a range on Settings › Ranges (#234): a parameter of the Circuit Tracks kept at most 0, written as `ranges`');
  await page.evaluate(() => (location.hash = '#/setups/setups/phones/~settings/ranges'));
  await choose(page.getByLabel('The device a range is kept on'), 'Circuit Tracks');
  await page.getByLabel('The parameter kept in range').selectOption({ index: 1 });
  await page.getByLabel('Its highest value').fill('0');
  await page.getByRole('button', { name: 'Keep in range' }).click();
  await written('its range', (t) => t.includes('ranges:') && t.includes('max: 0') && t.includes('act: warn'));
  await page.getByRole('table', { name: "Phones's ranges" }).waitFor({ timeout: 5000 });
  await shot(page, '8-ranges');

  step('a setup written as layers (decision 210): Phones, a preset’s layer and its own values, folded; loaded, the value sent; the setup under it changed in place');
  const layersPage = () =>
    page.evaluate(async () => {
      const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('setups');
      // (read as it is being written: nothing yet, read again)
      return await (await (await dir.getFileHandle('evening.md')).getFile()).text().catch(() => '');
    });
  await page.evaluate(async () => {
    const library = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const write = async (path, text) => {
      const [folder, name] = path.split('/');
      const w = await (await (await library.getDirectoryHandle(folder, { create: true })).getFileHandle(name, { create: true })).createWritable();
      await w.write(text);
      await w.close();
    };
    await write(
      'layers/wide.md',
      '---\nkind: layer\ntitle: Wide\nset:\n  "[[devices/circuit-tracks]].synth1.macro1.position": 90\n  "[[devices/circuit-tracks]].synth1.macro2.position": 10\n---\n',
    );
    await write(
      'setups/evening.md',
      '---\nkind: setup\ntitle: Evening\ndevices: []\ncables: []\nlayers: ["[[setups/phones]]", "[[layers/wide]]"]\nset:\n  "[[devices/circuit-tracks]].synth1.macro2.position": 20\n---\n',
    );
  });
  await page.goto(`http://localhost:${port}/#/setups/setups/evening`);
  await page.reload();
  const changesIn = page.locator('section[aria-label="What it changes"]');
  await changesIn.locator('[data-layer-change]').first().waitFor({ timeout: 20000 });
  const layerSays = (await changesIn.locator('[data-layer-change]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  expect(
    layerSays.length === 2 && /Synth 1.*macro 1.* 90$/i.test(layerSays[0]) && /Synth 1.*macro 2.* 20$/i.test(layerSays[1]),
    `what Evening sets, its own over the layer's: ${JSON.stringify(layerSays)}`,
  );
  const under = await page.locator('p.base').innerText();
  expect(/Studio/.test(under) && /Phones/.test(under) && /Wide/.test(under), `what stands under Evening: ${under}`);
  await shot(page, '8-layers');
  await page.evaluate(() => (location.hash = '#/setups/setups/evening/~settings'));
  await page.getByRole('button', { name: 'Load Evening' }).click({ timeout: 10000 });
  await page.getByRole('dialog').getByRole('button', { name: 'Load', exact: true }).click({ timeout: 5000 });
  await page.getByText('Loaded Evening.').first().waitFor({ timeout: 5000 });
  const macros = await page.evaluate(() => {
    const v = window.__fakes.state('circuit-tracks').values;
    return [v['synth1.macro1.position']?.value, v['synth1.macro2.position']?.value];
  });
  expect(macros[0] === 90 && macros[1] === 20, `the Circuit Tracks holds what the layers set: ${JSON.stringify(macros)}`);
  await page.evaluate(() => (location.hash = '#/setups/setups/evening'));
  await choose(page.getByLabel('The setup Evening is a layer on'), 'Studio');
  for (let t = Date.now(); !(await layersPage()).includes('layers: ["[[setups/studio]]", "[[layers/wide]]"]'); await page.waitForTimeout(100))
    if (Date.now() - t > 10000) throw new Error(`never written:\n${await layersPage()}`);
  const evening = await layersPage();
  expect(!/^(base|stage|changes):/m.test(evening) && evening.includes('synth1.macro2.position": 20'), `written in the keys it uses:\n${evening}`);

  step('layers laid over a setup from its page (decision 210): Wide taken away, and laid again');
  const laid = page.getByRole('group', { name: 'Laid over it' });
  await laid.getByRole('button', { name: 'Take Wide away' }).click({ timeout: 5000 });
  for (let t = Date.now(); (await layersPage()).includes('layers/wide'); await page.waitForTimeout(100)) if (Date.now() - t > 10000) throw new Error('Wide never taken away');
  await pickKey(laid.getByRole('button', { name: 'Lay over it' }), 'page:layers/wide');
  for (let t = Date.now(); !(await layersPage()).includes('layers: ["[[setups/studio]]", "[[layers/wide]]"]'); await page.waitForTimeout(100))
    if (Date.now() - t > 10000) throw new Error(`Wide never laid again:\n${await layersPage()}`);
  await shot(page, '8-laid');

  step('the table of setups: Phones a layer on Studio, both matching what is plugged in');
  await page.goto(`http://localhost:${port}/#/setups`);
  const phonesRow = page.locator('table tbody tr', { hasText: 'Phones' });
  await phonesRow.waitFor({ timeout: 10000 });
  const phonesSaid = await phonesRow.innerText();
  expect(/Studio/.test(phonesSaid) && /matches/.test(phonesSaid), `Phones's row: ${phonesSaid.replace(/\n/g, ' / ')}`);
  await shot(page, '9-table');

  step(
    'a library of version 14 (decisions 209 and 210): its setup keeps `routes` when changed, and Upgrade writes them as cables, its preset, its play and its setup’s base as layers',
  );
  await page.evaluate(async () => {
    const library = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const write = async (dir, name, change) => {
      const file = await dir.getFileHandle(name);
      const text = change(await (await file.getFile()).text());
      const w = await file.createWritable();
      await w.write(text);
      await w.close();
    };
    await write(library, 'universe.md', (t) => t.replace(/cell-universe\/\d+/, 'cell-universe/14'));
    const routes = `routes:
  - from: '[[devices/circuit-tracks]]'
    to: '[[devices/scarlett-2i2-usb]]'
    signal: audio
    out: Outputs L/Mono and R
    in: Inputs
`;
    await write(await library.getDirectoryHandle('setups'), 'studio.md', (t) => t.replace(/cables:\n(?: .*\n)+/, routes));
    const make = async (folder, name, text) => {
      const dir = await library.getDirectoryHandle(folder, { create: true });
      const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await w.write(text);
      await w.close();
    };
    await make(
      'old',
      'preset.md',
      '---\nkind: processor\ntitle: Old preset\ntags: [device-preset]\nengine: circuit-tracks\nstream: audio\nsource: "[[devices/circuit-tracks]]"\nparameters:\n  synth1.macro1.position: 64\n---\n',
    );
    await make(
      'old',
      'play.md',
      '---\nkind: play\ntitle: Old play\nparts:\n  - part: "0:1"\n    name: bass\n    chain:\n      instrument:\n        to: computer\n        transpose: 2\n---\n',
    );
    await make(
      'old',
      'setup.md',
      '---\nkind: setup\ntitle: Old setup\ndevices: []\nbase: "[[setups/studio]]"\nstage: ["[[old/play]]"]\nchanges:\n  - page: "[[old/play]]"\n    of: its stage\n    path: voicings.0.transpose\n    value: 5\n    was: 2\n---\n',
    );
  });
  await page.goto(`http://localhost:${port}/#/setups/setups/studio/~cables`);
  await page.reload();
  const main = routeRow(CABLE);
  await main.waitFor({ timeout: 20000 });
  await main.getByLabel('Which channels it takes').selectOption({ index: 1 });
  for (let t = Date.now(); !(await studio()).includes('channels:'); await page.waitForTimeout(100))
    if (Date.now() - t > 10000) throw new Error(`never written:\n${await studio()}`);
  expect((await studio()).includes('routes:') && !(await studio()).includes('cables:'), `written as version 14 writes it:\n${await studio()}`);
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.getByRole('button', { name: 'Upgrade the library' }).click({ timeout: 10000 });
  for (let t = Date.now(); !(await studio()).includes('cables:'); await page.waitForTimeout(100)) if (Date.now() - t > 10000) throw new Error(`never upgraded:\n${await studio()}`);
  const upgraded = await studio();
  expect(
    !upgraded.includes('routes:') &&
      upgraded.includes('[[devices/circuit-tracks#outputs]]') &&
      upgraded.includes('[[devices/scarlett-2i2-usb#inputs]]') &&
      !upgraded.includes('channels:'),
    `its routes as cables, its jacks by their ids:\n${upgraded}`,
  );
  await page.getByRole('button', { name: 'Upgrade the library' }).waitFor({ state: 'detached', timeout: 10000 });
  const old = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('old');
    const text = async (n) => (await (await dir.getFileHandle(`${n}.md`)).getFile()).text();
    const { session } = await import('/src/app/session.svelte.ts');
    return {
      preset: await text('preset'),
      play: await text('play'),
      setup: await text('setup'),
      problems: session.library.problems.filter((p) => p.page.startsWith('old/')),
      format: session.library.format,
    };
  });
  expect(old.format === 'cell-universe/17' && !old.problems.length, `the upgraded library: ${old.format}, ${JSON.stringify(old.problems)}`);
  expect(old.preset.includes('kind: layer') && old.preset.includes('"[[devices/circuit-tracks]].synth1.macro1.position": 64'), `the preset as a layer:\n${old.preset}`);
  expect(old.play.includes('kind: layer') && old.play.includes('name: bass'), `the play as a layer:\n${old.play}`);
  expect(
    old.setup.includes('layers: ["[[setups/studio]]", "[[old/play]]"]') &&
      old.setup.includes('"[[old/play]].parts.bass.transpose": 5') &&
      !/^(base|stage|changes):/m.test(old.setup),
    `the setup with its layers:\n${old.setup}`,
  );
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('✓ setups end to end');
