// The LiveTrak L6max's mixer as heard end to end (decision 055), run by hand, not by verify: it needs Chromium and takes
// about 15 s. Web MIDI is stubbed with a fake L6max's three ports as Zoom's manual names them on macOS; the device is
// added as a page by its Mixer Control Port alone; the mixer sends control changes by the default CC map as its faders
// and mutes move and a program change as a scene is switched, and the page follows them; nothing is sent to it.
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
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}`);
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
  const fill = await mixer.locator('.strip').nth(0).locator('.fill').getAttribute('style');
  expect(/height: 78\.\d+%/.test(fill), `CH 1's fader drawn at 100 of 127: ${fill}`);
  await shot(page, '2-heard');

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
  expect(sent.length === 0, `nothing sent to the mixer: ${JSON.stringify(sent)}`);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('✓ the L6max end to end');
