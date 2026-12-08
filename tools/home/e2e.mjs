// The home end to end (decision 089), run by hand, not by verify: it needs Chromium and takes about 25 s. Web MIDI is
// stubbed with the fake Circuit Tracks of tools/setups/e2e.mjs and the audio with its fake Scarlett 2i2 USB. Both are
// added; the home draws the current setup as a mimic (a plate for the Circuit Tracks, the Scarlett the computer's), the
// annunciator's lamps and the gauges, all on one screen with nothing scrolling; its wires are checked from the mimic and
// the lamps follow; a plate chosen brings the device's actions; nothing is drawn green but a toast; the home's page is
// written on Edit, changed, and the home follows it; on a phone the areas stack with no sideways scroll. SHOTS=<dir>
// keeps pictures.
//   node tools/home/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
const expect = (ok, what) => ok || fail.push(what);
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(() => {
    // the Scarlett's input: a tone through a gate the Circuit Tracks' notes open, while the cable is in
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gate = ctx.createGain();
    gate.gain.value = 0;
    const dest = ctx.createMediaStreamDestination();
    osc.connect(gate).connect(dest);
    osc.start();
    window.__cable = true;
    const sound = () => {
      void ctx.resume();
      gate.gain.setValueAtTime(0.5, ctx.currentTime);
      gate.gain.setValueAtTime(0, ctx.currentTime + 0.5);
    };
    const devices = [
      { deviceId: 'card-in', kind: 'audioinput', label: 'Scarlett 2i2 USB', groupId: 'g' },
      { deviceId: 'card-out', kind: 'audiooutput', label: 'Scarlett 2i2 USB', groupId: 'g' },
    ];
    navigator.mediaDevices.enumerateDevices = async () => devices;
    navigator.mediaDevices.getUserMedia = async () => new MediaStream(dest.stream.getAudioTracks().map((t) => t.clone()));

    const sent = (window.__sent = []);
    const listeners = new Set();
    const deliver = (bytes) => setTimeout(() => listeners.forEach((l) => l({ data: new Uint8Array(bytes) })), 5);
    const core = () => import('/src/core/index.ts');
    const port = (type, extra) => ({
      id: type === 'input' ? 'in' : 'out',
      name: 'Circuit Tracks MIDI',
      manufacturer: 'Focusrite A.E. Ltd',
      type,
      state: 'connected',
      connection: 'open',
      ...extra,
    });
    const input = port('input', {
      addEventListener: (_t, l) => listeners.add(l),
      removeEventListener: (_t, l) => listeners.delete(l),
      open: async () => input,
      close: async () => input,
    });
    const output = port('output', {
      async send(data) {
        const b = [...data];
        sent.push(b);
        if ((b[0] & 0xf0) === 0x90 && b[2] > 0 && window.__cable) sound();
        if (b.slice(0, 7).join(',') === '240,0,32,41,1,100,64') {
          const { initialPatch, patchSysex } = await core();
          deliver([...patchSysex(initialPatch(), b[7])]);
        }
      },
      open: async () => output,
      close: async () => output,
      clear() {},
    });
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

  step('the devices view: the Circuit Tracks on MIDI and the Scarlett on audio, both added');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.locator('section.card.fresh').filter({ hasText: 'Circuit Tracks' }).first().waitFor({ timeout: 30000 });
  for (const name of ['Circuit Tracks', 'Scarlett 2i2 USB']) {
    await page.locator('section.card.fresh').filter({ hasText: name }).getByRole('button', { name: /^Add/ }).click();
    await page.waitForTimeout(800);
  }
  // nothing drawn green for being online (decision 089): green is a verdict, a moment's, and a toast's
  const greens = () =>
    page.evaluate(() => {
      const green = ['rgb(61, 220, 132)', 'rgb(73, 214, 154)'];
      const out = [];
      for (const el of document.querySelectorAll('.shell *')) {
        if (el.closest('[class*="toast"], .sr, [role="status"]')) continue;
        const s = getComputedStyle(el);
        for (const v of [s.color, s.backgroundColor, s.borderTopColor, s.fill, s.stroke])
          if (green.includes(v)) out.push(`${el.tagName.toLowerCase()}.${el.className?.baseVal ?? el.className}`);
      }
      return [...new Set(out)];
    });
  const onDevices = await greens();
  expect(!onDevices.length, `nothing green on the devices view: ${onDevices.join(', ')}`);

  step('the home: the mimic, the annunciator, the journal and the gauges, on one screen');
  await page.goto(`http://localhost:${port}/#/overview`);
  const mimic = page.getByRole('region', { name: 'Mimic' });
  await mimic.waitFor({ timeout: 10000 });
  await mimic.locator('.plate').filter({ hasText: 'Circuit Tracks' }).waitFor({ timeout: 10000 });
  expect((await mimic.locator('.plate').count()) === 1, `one plate, the Scarlett the computer's: ${await mimic.locator('.plate').allInnerTexts()}`);
  expect((await mimic.locator('.computer').innerText()).includes('Scarlett 2i2 USB'), "the Scarlett among the computer's audio");
  for (const name of ['Annunciator', 'Journal', 'Gauges']) expect(await page.getByRole('region', { name }).isVisible(), `the ${name} shown`);
  const midi = page.getByRole('region', { name: 'Annunciator' }).getByLabel(/^MIDI:/);
  expect(/1 device answering/.test((await midi.getAttribute('aria-label')) ?? ''), `the MIDI lamp: ${await midi.getAttribute('aria-label')}`);
  const still = await page.evaluate(() => {
    const view = document.querySelector('main.view');
    return { view: view.scrollHeight - view.clientHeight, page: document.documentElement.scrollWidth - innerWidth };
  });
  expect(still.view <= 1 && still.page <= 0, `nothing scrolls: ${JSON.stringify(still)}`);
  // the app settles (what the seed and the devices start ends), and the bar's hairline goes with its work
  const rests = await page
    .waitForFunction(() => !document.querySelector('header.bar > .hairline'), null, { timeout: 20000 })
    .then(() => true)
    .catch(() => false);
  expect(rests, `no hairline under the bar once all rests: ${await page.locator('header.bar > .hairline').evaluateAll((hs) => hs.map((h) => h.className).join())}`);
  expect((await mimic.getByRole('tab', { name: 'Now' }).getAttribute('aria-selected')) === 'true', 'the setup shown is the chosen tab');
  const onHome = await greens();
  expect(!onHome.length, `nothing green on the home: ${onHome.join(', ')}`);
  await shot(page, '1-home');

  step('its wires checked from the mimic, the lamp and the runs following');
  const check = mimic.getByRole('button', { name: /^Check \d wires?/ });
  const before = await page
    .getByRole('region', { name: 'Annunciator' })
    .getByLabel(/^Wires:/)
    .getAttribute('aria-label');
  await check.click();
  await page.waitForFunction(() => !document.querySelector('[aria-label="Mimic"]')?.textContent.includes('Checking…'), null, { timeout: 15000 });
  const after = await page
    .getByRole('region', { name: 'Annunciator' })
    .getByLabel(/^Wires:/)
    .getAttribute('aria-label');
  expect(/2 of 2 wires/.test(after ?? ''), `the wires lamp after the check: ${before} → ${after}`);
  expect((await mimic.locator('g.run.verified').count()) >= 1, 'the USB cable drawn checked');

  step("a plate chosen: the device's actions in the strip, its page beside them");
  await mimic.locator('.plate').filter({ hasText: 'Circuit Tracks' }).click();
  const strip = page.getByLabel('Circuit Tracks: what it can do');
  await strip.waitFor({ timeout: 5000 });
  expect(await strip.getByRole('toolbar', { name: 'Actions' }).getByRole('button', { name: 'Read' }).isVisible(), 'Read among its actions');
  expect((await strip.getByRole('link', { name: 'Its page' }).getAttribute('href')) === '#/devices/devices/circuit-tracks', 'its page linked');
  await shot(page, '2-chosen');

  step('the home edited: its page written, the journal taken away and the gauges changed, the home following');
  await page.getByRole('toolbar', { name: 'Actions' }).first().getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Edit the home' }).click();
  await page.waitForURL(/#\/data\/views\/screens\/home/, { timeout: 10000 });
  await page.getByRole('region', { name: 'Annunciator' }).waitFor({ timeout: 10000 });
  const home = await page.evaluate(async () => {
    const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const dir = await (await lib.getDirectoryHandle('views')).getDirectoryHandle('screens');
    return (await (await dir.getFileHandle('home.md')).getFile()).text();
  });
  expect(home.includes('layout: control-room') && home.includes('```setup area=mimic'), `the home's page:\n${home}`);
  await page.evaluate(
    async (text) => {
      const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      const dir = await (await lib.getDirectoryHandle('views')).getDirectoryHandle('screens');
      const w = await (await dir.getFileHandle('home.md')).createWritable();
      await w.write(text);
      await w.close();
    },
    home.replace(/```journal[\s\S]*?```\n/, '').replace('clock wires library storage', 'midi library'),
  );
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.reload();
  await page.getByRole('region', { name: 'Mimic' }).waitFor({ timeout: 15000 });
  expect(!(await page.getByRole('region', { name: 'Journal' }).count()), 'the journal gone with its block');
  const gauges = await page.getByRole('region', { name: 'Gauges' }).locator('.gauge .label').allInnerTexts();
  expect(gauges.join() === 'MIDI,LIBRARY', `the gauges as the page names them: ${gauges.join()}`);

  step('on a phone: the areas stacked, the annunciator first, nothing sideways');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  const order = await page.evaluate(() => ['Annunciator', 'Mimic', 'Gauges'].map((n) => document.querySelector(`[aria-label="${n}"]`)?.getBoundingClientRect().top ?? -1));
  expect(order[0] < order[1] && order[1] < order[2], `stacked in order: ${order.join(', ')}`);
  expect((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'no sideways scroll on a phone');
  await shot(page, '3-phone');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('✓ the home end to end');
