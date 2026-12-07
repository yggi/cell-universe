// The LiveTrak L6max's mixer as heard end to end (decision 055), run by hand, not by verify: it needs Chromium and takes
// about 15 s. Web MIDI is stubbed with a fake L6max's three ports as Zoom's manual names them on macOS; the device is
// added as a page by its Mixer Control Port alone; the mixer sends control changes by the default CC map as its faders
// and mutes move and a program change as a scene is switched, and the page follows them, sending nothing; then a heard
// control set at once, an unheard one asked first, what is heard kept as a preset page and sent from it, and scene B
// recalled after asking (decision 056).
// SHOTS=<dir> keeps pictures.
//   node tools/livetrak/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

function fakeL6max() {
  const sent = (window.__sent = []);
  const listeners = new Map();
  const port = (id, name, type) => {
    const p = {
      id,
      name,
      manufacturer: 'ZOOM Corporation',
      type,
      state: 'connected',
      connection: 'open',
      addEventListener: (_t, l) => listeners.set(l, id),
      removeEventListener: (_t, l) => listeners.delete(l),
      open: async () => p,
      close: async () => p,
      send: (data) => sent.push([id, ...data]),
      clear() {},
    };
    return p;
  };
  const names = ['L6max MIDI I/O Port', 'L6max Mixer Control Port', 'for L6 Editor Port'];
  const inputs = new Map(names.map((n, i) => [`in${i + 1}`, port(`in${i + 1}`, n, 'input')]));
  const outputs = new Map(names.map((n, i) => [`out${i + 1}`, port(`out${i + 1}`, n, 'output')]));
  // what the mixer sends from its control port, as a control is operated
  window.__mixer = (bytes) => setTimeout(() => listeners.forEach((id, l) => id === 'in2' && l({ data: new Uint8Array(bytes) })), 5);
  const access = { inputs, outputs, sysexEnabled: true, onstatechange: null, addEventListener() {}, removeEventListener() {} };
  navigator.requestMIDIAccess = async () => access;
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d.name === 'midi' ? Promise.resolve({ state: 'granted' }) : query(d));
}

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
  await page.addInitScript(fakeL6max);

  step('the devices view: one L6max found, by its Mixer Control Port');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/LiveTrak L6max/)
    .first()
    .waitFor({ timeout: 30000 });
  expect((await page.getByText(/LiveTrak L6max/).count()) >= 1, 'the L6max found');
  await page.getByRole('button', { name: /^Add/ }).first().click();
  await page.waitForTimeout(1500);
  await shot(page, '1-devices');

  step('its page: the mixer listening, nothing heard yet');
  const name = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
    for await (const [n] of dir.entries()) if (n.endsWith('.md')) return n.slice(0, -3);
  });
  // the mixer is a thing done with it, a page of its own under its Do (decision 088)
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~do/livetrak-mixer`);
  const mixer = page.locator('section.mixer');
  await mixer.getByText(/Listening: move a fader/).waitFor({ timeout: 10000 });

  step('CH 1 level and CH 4 mute moved on the mixer: followed');
  await page.evaluate(() => {
    window.__mixer([0xb0, 81, 100]);
    window.__mixer([0xb0, 102, 127]);
    window.__mixer([0xb0, 73, 40]);
    window.__mixer([0xb0, 117, 30]);
  });
  await mixer.getByText(/Heard 4 of 94 controls/).waitFor({ timeout: 5000 });
  expect((await mixer.locator('.strip').nth(3).locator('.mute').textContent()).trim() === 'Muted', 'CH 4 muted');
  expect((await mixer.locator('.strip').nth(0).getAttribute('class')).includes('muted') === false, 'CH 1 not muted');
  expect((await mixer.locator('.strip').nth(0).textContent()).includes('L24'), 'CH 1 panned L24');
  expect((await mixer.locator('.foot').textContent()).includes('Effect: Hall'), 'the effect heard as Hall');
  const fader = await mixer.getByLabel('LEVEL CH 1', { exact: true }).inputValue();
  expect(fader === '100', `CH 1's fader at 100: ${fader}`);
  await shot(page, '2-heard');

  step('what it was heard set to kept as its history once it has stayed still 30 s, read on its On it (decisions 087 and 088)');
  await page.waitForTimeout(31500);
  const kept = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('snapshots');
    const out = [];
    for await (const [n, h] of dir.entries()) if (n.endsWith('.md')) out.push(await (await h.getFile()).text());
    return out;
  });
  expect(kept.length === 1 && /\nparameters:/.test(kept[0]), `one snapshot with its parameters: ${kept.length}`);
  await page.getByRole('link', { name: 'On it' }).first().click();
  await page.getByText(/Began with 0 slots and 4 parameters known/).waitFor({ timeout: 5000 });
  await shot(page, '2b-history');
  await page.getByRole('link', { name: 'Do', exact: true }).first().click();
  await page.getByRole('link', { name: /Mixer/ }).first().click();
  await mixer.getByText(/Heard 4 of 94 controls/).waitFor({ timeout: 5000 });

  step('a scene switched on the mixer: Scene C, every control unknown again');
  await page.evaluate(() => window.__mixer([0xc0, 2]));
  await mixer.getByText('Scene C').waitFor({ timeout: 5000 });
  await mixer.getByText(/Listening: move a fader/).waitFor({ timeout: 5000 });
  await shot(page, '3-scene');

  step('another channel ignored until the channel is set to it');
  await page.evaluate(() => window.__mixer([0xb2, 81, 10]));
  await page.waitForTimeout(300);
  expect(!(await mixer.getByText(/Heard/).count()), 'a message on channel 3 ignored on channel 1');
  await mixer.getByLabel('The MIDI channel set in L6 Editor').selectOption('3');
  await page.evaluate(() => window.__mixer([0xb2, 81, 10]));
  await mixer.getByText(/Heard 1 of 94/).waitFor({ timeout: 5000 });

  const sent = await page.evaluate(() => window.__sent);
  expect(sent.length === 0, `nothing sent to the mixer while listening: ${JSON.stringify(sent)}`);
  const sentSince = (n) => page.evaluate((k) => window.__sent.slice(k), n);

  step('CH 1 level, heard, set here: sent at once on the control port and channel 3');
  await mixer.getByLabel('LEVEL CH 1', { exact: true }).fill('100');
  await page.waitForTimeout(200);
  let out = await sentSince(0);
  expect(JSON.stringify(out) === JSON.stringify([['out2', 0xb2, 81, 100]]), `CH 1's level sent: ${JSON.stringify(out)}`);

  step('CH 2 EQ hi, never heard, set here: a parameter, sent at once by default (decision 073)');
  await mixer.getByLabel('EQ HI LEVEL CH 2', { exact: true }).fill('90');
  await page.waitForTimeout(200);
  expect((await mixer.getByRole('alertdialog').count()) === 0, 'nothing asked');
  out = await sentSince(1);
  expect(JSON.stringify(out) === JSON.stringify([['out2', 0xb2, 2, 90]]), `CH 2's EQ hi sent: ${JSON.stringify(out)}`);

  step('with the person asked before parameters (Settings → Acting on devices), CH 3 EQ hi held until yes');
  const allow = async (free) => {
    await page.goto(`http://localhost:${port}/#/settings`);
    await page.getByLabel('You: done at once, up to').selectOption(free);
    await page.waitForTimeout(100);
    await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~do/livetrak-mixer`);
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
  expect(JSON.stringify(out) === JSON.stringify([['out2', 0xb2, 3, 80]]), `CH 3's EQ hi sent once answered: ${JSON.stringify(out)}`);
  await allow('parameter');

  step('what is heard kept as a preset page, then sent from it');
  await mixer.getByLabel("The preset's name").fill('Podcast');
  await mixer.getByRole('button', { name: 'Keep 3 controls' }).click();
  await page.getByRole('button', { name: 'Send to LiveTrak L6max' }).waitFor({ timeout: 10000 });
  const preset = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('processors');
    return (await (await dir.getFileHandle('podcast.md')).getFile()).text();
  });
  expect(
    preset.includes('kind: processor') && preset.includes('engine: livetrak-l6max') && preset.includes('level-1: 100') && preset.includes('eq-hi-2: 90'),
    `the preset page:\n${preset}`,
  );
  await shot(page, '5-preset');
  await page.getByRole('button', { name: 'Send to LiveTrak L6max' }).click();
  await page.waitForTimeout(300);
  out = await sentSince(3);
  expect(
    JSON.stringify(out) ===
      JSON.stringify([
        ['out2', 0xb2, 2, 90],
        ['out2', 0xb2, 3, 80],
        ['out2', 0xb2, 81, 100],
      ]),
    `the preset sent in the map's order: ${JSON.stringify(out)}`,
  );
  await page
    .getByText(/^Sent Podcast to LiveTrak L6max: 3 controls/)
    .first()
    .waitFor({ timeout: 5000 });

  step('scene B recalled on the mixer: a parameter, at once by default (decision 073)');
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~do/livetrak-mixer`);
  await mixer.getByRole('button', { name: 'B', exact: true }).click();
  await mixer.getByText('Scene B').waitFor({ timeout: 5000 });
  out = await sentSince(6);
  expect(JSON.stringify(out) === JSON.stringify([['out2', 0xc2, 1]]), `scene B recalled by Program Change 1: ${JSON.stringify(out)}`);
  await mixer.getByRole('button', { name: 'D', exact: true }).click();
  await mixer.getByText('Scene D').waitFor({ timeout: 5000 });
  out = await sentSince(7);
  expect(JSON.stringify(out) === JSON.stringify([['out2', 0xc2, 3]]), `scene D recalled by the next Program Change, 3: ${JSON.stringify(out)}`);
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
        ['out2', 0xb2, 2, 90],
        ['out2', 0xb2, 3, 80],
        ['out2', 0xb2, 81, 100],
      ]),
    `the preset sent from the device's page: ${JSON.stringify(out)}`,
  );

  step("USB 1/2 lit on the mixer: the current setup says INPUT 7 is the computer's channels now, not its jack (decision 074)");
  await page.evaluate(() => window.__mixer([0xb2, 113, 127]));
  await page.waitForTimeout(200);
  await page.goto(`http://localhost:${port}/#/setups`);
  const known = page.getByRole('status').filter({ hasText: 'USB 1/2 in its place' });
  await known.waitFor({ timeout: 10000 });
  const words = await known.innerText();
  expect(/USB 1\/2 on, heard from it/.test(words), `the mode the mixer is known in: ${words}`);
  await shot(page, '7-mode-known');

  step('saved as Show, loading scene B then Podcast: asked once, the recall first, then the preset, undone by sending back what was known (decision 074)');
  await page.locator('form.save input').fill('Show');
  await page.getByRole('button', { name: 'Save as a setup' }).click();
  await page.waitForURL(/#\/setups\/setups\/show/, { timeout: 10000 });
  await page.getByLabel("LiveTrak L6max's slot to recall").selectOption({ label: 'SCENE B' });
  await page.getByText('recalls SCENE B').waitFor({ timeout: 5000 });
  await page.getByLabel("LiveTrak L6max's preset").selectOption({ label: 'Podcast' });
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
        ['out2', 0xc2, 1],
        ['out2', 0xb2, 2, 90],
        ['out2', 0xb2, 3, 80],
        ['out2', 0xb2, 81, 100],
      ]),
    `the load sent: ${JSON.stringify(out)}`,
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
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('✓ the L6max end to end');
