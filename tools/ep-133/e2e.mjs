// The EP-133's face and samples end to end (decision 047), run by hand, not by verify: it needs Chromium and takes about
// 25 s. Web MIDI is stubbed with a fake "EP-133 KO II MIDI 1" whose bytes are answered by `tools/ep-133/sounds-device.ts`
// (ep133-sysex's FakeDevice holding three sounds), loaded in the page through Vite. The device is added as a page; its
// face stands with the group buttons A–D, the pads following the group chosen; its samples are listed, one slot pulled
// alone, another played on its speaker and stopped, and a recording saved for it. SHOTS=<dir> keeps pictures.
//   node tools/ep-133/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
/** The file commands the device was sent, as `<op>` or `<op>:<node>` for PLAYBACK and METADATA. */
const fileOps = (page, from = 0) => page.evaluate((from) => window.__ep.ops.slice(from), from);

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, acceptDownloads: true });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(() => {
    const listeners = new Set();
    const ops = [];
    let device;
    const ready = import('/tools/ep-133/sounds-device.ts').then(({ SoundsDevice, ramp }) => {
      device = new SoundsDevice([
        { node: 1, name: 'kick', pcm: ramp(800, 3), crc: 11 },
        { node: 2, name: 'snare', pcm: ramp(600, 5), crc: 22 },
        { node: 7, name: 'hat', pcm: ramp(300, 7), crc: 33 },
      ]);
      device.onMessage((b) => listeners.forEach((l) => l({ data: new Uint8Array(b) })));
      return device;
    });
    const port = (type) => ({
      id: type,
      name: 'EP-133 KO II MIDI 1',
      manufacturer: 'teenage engineering',
      type,
      state: 'connected',
      connection: 'open',
      open: async function () {
        return this;
      },
      close: async function () {
        return this;
      },
    });
    const input = { ...port('input'), addEventListener: (_t, l) => listeners.add(l), removeEventListener: (_t, l) => listeners.delete(l) };
    const output = {
      ...port('output'),
      clear() {},
      async send(data) {
        const b = Uint8Array.from(data);
        // a TE file command: F0 00 20 76 33 40 <id> <id> 05 <packed…>; its op, unpacked, is the payload's first byte
        if (b[1] === 0 && b[2] === 0x20 && b[3] === 0x76 && b[8] === 5) ops.push(b);
        (await ready).send(b);
      },
    };
    window.__ep = { ops, notes: [] };
    const access = {
      inputs: new Map([['input', input]]),
      outputs: new Map([['output', output]]),
      sysexEnabled: true,
      onstatechange: null,
      addEventListener() {},
      removeEventListener() {},
    };
    navigator.requestMIDIAccess = async () => access;
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (d) => (d.name === 'midi' ? Promise.resolve({ state: 'granted' }) : query(d));
  });
  const parsed = (page, from) =>
    page.evaluate(async (from) => {
      const { parseMessage } = await import('/node_modules/@yggi/ep133-sysex/src/index.ts');
      return window.__ep.ops.slice(from).map((b) => {
        const m = parseMessage(b);
        const p = m.payload;
        return { op: p[0], node: p[0] === 5 ? (p[2] << 8) | p[3] : p[0] === 7 ? (p[2] << 8) | p[3] : undefined, action: p[0] === 5 ? p[1] : undefined };
      });
    }, from);

  step('the devices view, the EP-133 found and added');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/EP-133/)
    .first()
    .waitFor({ timeout: 30000 });
  const add = page.getByRole('button', { name: /^Add/ }).first();
  if (await add.isVisible().catch(() => false)) await add.click();
  await page.waitForTimeout(800);
  const name = await page.evaluate(() => [...document.querySelectorAll('a[href*="#/devices/"]')].map((a) => a.getAttribute('href')).find((h) => /ep-133/.test(h)));
  if (!name) throw new Error('no page for the EP-133');
  await page.goto(`http://localhost:${port}/${name}`);

  step('its face: the groups A–D as buttons, the pads following the group chosen');
  const groups = page.getByRole('radiogroup', { name: 'Choose' }).getByRole('radio');
  await groups.first().waitFor({ timeout: 10000 });
  const labels = await groups.allTextContents();
  if (labels.map((t) => t.trim()).join(' ') !== 'A B C D') fail.push(`group buttons: ${labels.join(' | ')}`);
  await shot(page, '1-face');
  await groups.nth(2).click();
  await page.waitForTimeout(200);
  if (!(await page.getByText('Group C').first().isVisible())) fail.push('the pads did not follow group C');
  await shot(page, '2-group-c');

  step('its voices offered where notes are heard: the groups’ pads and its keys (decision 068)');
  {
    const through = await page.locator('section.audition').getByLabel('Through').locator('option').allTextContents();
    for (const want of ['Group A · drums', 'Group D · drums', 'Keys', 'Synth'])
      if (!through.includes(want)) fail.push(`the EP-133's audition is offered through ${JSON.stringify(through)}, no ${want}`);
  }

  step('its samples listed');
  await page
    .getByRole('button', { name: 'More' })
    .first()
    .click()
    .catch(() => {});
  const list = page.getByRole('menuitem', { name: /List samples only/ }).or(page.getByRole('button', { name: /List samples only/ }));
  await list.first().click();
  await page.getByText('snare').first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
  await shot(page, '3-listed');

  step('one slot pulled alone');
  let from = (await fileOps(page)).length;
  await page.getByRole('button', { name: 'Pull 002' }).click();
  await page.getByRole('link', { name: 'snare' }).first().waitFor({ timeout: 10000 });
  const pulled = await parsed(page, from);
  const named = [...new Set(pulled.filter((x) => x.op === 7).map((x) => x.node))];
  if (named.join() !== '2') fail.push(`metadata asked of ${named.join(', ')}, not 2 alone`);
  if (!(await page.getByText('hat').first().isVisible())) fail.push('slot 007 lost its name after pulling 002');
  await shot(page, '4-pulled-one');

  step('a slot played on its speaker, and stopped');
  from = (await fileOps(page)).length;
  await page.getByRole('button', { name: /Play 007 on/ }).click();
  await page.getByRole('button', { name: /Stop 007 on/ }).waitFor({ timeout: 5000 });
  // the app's one playback says it (decision 067), stopped from its own button
  const bar = await page
    .locator('header.bar [aria-label="Playing"]')
    .textContent()
    .catch(() => '');
  if (!/Slot 007/.test(bar ?? '')) fail.push(`the bar says ${JSON.stringify(bar)} while slot 007 plays`);
  await page.getByRole('button', { name: /Stop 007 on/ }).click();
  await page.getByRole('button', { name: /Play 007 on/ }).waitFor({ timeout: 5000 });
  const plays = (await parsed(page, from)).filter((x) => x.op === 5).map((x) => `${x.action}:${x.node}`);
  if (plays.join() !== '1:7,2:7') fail.push(`PLAYBACK sent ${plays.join(', ')}, not START 7 then STOP 7`);
  const writes = (await parsed(page, 0)).filter((x) => x.op === 2 || x.op === 6);
  if (writes.length) fail.push(`${writes.length} PUT or DELETE sent`);

  step('the pulled recording saved for the EP-133');
  await page.getByRole('link', { name: 'snare' }).first().click();
  await page.getByRole('heading', { name: /snare/i }).first().waitFor({ timeout: 10000 });
  await page
    .getByRole('button', { name: 'More' })
    .first()
    .click()
    .catch(() => {});
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.getByText('Save for EP-133 K.O. II').first().click()]);
  if (!/-46875\.wav$/.test(file.suggestedFilename())) fail.push(`saved as ${file.suggestedFilename()}`);
  await shot(page, '5-recording');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
