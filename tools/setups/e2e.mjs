// Setups end to end (decision 048), run by hand, not by verify: it needs Chromium and takes about 25 s. Web MIDI is
// stubbed with a fake "Circuit Tracks MIDI" that answers the Current Patch Dump Request (Programmer's Reference Guide
// v3, p. 14), and the audio devices with a fake "Scarlett 2i2 USB" whose input sounds for half a second each time the
// Circuit Tracks is sent a note while `window.__cable` is true: a cable from its output to the Scarlett's input. Both are
// added as pages; the current setup is checked and saved; a route from the Circuit Tracks to the Scarlett is declared
// and checked, then checked again with the cable pulled, and the failure is narrowed in words. SHOTS=<dir> keeps pictures.
//   node tools/setups/e2e.mjs            (starts Vite on a free port, and stops it)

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
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  const graph = page.locator('.graph').first();
  if (await graph.count()) await graph.screenshot({ path: `${process.env.SHOTS}/${name}-graph.png` });
};
const expect = (ok, what) => ok || fail.push(what);
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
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

  step('the current setup: both devices, their USB wires, checked');
  await page.goto(`http://localhost:${port}/#/setups`);
  await page.getByRole('button', { name: 'Check all' }).waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Check all' }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('Checking…'), null, { timeout: 15000 });
  const usb = await page.locator('.wires li').allInnerTexts();
  expect(usb.filter((t) => /^CHECKED/i.test(t) && /MIDI/.test(t)).length === 2, `both MIDI wires checked by the probe: ${usb.join(' | ')}`);
  // the Scarlett is the computer's own interface (cell-universe#80): no USB wires of its own, its jacks the computer's
  expect(!usb.some((t) => /Scarlett/.test(t)), `no USB wires for the Scarlett: ${usb.join(' | ')}`);
  const ports = await page.locator('.svelte-flow__node[data-id="computer"] .row').allInnerTexts();
  expect(ports.includes('Scarlett 2i2 USB inputs') && ports.includes('USB'), `the Scarlett's inputs among the computer's rows: ${ports.join(' | ')}`);
  await shot(page, '1-current');

  step('saved as Studio; a route from the Circuit Tracks to the Scarlett declared');
  await page.locator('form.save input').fill('Studio');
  await page.getByRole('button', { name: 'Save as a setup' }).click();
  await page.waitForURL(/#\/setups\/setups\/studio/, { timeout: 10000 });
  await page.locator('form.add select[aria-label="Route from"]').selectOption({ label: 'Circuit Tracks' });
  await page.locator('form.add select[aria-label="Route to"]').selectOption({ label: 'Scarlett 2i2 USB' });
  await page.locator('form.add input[aria-label="Its input"]').fill('inputs 1/2');
  await page.getByRole('button', { name: 'Add a route' }).click();
  const route = page.locator('.wires li').filter({ hasText: 'Circuit Tracks → Scarlett 2i2 USB (inputs 1/2)' });
  await route.waitFor({ timeout: 10000 });

  step('the route checked: a drum played, heard at the Scarlett');
  await route.getByRole('button', { name: 'Play and listen' }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('Checking…'), null, { timeout: 15000 });
  expect(/^CHECKED/i.test(await route.innerText()), `the route checked: ${await route.innerText()}`);
  const notes = await page.evaluate(() => window.__sent.filter((b) => (b[0] & 0xf0) === 0x90 && b[0] === 0x99 && b[1] === 60).length);
  expect(notes >= 1, `Drum 1 played on channel 10: ${notes} notes`);
  await shot(page, '2-checked');

  step('the graph: two nodes, the computer once, a USB cable one line, the route green with its signal moving, chosen to find it below');
  const nodes = await page.locator('.svelte-flow__node').count();
  expect(nodes === 2, `two nodes, the computer once and the Circuit Tracks: ${nodes}`);
  // the USB cable's two wires drawn as one line; each route a line of its own
  const drawnFor = async () => [await page.locator('g.wire').count(), (await page.locator('.wires li').count()) - 1];
  const [drawnWires, listed] = await drawnFor();
  expect(drawnWires === listed, `a line for the USB cable and each route: ${drawnWires} drawn, ${listed} expected`);
  const cable = page.locator('g.wire[data-wire="audio:cable:devices/circuit-tracks>computer:outputs.audio.out>devices/scarlett-2i2-usb#inputs.audio.in"]');
  expect(await cable.evaluate((g) => g.classList.contains('verified') && !!g.querySelector('animateMotion')), 'the route drawn verified, its signal moving');
  await cable.locator('path').first().dispatchEvent('click');
  await page.waitForTimeout(300);
  expect(await route.evaluate((li) => li.classList.contains('selected')), 'the route chosen on the graph, marked in the list');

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
  expect(await usbWire.evaluate((g) => g.classList.contains('selected')), 'the USB cable chosen');
  expect(
    await page.locator('.wires li[data-wire="midi:usb:computer>devices/circuit-tracks"]').evaluate((li) => li.classList.contains('selected')),
    "the cable's first wire marked in the list",
  );
  await shot(page, '2b-jacks');

  step('the cable pulled: checked again, the failure in words');
  await page.evaluate(() => (window.__cable = false));
  await route.getByRole('button', { name: 'Play and listen' }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('Checking…'), null, { timeout: 15000 });
  const said = await route.innerText();
  expect(/^FAILED/i.test(said), `the route failed: ${said}`);
  expect(said.includes('Circuit Tracks answers MIDI and was played, but no sound from Circuit Tracks reached Scarlett 2i2 USB'), `the finding: ${said}`);
  expect(said.includes("Circuit Tracks' output, its level, or Scarlett 2i2 USB's input"), `narrowed to the one wire into the computer's Scarlett: ${said}`);
  expect(await cable.evaluate((g) => g.classList.contains('failed')), 'the route drawn failed');
  await shot(page, '3-failed');

  step("a route drawn from the Circuit Tracks' headphones to the Scarlett's inputs: added at once, its jacks named");
  await ctNode.locator('.svelte-flow__handle[data-handleid="headphones.audio.out"]').click();
  await page.locator('.svelte-flow__node[data-id="computer"] .svelte-flow__handle[data-handleid="devices/scarlett-2i2-usb#inputs.audio.in"]').click();
  const phones = page.locator('.wires li').filter({ hasText: 'Circuit Tracks (Headphones) → Scarlett 2i2 USB (Inputs)' });
  await phones.waitFor({ timeout: 10000 });
  for (let i = 0; i < 50 && new Set(await drawnFor()).size > 1; i++) await page.waitForTimeout(100);
  const [onGraph, inList] = await drawnFor();
  expect(onGraph === inList, `the drawn route drawn and listed: ${onGraph} drawn, ${inList} listed`);

  step('the places kept on the page, then back to columns');
  // the route's row below scrolled the page: the graph brought back before its node is dragged
  await page.locator('.graph').first().scrollIntoViewIfNeeded();
  const box = await ctNode.locator('.head').boundingBox();
  await page.mouse.move(box.x + 60, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y - 120, { steps: 8 });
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

  step("the Circuit Tracks' MIDI Thru used as a duplicate of its Out: written on the page, its anchor's way changed");
  await page.getByLabel("Circuit Tracks's MIDI Thru used as").selectOption('duplicate');
  for (let t = Date.now(); !(await studio()).includes('mode: duplicate');) {
    if (Date.now() - t > 10000) throw new Error('the mode never written');
    await page.waitForTimeout(100);
  }
  const moded = await studio();
  expect(moded.includes('jack: midi-thru') && moded.includes('device: "[[devices/circuit-tracks]]"'), `the mode written:\n${moded}`);

  const text = await studio();
  expect(
    text.includes('kind: setup') && text.includes('from: "[[devices/circuit-tracks]]"') && text.includes('in: inputs 1/2') && text.includes('out: Headphones'),
    `the page as written:\n${text}`,
  );
  console.log(text);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('✓ setups end to end');
