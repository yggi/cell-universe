// The probe end to end (decision 099), run by hand, not by verify: it needs Chromium and takes about 40 s. A fake L6max
// on Web MIDI (its three ports as Zoom's manual names them on macOS) and on USB audio (14 channels, as its manual says),
// and a fake Circuit Tracks on Web MIDI cabled into the L6max's CH 1. The mixer is a model driven by the control changes
// sent to it: CH 1 hears the Circuit Tracks while its note sounds; AUX 1 is cabled back into the Circuit Tracks, so AUX 1
// raised on CH 1 feeds back and keeps sounding; SUB MIX is cabled through a pedal into CH 3, taken before the fader; AUX 2
// goes nowhere the computer hears. Checks probes it: the Circuit Tracks found on CH 1, the loop found and lowered at once
// by the guard, SUB MIX found returning on CH 3 before the fader, AUX 2 on nothing; the mixer left with every level and
// send off; the routes it found drawn on the graph dashed; captured as a new setup with its routes, the captures in a
// table; then verified against the capture. Checks is decision 109's page: tiers of rows, a row chosen shown beside.
// SHOTS=<dir> keeps pictures.
//   node tools/probe/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

function fakes() {
  const sent = (window.__sent = []);
  const core = import('/src/core/index.ts');
  // the mixer's controls as sent, by id; the Circuit Tracks' note; the loop through AUX 1, once it has started
  const values = {};
  let note = false;
  let loop = false;
  const v = (id) => values[id] ?? 0;
  /** Each of the 14 USB channels' amplitude now: the inputs as they reach the mixer, before its faders. */
  const amps = () => {
    if (v('aux-1-1') > 0 && note) loop = true;
    if (!(v('aux-1-1') > 0)) loop = false;
    const dry = note ? 0.1 : 0;
    const out = new Array(14).fill(0);
    out[0] = loop ? 0.5 : dry;
    // SUB MIX through a pedal into CH 3, taken before CH 1's fader
    out[2] = v('sub-mix-1') > 0 && (dry || loop) ? 0.05 : 0;
    return out;
  };
  const gains = (window.__gains = []);
  const update = () => {
    const a = amps();
    for (const g of gains) g.forEach((node, k) => node.gain.setValueAtTime(a[k], node.context.currentTime));
  };

  // the L6max's USB audio: a stand-in stream whose track says 14 channels; the context that opens it gets the model's
  // channels merged in its own graph (Chromium carries no more than two through a MediaStream)
  const devices = [
    { deviceId: 'l6-in', kind: 'audioinput', label: 'ZOOM L6max', groupId: 'l6' },
    { deviceId: 'l6-out', kind: 'audiooutput', label: 'ZOOM L6max', groupId: 'l6' },
  ];
  navigator.mediaDevices.enumerateDevices = async () => devices;
  navigator.mediaDevices.getUserMedia = async () => {
    const stream = new MediaStreamAudioDestinationNode(new AudioContext()).stream;
    const track = stream.getAudioTracks()[0];
    const settings = track.getSettings.bind(track);
    track.getSettings = () => ({ ...settings(), channelCount: window.__mic ? 1 : 14, deviceId: 'l6-in' });
    Object.defineProperty(track, 'label', { value: 'ZOOM L6max' });
    stream.__fake = true;
    return stream;
  };
  const source = AudioContext.prototype.createMediaStreamSource;
  AudioContext.prototype.createMediaStreamSource = function (stream) {
    if (!stream.__fake) return source.call(this, stream);
    const merge = this.createChannelMerger(14);
    const g = [];
    for (let k = 0; k < 14; k++) {
      const o = new OscillatorNode(this, { frequency: 220 + 20 * k });
      const gain = new GainNode(this, { gain: 0 });
      o.connect(gain).connect(merge, 0, k);
      o.start();
      g.push(gain);
    }
    gains.push(g);
    update();
    return merge;
  };

  const listeners = new Map();
  const port = (id, name, type, maker, send) => {
    const p = {
      id,
      name,
      manufacturer: maker,
      type,
      state: 'connected',
      connection: 'open',
      addEventListener: (_t, l) => listeners.set(l, id),
      removeEventListener: (_t, l) => listeners.delete(l),
      open: async () => p,
      close: async () => p,
      send: (data) => (sent.push([id, ...data]), send?.([...data])),
      clear() {},
    };
    return p;
  };
  const deliver = (id, bytes) => setTimeout(() => listeners.forEach((at, l) => at === id && l({ data: new Uint8Array(bytes) })), 5);
  const names = ['L6max MIDI I/O Port', 'L6max Mixer Control Port', 'for L6 Editor Port'];
  const mixer = async (b) => {
    if ((b[0] & 0xf0) !== 0xb0) return;
    const { L6MAX_CONTROLS } = await core;
    const c = L6MAX_CONTROLS.find((x) => x.cc === b[1]);
    if (c) values[c.id] = b[2];
    update();
  };
  const tracks = async (b) => {
    if ((b[0] & 0xf0) === 0x90 && b[2] > 0) note = true;
    else if ((b[0] & 0xf0) === 0x80 || ((b[0] & 0xf0) === 0x90 && b[2] === 0)) note = false;
    update();
    if (b.slice(0, 7).join(',') === '240,0,32,41,1,100,64') {
      const { initialPatch, patchSysex } = await core;
      deliver('ct-in', [...patchSysex(initialPatch(), b[7])]);
    }
  };
  const inputs = new Map(names.map((n, i) => [`in${i + 1}`, port(`in${i + 1}`, n, 'input', 'ZOOM Corporation')]));
  const outputs = new Map(names.map((n, i) => [`out${i + 1}`, port(`out${i + 1}`, n, 'output', 'ZOOM Corporation', i === 1 ? mixer : undefined)]));
  inputs.set('ct-in', port('ct-in', 'Circuit Tracks MIDI', 'input', 'Focusrite A.E. Ltd'));
  outputs.set('ct-out', port('ct-out', 'Circuit Tracks MIDI', 'output', 'Focusrite A.E. Ltd', tracks));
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

  step('the devices view: the L6max and the Circuit Tracks found, both added');
  await page.goto(`http://localhost:${port}/#/devices`);
  for (const name of ['Circuit Tracks', 'L6max']) {
    const card = page.locator('article.cell-ui-fold.fresh').filter({ hasText: name }).first();
    await card.waitFor({ timeout: 30000 });
    await card.getByRole('button', { name: /^Add/ }).first().click();
    await page.waitForTimeout(1000);
  }

  step('Checks, of what is plugged in: the Circuit Tracks played, the L6max listened to and set');
  await page.goto(`http://localhost:${port}/#/checks`);
  const detail = page.getByRole('complementary', { name: 'The check chosen' });
  // each tier a line that opens into its checks (decision 158): every one opened before a row is looked for
  const opened = async () => {
    const closed = page.locator('.tiers article.cell-ui-fold button.toggle[aria-expanded="false"]');
    while (await closed.count()) await closed.first().click();
  };
  const row = (name) => page.locator('tr[data-key]').filter({ hasText: name }).first();
  const tab = async (name) => (await page.getByRole('group', { name: 'What the checks do' }).getByRole('button', { name, exact: true }).click(), await opened());
  await opened();
  await row('Audio paths').click();
  await detail.getByText(/Plays Circuit Tracks/).waitFor({ timeout: 10000 });
  expect((await detail.innerText()).includes('listens on LiveTrak L6max'), 'listens on the L6max');
  expect(await detail.getByText(/Set LiveTrak L6max's levels and sends/).isVisible(), 'the mixer offered');
  for (const t of ['Device', 'Wire', 'Interplay']) expect(await page.getByRole('article', { name: t }).isVisible(), `the ${t.toLowerCase()} tier listed`);
  await shot(page, '1-checks');

  step('what this computer hears, listened to: the L6max opened at its 14 channels, not yet told from a microphone');
  await row('What this computer hears').click();
  await detail.getByRole('button', { name: 'Listen', exact: true }).click();
  await detail.locator('ul.says li').first().waitFor({ timeout: 10000 });
  const heard0 = await detail.locator('ul.says li').allInnerTexts();
  expect(
    heard0.some((s) => s.startsWith('LiveTrak L6max is opened as “ZOOM L6max”, 14 channels')) && heard0.some((s) => s.startsWith('Probe to be sure')),
    `opened at 14 channels, a probe to be sure: ${heard0.join(' | ')}`,
  );

  step('probed: the room said safe, every phase run');
  await row('Audio paths').click();
  await detail.getByRole('button', { name: 'Probe', exact: true }).click();
  const dialog = page.locator('dialog.dialog');
  await dialog.getByText(/Master, monitor and phones down/).waitFor({ timeout: 5000 });
  await dialog.getByRole('button', { name: 'Probe', exact: true }).click();
  await detail.locator('ul.says li').first().waitFor({ timeout: 90000 });
  await page.waitForFunction(() => !document.querySelector('[aria-label="How far along"]'), null, { timeout: 90000 });
  const says = await detail.locator('ul.says').first().locator('li').allInnerTexts();
  const has = (re, what) =>
    expect(
      says.some((s) => re.test(s)),
      `${what}:\n  ${says.join('\n  ')}`,
    );
  has(/^Circuit Tracks is heard on LiveTrak L6max Input 1\.$/, 'the Circuit Tracks heard on CH 1 alone');
  has(/^AUX 1 from CH 1 comes back on CH 1 itself/, 'AUX 1 a loop through the Circuit Tracks');
  has(/^AUX 1 on CH 1 ran away on LiveTrak L6max Input 1: lowered at once\.$/, 'the loop lowered by the guard');
  has(/^AUX 2 from CH 1 came back on nothing/, 'AUX 2 heard nowhere');
  has(/^SUB MIX returns on LiveTrak L6max Input 3, taken before the fader\.$/, 'SUB MIX back on CH 3, pre-fader');
  const proposed = await detail.locator('.found li .what').allInnerTexts();
  expect(
    JSON.stringify(proposed) === JSON.stringify(['Circuit Tracks → LiveTrak L6max (INPUT 1)', 'LiveTrak L6max (AUX SEND 1) → Circuit Tracks']),
    `the routes it found: ${proposed.join(' | ')}`,
  );
  const verdict = await row('Audio paths').locator('.cell-ui-dot').getAttribute('class');
  expect(/warn/.test(verdict ?? ''), `its row's dot warns of the loop: ${verdict}`);
  const last = await page.evaluate(async () => {
    const { L6MAX_CONTROLS } = await import('/src/core/index.ts');
    const at = {};
    for (const [id, s, cc, val] of window.__sent) if (id === 'out2' && (s & 0xf0) === 0xb0) at[L6MAX_CONTROLS.find((c) => c.cc === cc)?.id] = val;
    return at;
  });
  const left = Object.entries(last).filter(([id, val]) => /^(level|aux-1|aux-2|sub-mix)-\d$/.test(id) && val !== 0);
  expect(Object.keys(last).length > 0 && !left.length, `the mixer left with every level and send off: ${left.map(([k, x]) => `${k}=${x}`).join(', ')}`);
  await shot(page, '2-probed');
  await row('What this computer hears').click();
  const heard1 = await detail.locator('ul.says li').allInnerTexts();
  expect(heard1.includes('LiveTrak L6max heard Circuit Tracks on one channel alone: its own lines, not a microphone.'), `the L6max told from a microphone: ${heard1.join(' | ')}`);

  step('the graph of what is plugged in: the two routes found drawn dashed, labelled found');
  await page.goto(`http://localhost:${port}/#/setups/now`);
  await page.locator('g.wire[data-state="found"]').first().waitFor({ timeout: 15000 });
  expect((await page.locator('g.wire[data-state="found"]').count()) === 2, `two found wires on the graph: ${await page.locator('g.wire[data-state="found"]').count()}`);
  await shot(page, '3-graph-found');

  step('captured as a new setup, its routes on its page');
  await page.goto(`http://localhost:${port}/#/checks`);
  await opened();
  await tab('Capture');
  await row('Audio paths').click();
  await detail.getByLabel("The setup's title").fill('Probed');
  // what it would change shown before it is kept (decision 111): a new setup, its two routes, where each device is heard
  const delta = detail.getByRole('table', { name: 'What a capture changes' });
  await delta.waitFor({ timeout: 5000 });
  const changes = await delta.locator('tr').allInnerTexts();
  expect(
    changes.some((r) => /A new setup/.test(r) && /Probed/.test(r)) && changes.some((r) => /^2 cables/.test(r)) && changes.some((r) => /Circuit Tracks heard on/.test(r)),
    `the capture's changes shown first:\n${changes.join('\n')}`,
  );
  await shot(page, '4-before-capture');
  await detail.getByRole('button', { name: 'Capture', exact: true }).click();
  await page.waitForURL(/#\/checks\/setups\/probed/, { timeout: 10000 });
  const text = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('setups');
    return (await (await dir.getFileHandle('probed.md')).getFile()).text();
  });
  expect(/cables:/.test(text) && /#input-1\]\]/.test(text) && /#aux-1\]\]/.test(text), `the cables on the page:\n${text}`);
  // the map a page beside the setup's (decision 111)
  const map = await page.evaluate(async () => {
    const dir = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('setups')).getDirectoryHandle('probed');
    return (await (await dir.getFileHandle('routing.md')).getFile()).text();
  });
  expect(
    /^format: routing-map@1$/m.test(map) && /^setup: .*\[\[setups\/probed\]\]/m.test(map) && /^heard:$/m.test(map) && /^sends:$/m.test(map),
    `the routing map's page:\n${map}`,
  );
  await page.locator('.tiers article.cell-ui-fold').first().waitFor({ timeout: 10000 });
  await opened();
  await row('Audio paths').waitFor({ timeout: 10000 });
  const kept = await row('Audio paths').innerText();
  expect(/heard/.test(kept) && /Probed · routing/.test(kept), `the capture in the table, on its page: ${kept}`);
  const online = await page
    .locator('tr[data-key]')
    .filter({ hasText: /^Devices/ })
    .first()
    .innerText();
  const wired = await page
    .locator('tr[data-key]')
    .filter({ hasText: /^Wires/ })
    .first()
    .innerText();
  expect(
    /2 devices/.test(online) && /its page/.test(online) && /2 cables/.test(wired) && /its page/.test(wired),
    `the setup's page as the devices' and wires' capture: ${online} | ${wired}`,
  );
  await shot(page, '5-captures');

  step('verified against the capture');
  await tab('Verify');
  await row('Audio paths').click();
  await detail.getByRole('button', { name: 'Verify', exact: true }).click();
  await dialog.getByRole('button', { name: 'Probe', exact: true }).click();
  await page.waitForFunction(() => document.body.innerText.includes('is where it was'), null, { timeout: 60000 });
  const verified = await detail.locator('ul.says').first().locator('li').allInnerTexts();
  expect(
    verified.some((s) => s === 'Circuit Tracks is where it was: LiveTrak L6max Input 1.'),
    `the Circuit Tracks where it was: ${verified.join(' | ')}`,
  );
  await shot(page, '5-verified');

  step("the input swapped for one channel, as a tablet's microphone in its place: warned");
  await page.evaluate(() => (window.__mic = true));
  await tab('Evaluate');
  await row('What this computer hears').click();
  await detail.getByRole('button', { name: 'Listen', exact: true }).click();
  await page.waitForFunction(() => document.body.innerText.includes('its USB audio gives 14'), null, { timeout: 10000 });
  const heard2 = await detail.locator('ul.says li').allInnerTexts();
  expect(
    heard2[0] === "LiveTrak L6max gives 1 channel; its USB audio gives 14: probably not it, but a microphone or the system's default input.",
    `a microphone warned first: ${heard2.join(' | ')}`,
  );
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('✓ probe end to end');
