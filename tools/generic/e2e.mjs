// The generic driver and a device's ports told apart end to end (decision 081), run by hand, not by verify: it needs
// Chromium and takes about 20 s. Web MIDI is stubbed as Chrome for Android lists the owner's devices (cell-universe#60):
// the L6max's three ports each named `L6max`, the NTS-1 digital kit mkII, and a synth no driver knows. The L6max is
// found once by its second port, its other two its own; the NTS-1 is added and its page says its firmware chain; Read
// asks who it is and names Korg; its keys play a note on channel 1; the stranger is offered as a MIDI device; the NTS-1's
// two ports of one name are one device, so the devices view, reloaded, and the MIDI tab draw (they once failed on it).
// SHOTS=<dir> keeps pictures.
//   node tools/generic/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

function fakeAndroid() {
  const sent = (window.__sent = []);
  const listeners = new Map();
  const port = (id, name, type) => {
    const p = {
      id,
      name,
      manufacturer: '',
      type,
      state: 'connected',
      connection: 'open',
      addEventListener: (_t, l) => listeners.set(l, id),
      removeEventListener: (_t, l) => listeners.delete(l),
      open: async () => p,
      close: async () => p,
      send: (data) => {
        sent.push([id, ...data]);
        // the NTS-1 answers the Universal Device Inquiry as a Korg (its own bytes still to be seen on hardware)
        if (id === 'out-nts' && data[0] === 0xf0 && data[1] === 0x7e && data[3] === 0x06 && data[4] === 0x01) {
          const reply = new Uint8Array([0xf0, 0x7e, 0x00, 0x06, 0x02, 0x42, 0x57, 0x01, 0x03, 0x00, 0x01, 0x02, 0x00, 0x00, 0xf7]);
          setTimeout(() => listeners.forEach((pid, l) => pid === 'in-nts' && l({ data: reply })), 5);
        }
      },
      clear() {},
    };
    return p;
  };
  const ins = [
    ['in1', 'L6max'],
    ['in2', 'L6max'],
    ['in3', 'L6max'],
    ['in-nts', 'NTS-1 digital kit mkII'],
    // a second port of its name, as Android may list it: two of one name once crashed the Devices view and the MIDI tab
    ['in-nts2', 'NTS-1 digital kit mkII'],
    ['in-x', 'Mystery Synth'],
  ];
  const outs = [
    ['out1', 'L6max'],
    ['out2', 'L6max'],
    ['out3', 'L6max'],
    ['out-nts', 'NTS-1 digital kit mkII'],
    ['out-nts2', 'NTS-1 digital kit mkII'],
    ['out-x', 'Mystery Synth'],
  ];
  const inputs = new Map(ins.map(([id, n]) => [id, port(id, n, 'input')]));
  const outputs = new Map(outs.map(([id, n]) => [id, port(id, n, 'output')]));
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
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeAndroid);

  step('the devices view: the L6max once, the NTS-1, and the stranger as a MIDI device; no L6max among the other ports');
  await page.goto(`http://localhost:${port}/#/devices`);
  const found = page.locator('ul.found');
  await found.getByText('NTS-1 digital kit mkII').first().waitFor({ timeout: 30000 });
  expect((await found.getByText(/^L6max$/).count()) === 1, 'the L6max found once');
  expect((await found.getByText(/Korg NTS-1 digital kit mkII/).count()) === 1, 'the NTS-1 by its driver');
  expect((await found.getByText(/a MIDI device no driver knows yet/).count()) === 1, 'the stranger offered as a MIDI device');
  expect((await page.getByText(/Other MIDI ports/).count()) === 0, 'no port left a stranger');
  await shot(page, '1-devices');

  step('the NTS-1 added: its page says how it was found and its firmware chain');
  await found.locator('li', { hasText: 'NTS-1' }).getByRole('button', { name: /^Add/ }).click();
  await page.waitForTimeout(1500);
  const name = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
    for await (const [n] of dir.entries()) if (n.endsWith('.md')) return n.slice(0, -3);
  });
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}`);
  const firmware = page.locator('span[title*="firmware it runs"]');
  await firmware.getByText(/Firmware korg-nts-1-mk2@unread \(assumed\)/).waitFor({ timeout: 10000 });
  expect(/Its features: midi@1\.0 → korg-nts-1-mk2@unread/.test((await firmware.getAttribute('title')) ?? ''), 'its chain from MIDI 1.0 on its firmware');

  step('what it runs said, kept on its page as firmware:, and undone (decision 077)');
  await firmware.getByRole('button', { name: 'Say…' }).click();
  await page.getByRole('dialog').getByLabel('Firmware').fill('korg-nts-1-mk2@1.0');
  await page.getByRole('dialog').getByRole('button', { name: 'Say' }).click();
  await firmware.getByText(/Firmware korg-nts-1-mk2@1\.0 \(said\)/).waitFor({ timeout: 10000 });
  const pageText = () =>
    page.evaluate(async (n) => {
      const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
      return (await (await dir.getFileHandle(`${n}.md`)).getFile()).text();
    }, name);
  expect(/\nfirmware: korg-nts-1-mk2@1\.0\n/.test(await pageText()), 'firmware: kept on its page');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await firmware.getByText(/Firmware korg-nts-1-mk2@unread \(assumed\)/).waitFor({ timeout: 10000 });
  expect(!/firmware:/.test(await pageText()), 'undone, its page as it was');

  step('Read: the Universal Device Inquiry sent, the reply named Korg');
  await page.getByRole('button', { name: /^Read/ }).first().click();
  await page.getByText('Korg', { exact: true }).first().waitFor({ timeout: 10000 });
  const inquiry = await page.evaluate(() => window.__sent.filter((m) => m[0] === 'out-nts' && m[1] === 0xf0));
  expect(inquiry.length === 1 && inquiry[0].slice(1).join(',') === '240,126,127,6,1,247', `one inquiry to the NTS-1, got ${JSON.stringify(inquiry)}`);
  await shot(page, '2-nts-1');

  step('its keys: a note on channel 1 and its note off, nothing else sent');
  const key = page.locator('[data-note], .key, [role="button"][aria-label*="C"]').first();
  if (await key.count()) {
    const box = await key.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.8);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(300);
    const notes = await page.evaluate(() => window.__sent.filter((m) => m[0] === 'out-nts' && m[1] !== 0xf0).map((m) => m.slice(1)));
    expect(notes.length >= 1 && (notes[0][0] & 0xf0) === 0x90 && (notes[0][0] & 0x0f) === 0, `a note on channel 1, got ${JSON.stringify(notes)}`);
    expect(
      notes.every((m) => (m[0] & 0xf0) === 0x90 || (m[0] & 0xf0) === 0x80),
      `notes only, got ${JSON.stringify(notes)}`,
    );
  } else fail.push('no key to play on its page');
  const others = await page.evaluate(() => window.__sent.filter((m) => m[0] !== 'out-nts'));
  expect(others.length === 0, `nothing sent to any other port, got ${JSON.stringify(others)}`);
  await shot(page, '3-played');

  step('reloaded on the devices view, then the MIDI tab: each device once, no view failing');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.reload();
  await page.getByRole('heading', { name: 'In the library' }).first().waitFor({ timeout: 30000 });
  expect((await page.getByText(/This view failed/).count()) === 0, 'the devices view drawn');
  await page.getByRole('button', { name: /MIDI/ }).first().click();
  await page.waitForTimeout(1000);
  expect((await page.getByText(/This tab failed/).count()) === 0, 'the MIDI tab drawn');
  await shot(page, '4-midi-tab');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.map((f) => `✗ ${f}`).join('\n'));
  process.exit(1);
}
console.log('✓ the generic driver end to end');
