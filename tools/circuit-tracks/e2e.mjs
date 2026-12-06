// The Circuit Tracks' face and working memory end to end (decision 043), run by hand, not by verify: it needs Chromium and
// takes about 20 s. Web MIDI is stubbed with a fake "Circuit Tracks MIDI" that holds a patch per synth, answers the
// Current Patch Dump Request and takes Replace Current Patch (Programmer's Reference Guide v3, pp. 13–14), and says a
// track was chosen on it as NC Editor's script reads (F0 00 20 29 01 64 04 03 <track> F7). The device is added as a page;
// its face, its synths and the patch editor are checked; a track chosen on the device is followed; a patch is loaded.
// SHOTS=<dir> keeps pictures.
//   node tools/circuit-tracks/e2e.mjs            (starts Vite on a free port, and stops it)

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
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(() => {
    const sent = (window.__sent = []);
    const listeners = new Set();
    const deliver = (bytes) => setTimeout(() => listeners.forEach((l) => l({ data: new Uint8Array(bytes) })), 5);
    const held = [null, null];
    const core = () => import('/src/core/index.ts');
    const input = {
      id: 'in',
      name: 'Circuit Tracks MIDI',
      manufacturer: 'Focusrite A.E. Ltd',
      type: 'input',
      state: 'connected',
      connection: 'open',
      addEventListener: (_t, l) => listeners.add(l),
      removeEventListener: (_t, l) => listeners.delete(l),
      open: async () => input,
      close: async () => input,
    };
    const output = {
      id: 'out',
      name: 'Circuit Tracks MIDI',
      manufacturer: 'Focusrite A.E. Ltd',
      type: 'output',
      state: 'connected',
      connection: 'open',
      async send(data) {
        const b = [...data];
        sent.push(b);
        const { initialPatch, renamedPatch, patchSysex } = await core();
        held[0] ??= renamedPatch(initialPatch(), 'Wobble Bass');
        held[1] ??= renamedPatch(initialPatch(), 'Glass Pad');
        const head = b.slice(0, 7).join(',');
        if (head === '240,0,32,41,1,100,64') deliver([...patchSysex(held[b[7]], b[7])]);
        if (head === '240,0,32,41,1,100,0' && b.length === 350) held[b[7]] = new Uint8Array(b.slice(9, 349));
      },
      open: async () => output,
      close: async () => output,
      clear() {},
    };
    window.__circuit = { deliver };
    const access = {
      inputs: new Map([['in', input]]),
      outputs: new Map([['out', output]]),
      sysexEnabled: true,
      onstatechange: null,
      addEventListener() {},
      removeEventListener() {},
    };
    navigator.requestMIDIAccess = async () => access;
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = (d) => (d.name === 'midi' ? Promise.resolve({ state: 'granted' }) : query(d));
  });

  step('the devices view, the Circuit Tracks found');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/Circuit Tracks/)
    .first()
    .waitFor({ timeout: 30000 });
  await shot(page, '1-devices');
  const add = page.getByRole('button', { name: /^Add/ }).first();
  if (await add.isVisible().catch(() => false)) await add.click();
  await page.waitForTimeout(1500);
  await shot(page, '2-added');

  step('its page: the face, the synths read, the editor');
  await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks`);
  await page.getByText('Wobble Bass').first().waitFor({ timeout: 10000 });
  await page.getByText('Glass Pad').first().waitFor({ timeout: 5000 });
  await page.waitForTimeout(500);
  await shot(page, '3-page');
  const dumps = await page.evaluate(() => window.__sent.filter((b) => b[6] === 64).length);
  if (dumps < 2) fail.push(`expected both synths read, ${dumps} dump requests`);

  step('a track chosen on the device: Drum 2');
  await page.evaluate(() => window.__circuit.deliver([0xf0, 0, 0x20, 0x29, 1, 0x64, 4, 3, 5, 0xf7]));
  await page.waitForTimeout(400);
  const checked = await page.getByRole('radio', { checked: true }).allTextContents();
  if (!checked.some((t) => /Drum 2/.test(t))) fail.push(`Drum 2 not chosen after the device said so: ${checked.join(' | ')}`);
  await shot(page, '4-drum2');

  step('Synth 2 chosen on the face, a field edited live');
  await page
    .getByRole('radio', { name: /Synth 2/ })
    .first()
    .click();
  await page.waitForTimeout(300);
  await shot(page, '5-synth2');
  const editor = page.locator('section.synth-editor');
  const before = await page.evaluate(() => window.__sent.length);
  const slider = editor.getByRole('slider').first();
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);
  const live = await page.evaluate((n) => window.__sent.slice(n), before);
  if (!live.some((b) => (b[0] & 0xf0) === 0xb0 && (b[0] & 0x0f) === 1)) fail.push(`no CC on channel 2 after a field moved: ${JSON.stringify(live)}`);
  await editor
    .getByText('edited')
    .first()
    .waitFor({ timeout: 2000 })
    .catch(() => fail.push('the synth not marked edited'));
  await page.setViewportSize({ width: 1440, height: 3000 });
  await page.waitForTimeout(300);
  await shot(page, '7-edited');
  await page.locator('section.synth-editor').getByText('Mod matrix', { exact: true }).click();
  await shot(page, '8-matrix');
  await page.locator('section.synth-editor').getByText('Macros', { exact: true }).click();
  await shot(page, '9-macros');
  await page.setViewportSize({ width: 1440, height: 1000 });

  step('a new patch, its page, loaded into Synth 1 after asking');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.getByRole('button', { name: /New Circuit Tracks patch/ }).click();
  await page.getByRole('button', { name: 'Load into Synth 1', exact: true }).waitFor({ timeout: 10000 });
  await shot(page, '10-patch-page');
  const sentBefore = await page.evaluate(() => window.__sent.length);
  await page.getByRole('button', { name: 'Load into Synth 1', exact: true }).click();
  await page.getByRole('dialog').waitFor({ timeout: 5000 });
  await shot(page, '11-ask');
  await page.getByRole('dialog').getByRole('button').last().click();
  await page.waitForTimeout(1500);
  const loads = await page.evaluate((n) => window.__sent.slice(n).filter((b) => b.length === 350 && b[6] === 0 && b[7] === 0).length, sentBefore);
  if (loads !== 1) fail.push(`expected one Replace Current Patch to synth 1, saw ${loads}`);
  await page
    .getByText(/Synth 1 of Circuit Tracks plays it/)
    .waitFor({ timeout: 5000 })
    .catch(() => fail.push('the page does not say Synth 1 plays it'));
  await shot(page, '12-loaded');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
