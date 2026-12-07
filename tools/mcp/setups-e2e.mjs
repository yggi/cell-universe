// The agent's setup tools end to end (decision 064), by hand, not by verify (about 40 s): Vite serves the app, the
// bridge is started as a client starts it, a fake Circuit Tracks on Web MIDI that answers its patch request and a fake
// Scarlett 2i2 whose input sounds while the Circuit Tracks is sent a note and `window.__cable` is in (as
// tools/setups/e2e.mjs). Both added, the tab linked; then over stdio: a note played by number on a part, the current
// setup read and checked, what the Circuit Tracks sends heard by channel while "the person" plays it, the setup saved,
// the way for its audio to the computer found missing and a cable proposed, the proposal added as a route, checked,
// failed with the cable pulled and narrowed in words, the path then blocked there, a jack's mode set, the route taken
// off, and each undone (decisions 064 and 065).
//   node tools/mcp/setups-e2e.mjs

import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));
const dir = mkdtempSync(join(tmpdir(), 'setups-agent-e2e-'));

// the bridge, as a client starts it, waiting 12 s for an answer
const bridgePort = 47200 + Math.floor(Math.random() * 500);
const bridge = spawn(process.execPath, ['tools/mcp/bridge.mjs'], {
  env: { ...process.env, CELL_UNIVERSE_PORT: String(bridgePort), CELL_UNIVERSE_CONFIG: join(dir, 'bridge.json'), CELL_UNIVERSE_WAIT_MS: '12000' },
  stdio: ['pipe', 'pipe', 'pipe'],
});
const got = [];
let out = '';
bridge.stdout.setEncoding('utf8').on('data', (c) => {
  out += c;
  for (let at; (at = out.indexOf('\n')) >= 0; out = out.slice(at + 1)) got.push(JSON.parse(out.slice(0, at)));
});
let err = '';
bridge.stderr.setEncoding('utf8').on('data', (c) => (err += c));
const waitFor = async (find, what, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 25))) {
    const v = await find();
    if (v !== undefined) return v;
  }
  throw new Error(`no ${what}`);
};
let nextId = 1;
const rpc = (method, params, ms) => {
  const id = nextId++;
  bridge.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }) + '\n');
  return waitFor(() => got.find((m) => m.id === id), `answer to ${method}`, ms);
};
/** A tool called; the promise of its result, so the page can be driven meanwhile. */
const call = (name, args = {}, meta) => rpc('tools/call', { name, arguments: args, ...(meta ? { _meta: meta } : {}) }, 60000).then((m) => m.result);
const text = (r) => r.content[0].text;
const field = (r, key) => new RegExp(`"${key}": ?"?([^",\\n]+)"?`).exec(text(r))?.[1];

const code = (await waitFor(() => /the code is (\S+)/.exec(err) ?? undefined, 'the bridge listening'))[1];
await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e', version: '0' } });
bridge.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const json = (r) => JSON.parse(text(r).split('\n\n').slice(1).join('\n\n'));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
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
    const deliver = (window.__deliver = (bytes) => setTimeout(() => listeners.forEach((l) => l({ data: new Uint8Array(bytes) })), 5));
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

  await page.goto(`http://localhost:${port}/#/devices`);
  await page.locator('section.card.fresh').filter({ hasText: 'Circuit Tracks' }).first().waitFor({ timeout: 30000 });
  for (const name of ['Circuit Tracks', 'Scarlett 2i2 USB']) {
    await page.locator('section.card.fresh').filter({ hasText: name }).getByRole('button', { name: /^Add/ }).click();
    await page.waitForTimeout(800);
  }
  await page.goto(`http://localhost:${port}/#/settings/agent`);
  const group = page.locator('#settings-agent');
  await group.getByLabel('Port').fill(String(bridgePort));
  await group.getByLabel('Code').fill(code);
  await group.getByRole('button', { name: 'Link', exact: true }).click();
  await group.getByText('Linked: the agent can use this tab’s tools.').waitFor({ timeout: 10000 });
  await waitFor(async () => ((await rpc('tools/list')).result.tools.some((t) => t.name === 'setup_paths') ? true : undefined), 'the setup tools listed');
  const sent = () => page.evaluate(() => window.__sent.length);
  const since = (from) => page.evaluate((from) => window.__sent.slice(from), from);

  // ── a note by number on a part, on its channel ────────────────────────────────────────────────────────────────────
  const ctrl = await call('device_controls', { device: 'devices/circuit-tracks' });
  check(!ctrl.isError && json(ctrl).parts.some((p) => p.label === 'Drums' && p.channel === 10), 'device_controls gives its parts and their channels');
  let from = await sent();
  const note = await call('device_send', { device: 'Circuit Tracks', note: 62, part: 'synth 2', length: 200 });
  check(!note.isError && JSON.stringify(await since(from)) === '[[145,62,100],[129,62,0]]', 'device_send plays note 62 on Synth 2’s channel 2');

  // ── the current setup read and checked ────────────────────────────────────────────────────────────────────────────
  const read = await call('setup_read');
  const r = json(read);
  check(
    !read.isError && r.nodes.some((n) => n.id === 'devices/circuit-tracks' && n.jacks.some((j) => j.id === 'inputs')) && r.wires.every((w) => w.state === 'unverified'),
    `setup_read: its devices, their jacks, each wire unverified: ${text(read).split('\n')[0]}`,
  );
  const checked = await call('setup_check');
  check(
    !checked.isError && json(checked).results.filter((x) => x.state === 'verified').length === 2,
    `setup_check verifies both MIDI wires by the probe: ${text(checked).split('\n')[0]}`,
  );

  // ── what the Circuit Tracks sends, heard while it is played ───────────────────────────────────────────────────────
  const listening = call('midi_listen', { device: 'Circuit Tracks', length: 1500, ask: 'Play a few pads on the Circuit Tracks' });
  await page.getByText('Play a few pads on the Circuit Tracks: the agent listens').first().waitFor({ timeout: 5000 });
  await page.evaluate(() => {
    for (const n of [36, 38, 42]) window.__deliver([0x94, n, 100]);
    window.__deliver([0xb4, 74, 30]);
  });
  const heard = await listening;
  check(!heard.isError && /channel 5: 3 notes \(.+\), controls CC 74/.test(text(heard)), `midi_listen hears 3 notes and a CC on channel 5: ${text(heard).split('\n')[0]}`);

  // ── saved; the way to the computer found missing and proposed ─────────────────────────────────────────────────────
  const saved = await call('setup_save', { title: 'Studio' });
  check(!saved.isError && json(saved).setup === 'setups/studio', `setup_save saves the current setup: ${text(saved).split('\n')[0]}`);
  const ways = await call('setup_paths', { from: 'Circuit Tracks', to: 'computer', signal: 'audio', setup: 'Studio' });
  const w = json(ways);
  const first = w.proposals?.[0];
  check(
    !ways.isError &&
      w.paths.length === 0 &&
      first &&
      first.adds === 1 &&
      first.steps[0].out === 'outputs.audio.out' &&
      first.steps[0].to === 'computer' &&
      first.steps[0].in === 'devices/scarlett-2i2-usb#inputs.audio.in',
    `setup_paths finds no path and proposes the Circuit Tracks’ outputs to the Scarlett’s inputs: ${text(ways).split('\n')[0]}`,
  );
  const added = await call('setup_add_route', {
    setup: 'Studio',
    from: 'Circuit Tracks',
    to: 'Scarlett 2i2 USB',
    signal: 'audio',
    out: 'outputs',
    in: 'inputs',
    note: 'to hear it',
  });
  const change = json(added).change;
  check(!added.isError && !!change, `setup_add_route adds it as the agent’s change ${change}`);
  const studio = await call('library_page', { name: 'setups/studio' });
  check(
    json(studio).frontmatter.routes?.some((x) => x.out === 'outputs' && x.in === 'inputs' && x.note === 'to hear it'),
    'the route is on the setup’s page, its jacks and note',
  );

  // ── checked, pulled, narrowed ─────────────────────────────────────────────────────────────────────────────────────
  // the Scarlett is the computer's own interface (cell-universe#80): the route ends at the computer, at its port
  const key = 'audio:cable:devices/circuit-tracks>computer:outputs.audio.out>devices/scarlett-2i2-usb#inputs.audio.in';
  const ok = await call('setup_check', { setup: 'Studio', wires: [key] });
  check(!ok.isError && json(ok).results[0]?.state === 'verified', `the route checked by a drum played and heard: ${text(ok).split('\n')[0]}`);
  await page.evaluate(() => (window.__cable = false));
  const bad = await call('setup_check', { setup: 'Studio', wires: [key] });
  const res = json(bad).results[0];
  check(
    res?.state === 'failed' && /Circuit Tracks' output, its level, or Scarlett 2i2 USB's input/.test(res.finding ?? res.detail ?? ''),
    `pulled, it fails and says where: ${res?.finding ?? res?.detail}`,
  );
  const blocked = json(await call('setup_paths', { from: 'devices/circuit-tracks', to: 'computer', signal: 'audio', setup: 'Studio' }));
  check(blocked.paths[0]?.blocked === 0 && blocked.paths[0].steps[0].state === 'failed', 'the path is there, blocked at the failed cable');
  const none = await call('setup_paths', { from: 'Scarlett 2i2 USB', to: 'Circuit Tracks', signal: 'midi' });
  check(none.isError === undefined || none.isError === false ? /no MIDI output/.test(text(none)) : false, `a device with no such jack is said: ${text(none).split('\n')[0]}`);

  // ── a jack's mode, a route taken off ───────────────────────────────────────────────────────────────────────────
  const mode = await call('setup_set_mode', { setup: 'Studio', device: 'Circuit Tracks', jack: 'MIDI Thru', mode: 'duplicate' });
  check(
    !mode.isError && json(await call('library_page', { name: 'setups/studio' })).frontmatter.modes?.[0]?.mode === 'duplicate',
    'setup_set_mode uses its MIDI Thru as a duplicate',
  );
  const wrongMode = await call('setup_set_mode', { setup: 'Studio', device: 'Circuit Tracks', jack: 'MIDI Thru', mode: 'merge' });
  check(wrongMode.isError && /its modes: Thru, Duplicate/.test(text(wrongMode)), 'a mode the driver doesn’t declare is refused');
  // the Circuit Tracks declares no parameters yet, so its setup loads nothing (decision 074): said, nothing sent
  const loaded = await call('setup_load', { setup: 'Studio' });
  check(loaded.isError && /loads nothing/.test(text(loaded)), `setup_load says a setup that loads nothing: ${text(loaded)}`);
  const removed = await call('setup_remove_route', { setup: 'Studio', wire: key });
  check(!removed.isError && !json(await call('library_page', { name: 'setups/studio' })).frontmatter.routes?.length, 'setup_remove_route takes the route off');
  await call('undo_change', { id: json(removed).change });
  await call('undo_change', { id: json(mode).change });

  // ── undone ────────────────────────────────────────────────────────────────────────────────────────────────────────
  const undone = await call('undo_change', { id: change });
  const after = await call('library_page', { name: 'setups/studio' });
  check(!undone.isError && !json(after).frontmatter.routes?.length, 'undo_change takes the route off again');
} finally {
  await browser.close();
  bridge.kill();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`\n${fail.length} failed:\n  ${fail.join('\n  ')}`);
  process.exit(1);
}
console.log('\nall passed');
