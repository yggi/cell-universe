// A soundcheck end to end (decision 096), run by hand, not by verify: it needs Chromium and takes about 30 s. The fakes
// are the setups e2e's (tools/setups/e2e.mjs): a "Circuit Tracks MIDI" on Web MIDI and a "Scarlett 2i2 USB" whose input
// sounds each note the Circuit Tracks is sent, here at its pitch 20 cents sharp and at −26 dBFS, from note on to note off.
// Both added, a setup saved with a route from the Circuit Tracks to the Scarlett; its Soundcheck plays Synth 1 over four
// notes, finds them quiet and sharp, and keeps them as recordings and a crate. SHOTS=<dir> keeps pictures.
//   node tools/soundcheck/e2e.mjs        (starts Vite on a free port, and stops it)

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
    // the Scarlett's input: a sine at each note's pitch, 20 cents sharp, at −26 dBFS, sounding from note on to note off
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gate = ctx.createGain();
    gate.gain.value = 0;
    const dest = ctx.createMediaStreamDestination();
    osc.connect(gate).connect(dest);
    osc.start();
    window.__cable = true;
    const sound = (key, on) => {
      void ctx.resume();
      if (on) osc.frequency.setValueAtTime(440 * 2 ** ((key - 69 + 0.2) / 12), ctx.currentTime);
      gate.gain.setValueAtTime(on ? 0.05 : 0, ctx.currentTime);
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
        if ((b[0] & 0xf0) === 0x90 && b[2] > 0 && window.__cable) sound(b[1], true);
        else if ((b[0] & 0xf0) === 0x80 || ((b[0] & 0xf0) === 0x90 && b[2] === 0)) sound(b[1], false);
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

  step('a setup saved, a route from the Circuit Tracks to the Scarlett declared');
  await page.goto(`http://localhost:${port}/#/setups`);
  await page.locator('form.save input').waitFor({ timeout: 10000 });
  await page.locator('form.save input').fill('Studio');
  await page.getByRole('button', { name: 'Save as a setup' }).click();
  await page.waitForURL(/#\/setups\/setups\/studio/, { timeout: 10000 });
  await page.locator('form.add select[aria-label="Route from"]').selectOption({ label: 'Circuit Tracks' });
  await page.locator('form.add select[aria-label="Route to"]').selectOption({ label: 'Scarlett 2i2 USB' });
  await page.locator('form.add input[aria-label="Its input"]').fill('inputs 1/2');
  await page.getByRole('button', { name: 'Add a route' }).click();
  await page.locator('.wires li').filter({ hasText: 'Circuit Tracks → Scarlett 2i2 USB (inputs 1/2)' }).waitFor({ timeout: 10000 });

  step("the setup's Soundcheck: Synth 1, heard on the Scarlett as routed");
  await page.getByRole('button', { name: 'Soundcheck…' }).first().click();
  await page.waitForURL(/#\/soundcheck\/setups\/studio/, { timeout: 10000 });
  const voice = page.getByLabel('Voice');
  await voice.waitFor({ timeout: 10000 });
  const voices = await voice.locator('option').allInnerTexts();
  expect(
    voices.some((v) => v.includes('Synth 1')),
    `the Circuit Tracks' voices offered: ${voices.join(' | ')}`,
  );
  await voice.selectOption({ label: voices.find((v) => v.includes('Synth 1')) });
  await page.getByLabel('From').fill('C3');
  await page.getByLabel('to', { exact: true }).fill('C4');
  await page.getByLabel('every').fill('4');
  await page.getByLabel('Held').fill('400');
  await page.getByLabel('Ring').fill('100');
  const heard = await page.getByLabel('Heard on').locator('option').first().innerText();
  expect(heard.includes('as routed: Scarlett 2i2 USB'), `heard as routed: ${heard}`);
  await shot(page, '1-plan');

  step('four notes played and measured');
  await page.getByRole('button', { name: 'Play 4 notes' }).click();
  await page.getByText('What it found').waitFor({ timeout: 20000 });
  const rows = await page.locator('tbody tr').allInnerTexts();
  expect(!rows.some((r) => r.includes('Nothing heard')), `every note heard, none taking the last one's ring for its silence:\n${rows.join('\n')}`);
  expect(rows.length === 4, `four rows: ${rows.length}`);
  expect(rows[0].startsWith('C3'), `the first C3: ${rows[0]}`);
  const sent = await page.evaluate(() => window.__sent.filter((b) => (b[0] & 0xf0) === 0x90 && b[2] > 0).map((b) => b[1]));
  expect(JSON.stringify(sent.slice(-4)) === '[48,52,56,60]', `the notes sent: ${sent.join(',')}`);
  const says = await page.locator('ul.says li').allInnerTexts();
  expect(
    says.some((s) => s.includes('turn up about')),
    `quiet, turn up: ${says.join(' | ')}`,
  );
  expect(
    says.some((s) => s.includes('sharp on average')),
    `20 cents sharp on average: ${says.join(' | ')}`,
  );
  const cents = await page.locator('tbody tr td:nth-child(4)').allInnerTexts();
  expect(
    cents.every((c) => Math.abs(Number(c) - 20) <= 3),
    `each about +20 cents: ${cents.join(', ')}`,
  );
  await shot(page, '2-found');

  step('kept as recordings and a crate');
  await page.getByRole('button', { name: 'Keep the notes heard' }).click();
  await page.waitForFunction(() => /Kept \d+ notes?/.test(document.body.innerText), null, { timeout: 10000 });
  const kept = /Kept (\d+) notes?/.exec(await page.locator('body').innerText())[1];
  expect(kept === '4', `four notes kept: ${kept}, of\n${rows.join('\n')}`);
  const files = await page.evaluate(async () => {
    const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const list = async (dir, at) => {
      const out = [];
      for await (const [name, h] of dir.entries()) out.push(...(h.kind === 'directory' ? await list(h, `${at}${name}/`) : [`${at}${name}`]));
      return out;
    };
    return list(lib, '');
  });
  const sampled = files.filter((f) => f.startsWith('recordings/sampled/'));
  expect(sampled.filter((f) => f.endsWith('.wav')).length === 4 && sampled.filter((f) => f.endsWith('.md')).length === 4, `four recordings: ${sampled.join(', ')}`);
  expect(
    files.some((f) => f.startsWith('crates/') && f.includes('synth-1')),
    `a crate of them: ${files.filter((f) => f.startsWith('crates/')).join(', ')}`,
  );
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('✓ soundcheck end to end');
