// The device probe end to end (decision 101), run by hand, not by verify: it needs Chromium and takes about 60 s. Two
// unknown devices on Web MIDI, taken by the generic driver, and a "Scarlett 2i2 USB" that hears both:
// - "Probe Synth" answers the Universal Device Inquiry as no driver's device, sounds on channel 3 only, an octave up
//   from program 2, nothing at program 4, brighter with CC 74 (its other CCs do nothing), and echoes each program
//   change it is sent;
// - "FX Pedal" passes a tone played from the computer's output, quieter with CC 7 at 0.
// The synth is probed as an instrument (its channel found, 4 programs, CCs 70 to 75), captured, its CC 74 then broken
// and verify warning of it; its CC sweep then run alone (decision 139), asking nothing and switching no program; the
// pedal probed as an effect played through by a tone. SHOTS=<dir> keeps pictures.
//   node tools/device-probe/e2e.mjs        (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

function fakes() {
  const synth = { note: false, program: 0, cc: {}, broken: false };
  const pedal = { tone: false, cc: {} };
  window.__synth = synth;
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();
  const voice = (hz) => {
    const o = new OscillatorNode(ctx, { frequency: hz });
    const g = new GainNode(ctx, { gain: 0 });
    o.connect(g).connect(dest);
    o.start();
    return { o, g };
  };
  const s = voice(250);
  const p = voice(440);
  // which oscillators are the fakes' own: any other started is the app's tone through the pedal
  const own = new Set([s.o, p.o]);
  const update = () => {
    void ctx.resume();
    const bright = !synth.broken && (synth.cc[74] ?? 64) > 100;
    const hz = (synth.program >= 1 ? 500 : 250) * (bright ? 4 : 1);
    s.o.frequency.setValueAtTime(hz, ctx.currentTime);
    s.g.gain.setValueAtTime(synth.note && synth.program !== 3 ? 0.1 : 0, ctx.currentTime);
    p.g.gain.setValueAtTime(pedal.tone ? ((pedal.cc[7] ?? 100) === 0 ? 0.005 : 0.05) : 0, ctx.currentTime);
  };
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...a) {
    if (!own.has(this) && this.context !== ctx) {
      pedal.tone = true;
      update();
      const stop = this.stop.bind(this);
      this.stop = (...b) => ((pedal.tone = false), update(), stop(...b));
    }
    return start.apply(this, a);
  };
  window.__update = update;

  const devices = [
    { deviceId: 'card-in', kind: 'audioinput', label: 'Scarlett 2i2 USB', groupId: 'g' },
    { deviceId: 'card-out', kind: 'audiooutput', label: 'Scarlett 2i2 USB', groupId: 'g' },
  ];
  navigator.mediaDevices.enumerateDevices = async () => devices;
  navigator.mediaDevices.getUserMedia = async () => new MediaStream(dest.stream.getAudioTracks().map((t) => t.clone()));

  const sent = (window.__sent = []);
  const listeners = new Map();
  const deliver = (id, bytes) => setTimeout(() => listeners.forEach((at, l) => at === id && l({ data: new Uint8Array(bytes) })), 5);
  const port = (id, name, type, send) => {
    const it = {
      id,
      name,
      manufacturer: 'Nobody',
      type,
      state: 'connected',
      connection: 'open',
      addEventListener: (_t, l) => listeners.set(l, id),
      removeEventListener: (_t, l) => listeners.delete(l),
      open: async () => it,
      close: async () => it,
      send: (data) => (sent.push([id, ...data]), send?.([...data])),
      clear() {},
    };
    return it;
  };
  const synthOut = (b) => {
    if (b[0] === 0xf0 && b[1] === 0x7e && b[3] === 0x06 && b[4] === 0x01)
      // 7D's family 0x7f: no driver's, so its read as it connects (decision 173) hands it to none (family 1 is microcell's)
      deliver('synth-in', [0xf0, 0x7e, 0x00, 0x06, 0x02, 0x7d, 0x7f, 0x00, 0x02, 0x00, 0x01, 0x00, 0x00, 0x00, 0xf7]);
    const kind = b[0] & 0xf0;
    const ch = (b[0] & 0x0f) + 1;
    if (ch !== 3) return;
    if (kind === 0x90 && b[2] > 0) synth.note = true;
    else if (kind === 0x80 || kind === 0x90) synth.note = false;
    else if (kind === 0xc0) {
      synth.program = b[1];
      deliver('synth-in', [0xc2, b[1]]);
    } else if (kind === 0xb0) synth.cc[b[1]] = b[2];
    update();
  };
  const pedalOut = (b) => {
    if ((b[0] & 0xf0) === 0xb0 && (b[0] & 0x0f) === 0) pedal.cc[b[1]] = b[2];
    update();
  };
  const inputs = new Map([
    ['synth-in', port('synth-in', 'Probe Synth', 'input')],
    ['pedal-in', port('pedal-in', 'FX Pedal', 'input')],
  ]);
  const outputs = new Map([
    ['synth-out', port('synth-out', 'Probe Synth', 'output', synthOut)],
    ['pedal-out', port('pedal-out', 'FX Pedal', 'output', pedalOut)],
  ]);
  const access = { inputs, outputs, sysexEnabled: true, onstatechange: null, addEventListener() {}, removeEventListener() {} };
  navigator.requestMIDIAccess = async () => access;
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d.name === 'midi' ? Promise.resolve({ state: 'granted' }) : query(d));
}

const fail = [];
const expect = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakes);

  step('the devices view: the synth, the pedal and the Scarlett added');
  await page.goto(`http://localhost:${port}/#/devices`);
  for (const name of ['Probe Synth', 'FX Pedal']) {
    const card = page.locator('article.cell-ui-fold.fresh').filter({ hasText: name }).first();
    await card.waitFor({ timeout: 30000 });
    await card.getByRole('button', { name: /^Add/ }).first().click();
    await page.waitForTimeout(800);
  }
  // the Scarlett, which no driver of its own claims, is this computer's: kept from its Edit › Audio (decision 167)
  await page.goto(`http://localhost:${port}/#/devices/computer/~manage/audio`);
  await page.getByRole('list', { name: 'Its interfaces' }).getByRole('listitem').filter({ hasText: 'Scarlett 2i2 USB' }).getByRole('button', { name: 'Keep a page' }).click();
  await page.waitForTimeout(800);

  step('the device probe of the synth: an instrument, its channel found, 4 programs, CCs 70 to 75');
  await page.goto(`http://localhost:${port}/#/probe`);
  await page.getByRole('link', { name: 'Probe Synth' }).click();
  await page.getByLabel('Probe as').waitFor({ timeout: 10000 });
  expect((await page.getByLabel('Probe as').inputValue()) === 'synthesizer', 'probed as a synthesizer, its driver’s voice');
  await page.getByLabel('Programs', { exact: true }).fill('4');
  await page.getByLabel('CCs from').fill('70');
  await page.getByLabel('CCs to').fill('75');
  const dialog = page.locator('dialog.dialog');
  // its steps (decision 158): Probe while none ran, "Probe again" once it did
  const probeButton = () => page.getByRole('group', { name: 'Its steps' }).getByRole('button', { name: /^Probe(: Again)?$/ });
  // what it found, each tier a line opened into what it said
  const said = async () => {
    const closed = page.locator('section[aria-label="What it found"] button.toggle[aria-expanded="false"]');
    while (await closed.count()) await closed.first().click();
    return page.locator('ul.says li').allInnerTexts();
  };
  // its plan, opened to change it
  const plan = async () => {
    const t = page.locator('article[aria-label="Its plan"] button.toggle');
    if ((await t.getAttribute('aria-expanded')) === 'false') await t.click();
  };
  const probe = async () => {
    await probeButton().click();
    await dialog.getByText(/Anything not saved on it is lost/).waitFor({ timeout: 5000 });
    await dialog.getByRole('button', { name: 'Probe', exact: true }).click();
    await page.getByText('What it found').waitFor({ timeout: 120000 });
    await page.waitForFunction(() => !document.body.innerText.includes(' of 3') || document.querySelector('button.primary'), null, { timeout: 120000 });
    await probeButton().and(page.locator(':not([disabled])')).waitFor({ timeout: 120000 });
    return said();
  };
  const says = await probe();
  const has = (lines, re, what) =>
    expect(
      lines.some((s) => re.test(s)),
      `${what}:\n  ${lines.join('\n  ')}`,
    );
  has(says, /^Probe Synth says it is /, 'it said who it is');
  has(says, /^Found to be an instrument and a control\.$/, 'its roles found: an instrument, and a control by what it sent');
  has(says, /^Probe Synth sounds on channel 3, heard on Scarlett 2i2 USB /, 'found on channel 3 alone');
  has(says, /^2 of 4 programs change its sound: 2, 3\.$/, 'programs 2 and 3 change it');
  has(says, /^1 program sounded nothing: 4\.$/, 'program 4 silent');
  has(says, /^1 of 6 CCs change its sound: CC 74\.$/, 'CC 74 alone changes it');
  has(says, /^Probe Synth sent \d+ messages: channel 3: program 0, 1, 2, 3/, 'its echoed program changes heard');
  const swept = await page.evaluate(() => window.__sent.filter((b) => b[0] === 'synth-out' && (b[1] & 0xf0) === 0xb0).map((b) => b[2]));
  expect(
    swept.every((c) => c >= 70 && c <= 75),
    `only CCs 70 to 75 sent: ${[...new Set(swept)].join(',')}`,
  );
  const last = await page.evaluate(() => window.__synth.cc);
  expect(
    Object.values(last).every((v) => v === 64),
    `each CC left at 64: ${JSON.stringify(last)}`,
  );
  has(says, /^Its notes sounded \d+ ms after they were sent, this input’s own latency in it\.$/, 'how late its notes sound, measured');
  const late = Number(says.find((x) => x.startsWith('Its notes sounded')).match(/(\d+) ms/)[1]);
  // the fake's notes are heard a block of its input late or none (0 ms, already its latency): kept where it differs
  if (late) await page.getByRole('button', { name: `Keep ${late} ms as its latency` }).click();
  await page.getByRole('button', { name: `Its latency is ${late} ms` }).waitFor({ timeout: 5000 });
  expect(true, `kept as its latency, ${late} ms (decision 106)`);
  await shot(page, '1-synth');

  step('captured, what it changes shown first, kept on a page beside the device; CC 74 broken; verify warns');
  await page.locator('article[aria-label="Its profile page"] button.toggle').click();
  await page.getByRole('table', { name: /What a capture changes/ }).waitFor({ timeout: 5000 });
  const delta = await page
    .getByRole('table', { name: /What a capture changes/ })
    .locator('tr')
    .allInnerTexts();
  expect(
    delta.some((r) => /Sounds on channel/.test(r) && /3/.test(r)),
    `what a capture changes (decision 111):\n${delta.join('\n')}`,
  );
  await page.getByRole('button', { name: 'Capture', exact: true }).click();
  await page.getByText('captured as its profile').waitFor({ timeout: 5000 });
  const profile = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
    for await (const [, h] of dir.entries())
      if (h.kind === 'directory')
        try {
          const t = await (await (await h.getFileHandle('profile.md')).getFile()).text();
          if (t.includes('Probe Synth')) return t;
        } catch {
          // not this one
        }
    return '';
  });
  expect(/^format: device-profile@1$/m.test(profile) && /^midi-channels: \[3\]$/m.test(profile) && /^as: synthesizer$/m.test(profile), `the profile's page:\n${profile}`);
  await page.getByText('its profile page').waitFor({ timeout: 5000 });
  await page.evaluate(() => (window.__synth.broken = true));
  await page.getByRole('button', { name: 'Verify', exact: true }).click();
  await dialog.getByRole('button', { name: 'Probe', exact: true }).click();
  await page.waitForFunction(() => document.body.innerText.includes('no longer change'), null, { timeout: 60000 });
  const verified = await said();
  has(verified, /^CC 74 no longer changes its sound\.$/, 'verify: CC 74 broken');
  has(verified, /^Probe Synth is heard where it was\.$/, 'verify: heard where it was');
  await shot(page, '2-verified');

  step('the CC sweep alone, on channel 3: no inquiry, no program change, its findings in Interplay alone (decision 139)');
  await page.evaluate(() => (window.__synth.broken = false));
  await plan();
  const parts = page.getByRole('group', { name: 'Its parts' });
  // a part is a chip pressed or not (decision 158)
  const part = async (name, on) => {
    const chip = parts.getByRole('button', { name: new RegExp(`^${name}`) });
    if (((await chip.getAttribute('aria-pressed')) === 'true') !== on) await chip.click();
  };
  for (const name of ['Who it is', 'Where it is heard', 'Programs']) await part(name, false);
  await page.getByLabel('Channel', { exact: true }).fill('3');
  await page.getByLabel('CCs from').fill('70');
  await page.getByLabel('CCs to').fill('75');
  const before = await page.evaluate(() => window.__sent.length);
  await probeButton().click();
  await dialog.getByRole('button', { name: 'Probe', exact: true }).click();
  await page.waitForFunction((n) => window.__sent.length >= n + 12, before, { timeout: 60000 });
  await probeButton().and(page.locator(':not([disabled])')).waitFor({ timeout: 120000 });
  const alone = await page.evaluate((n) => window.__sent.slice(n).filter((b) => b[0] === 'synth-out'), before);
  expect(!alone.some((b) => b[1] === 0xf0), 'no inquiry sent');
  expect(!alone.some((b) => (b[1] & 0xf0) === 0xc0), 'no program change sent');
  expect(
    alone.every((b) => b[1] === 0xb2 || (b[1] & 0xf0) === 0x90 || (b[1] & 0xf0) === 0x80),
    `only CCs and notes on channel 3: ${alone.map((b) => b[1].toString(16)).join(',')}`,
  );
  const tiers = (await page.locator('section[aria-label="What it found"] article .t').allInnerTexts()).filter((t) => t !== 'Latency');
  expect(tiers.length === 1 && /^interplay/i.test(tiers[0]), `its findings in Interplay alone: ${tiers.join(' | ')}`);
  has(await said(), /^1 of 6 CCs change its sound: CC 74\.$/, 'CC 74 alone changes it');
  await plan();
  await page.getByLabel('Channel', { exact: true }).fill('1');
  for (const name of ['Who it is', 'Where it is heard', 'Programs']) await part(name, true);

  step('the pedal: an effect played through by a tone from the computer, 0 programs, CC 7 alone');
  await page.goto(`http://localhost:${port}/#/probe`);
  const pedal = await page.getByRole('link', { name: 'FX Pedal' }).getAttribute('href');
  // its role said on its Manage › Device (decisions 158 and 214)
  await page.goto(`http://localhost:${port}/${pedal.replace('#/probe/', '#/devices/')}/~manage`);
  await page.getByRole('button', { name: 'Say its roles' }).click();
  await page.getByRole('group', { name: 'Its roles' }).getByLabel('Effect').check();
  // the person's word on its page, `roles:` (decision 102)
  await page.waitForFunction(
    async () => {
      const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
      for await (const [, h] of dir.entries()) {
        const t = h.kind === 'file' ? await (await h.getFile()).text() : '';
        if (t.includes('FX Pedal') && /^roles: \[effect\]$/m.test(t)) return true;
      }
      return false;
    },
    null,
    { timeout: 10000 },
  );
  expect(true, 'its role said on its page: roles: [effect]');
  await page.goto(`http://localhost:${port}/${pedal}`);
  await plan();
  await page.getByLabel('Probe as').selectOption('effect');
  await page.getByLabel('Played through by').selectOption({ label: "A tone from this computer's output" });
  await page.getByLabel('Programs', { exact: true }).fill('0');
  await page.getByLabel('CCs from').fill('7');
  await page.getByLabel('CCs to').fill('7');
  const fx = await probe();
  has(fx, /^FX Pedal passes sound, heard on Scarlett 2i2 USB /, 'the tone heard through it');
  has(fx, /^Through it: -?\d+\.\d dB, \d+ ms late\.$/, 'its gain and latency');
  has(fx, /^1 of 1 CCs change its sound: CC 7\.$/, 'CC 7 changes it');
  has(fx, /^Found to be an effect\.$/, 'found to be an effect');
  await shot(page, '3-pedal');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('✓ device probe end to end');
