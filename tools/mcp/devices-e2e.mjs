// The agent's device tools end to end (decision 063), by hand, not by verify (about 40 s): Vite serves the app, the
// bridge is started as a client starts it (its wait cut to 12 s), the EP-133's model on Web MIDI (`tools/fakes/devices.mjs`)
// and Chromium's fake microphone playing a sine. The tab is linked and the EP-133 added; then over stdio its controls
// are read, a control set and a pad played (timed by Web MIDI's own timestamps), a sweep of knob X asked of the person
// once and its messages held until yes, a no sending nothing, a slot played on its speaker, a take recorded, and a 13 s
// sequence of a pad and a take outliving the bridge's wait by saying it is working, its take put in a crate; then three
// takes measured, the sine's centroid flat across them (decision 065).
//   node tools/mcp/devices-e2e.mjs

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ep133Sent, fakeDevices, ramp } from '../fakes/devices.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));

// the microphone: 20 s of a 220 Hz sine, 16-bit mono at 48 kHz
const dir = mkdtempSync(join(tmpdir(), 'devices-e2e-'));
const RATE = 48000;
const pcm = new Int16Array(20 * RATE).map((_, i) => Math.round(8000 * Math.sin((2 * Math.PI * 220 * i) / RATE)));
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + pcm.byteLength, 4);
header.write('WAVEfmt ', 8);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(pcm.byteLength, 40);
const mic = join(dir, 'sine.wav');
writeFileSync(mic, Buffer.concat([header, Buffer.from(pcm.buffer)]));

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
const json = (r) => JSON.parse(text(r).split('\n\n').slice(1).join('\n\n'));
const field = (r, key) => new RegExp(`"${key}": ?"?([^",\\n]+)"?`).exec(text(r))?.[1];

const code = (await waitFor(() => /the code is (\S+)/.exec(err) ?? undefined, 'the bridge listening'))[1];
await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e', version: '0' } });
bridge.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${mic}`, '--autoplay-policy=no-user-gesture-required'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  // the EP-133's model (decision 112): what the app sends it kept with the time it was to go out
  await page.addInitScript(fakeDevices, [{ driver: 'ep-133', latency: 0, options: { sounds: [{ node: 7, name: 'hat', pcm: ramp(300, 7), crc: 33 }] } }]);
  await page.addInitScript(ep133Sent);
  const sent = (from = 0) => page.evaluate((from) => window.__ep.sent.slice(from), from);

  // the EP-133 added as a page, the tab linked
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/EP-133/)
    .filter({ visible: true }) // (an icon's <title> says the name too, never visible, and may come first)
    .first()
    .waitFor({ timeout: 30000 });
  // its card's Add waited for while the devices are found (cell-universe#134), unless its page is there already
  const add = page.locator('article.cell-ui-fold.fresh', { hasText: 'EP-133' }).getByRole('button', { name: /^Add/ });
  const added = () => page.evaluate(() => [...document.querySelectorAll('a[href*="#/devices/"]')].some((a) => /ep-133/i.test(a.getAttribute('href'))));
  const ready = await waitFor(async () => ((await added()) ? 'added' : (await add.isEnabled().catch(() => false)) ? 'add' : undefined), 'EP-133 card to add, or its page', 10000);
  if (ready === 'add') await add.click();
  await waitFor(async () => ((await added()) ? true : undefined), 'EP-133 device page', 10000);
  await page.goto(`http://localhost:${port}/#/settings/agent`);
  const group = page.locator('#settings-agent');
  await group.getByLabel('Port').fill(String(bridgePort));
  await group.getByLabel('Code').fill(code);
  await group.getByRole('button', { name: 'Link', exact: true }).click();
  await group.getByText('Linked: the agent can use this tab’s tools.').waitFor({ timeout: 10000 });
  await waitFor(async () => ((await rpc('tools/list')).result.tools.some((t) => t.name === 'run_sequence') ? true : undefined), 'the device tools listed');

  const devs = await call('devices');
  const ep = /"name": ?"(devices\/[^"]*ep-133[^"]*)"/i.exec(text(devs))?.[1];
  check(!!ep, `the EP-133 is a device page: ${ep}`);

  // ── what it offers ────────────────────────────────────────────────────────────────────────────────────────────────
  const controls = await call('device_controls', { device: ep });
  check(
    !controls.isError &&
      /"name": ?"FX knob X"[^}]*"impact": ?"persistent"[^}]*"may": ?"ask"/.test(text(controls)) &&
      /"name": ?"Vibrato"[^}]*"may": ?"do"/.test(text(controls)) &&
      /"slots"/.test(text(controls)),
    'device_controls names its controls, knob X persistent and asked first, Vibrato done at once, and its slots',
  );

  // ── its parameters, said and set (decision 153) ─────────────────────────────────────────────────────────────────
  const before = json(await call('device_state', { device: ep, aspect: 'flow' }));
  const clockOf = (st) => st.parameters.find((p) => p.id === 'midi-clock');
  check(
    clockOf(before)?.set === 'by hand on the device' && clockOf(before)?.now?.how === 'assumed',
    'device_state names the MIDI clock a menu setting, off as the factory leaves it',
  );
  let from = (await sent()).length;
  const told = await call('device_assign', { device: ep, values: { 'MIDI clock': 'in' }, said: true });
  const after = clockOf(json(await call('device_state', { device: ep, aspect: 'flow' })));
  check(
    !told.isError && after?.now?.how === 'said' && after.now.words === 'in' && (await sent(from)).length === 0,
    'device_assign said: the MIDI clock kept as said, nothing sent',
  );
  const assigned = call('device_assign', { device: ep, values: { 'fx-x': 30 } });
  const setAsk = page.getByRole('dialog').filter({ hasText: 'The agent asks to set them' });
  const early = await Promise.race([setAsk.waitFor({ timeout: 10000 }).then(() => undefined), assigned]);
  if (early) throw new Error(`device_assign answered before asking: ${text(early)}`);
  await setAsk.getByRole('button', { name: 'Set', exact: true }).click();
  const assignedR = await assigned;
  check(!assignedR.isError && JSON.stringify((await sent(from)).map((m) => m.data)) === '[[176,12,30]]', `device_assign sets knob X once the person says yes: ${text(assignedR)}`);

  // ── a control set, a pad played, on Web MIDI's clock ──────────────────────────────────────────────────────────────
  from = (await sent()).length;
  const vib = await call('device_send', { device: ep, control: 'Vibrato', value: 64 });
  check(!vib.isError && JSON.stringify((await sent(from)).map((m) => m.data)) === '[[176,1,64]]', 'device_send sets Vibrato: CC 1 to 64 on channel 1');
  from = (await sent()).length;
  const pad = await call('device_send', { device: ep, control: 'pad a 1', length: 300 });
  const padSent = await sent(from);
  check(
    !pad.isError && JSON.stringify(padSent.map((m) => m.data)) === '[[144,39,100],[128,39,0]]' && Math.abs(padSent[1].at - padSent[0].at - 300) < 1,
    'and plays Pad A 1: note 39 on, and off 300 ms later by its timestamp',
  );
  const wrong = await call('device_send', { device: ep, control: 'Filter', value: 3 });
  check(wrong.isError && /no control Filter/.test(text(wrong)), 'a control the driver doesn’t declare is refused, nothing sent');

  // ── a sequence rehearsed on the EP-133's model: nothing sent, nothing asked (decision 112) ─────────────────────────
  const allBefore = await page.evaluate(() => window.__sent.length);
  const dry = await call('rehearse_sequence', {
    steps: [
      { at: 0, do: 'set', device: ep, control: 'FX knob X', value: 90 },
      { at: 100, do: 'note', device: ep, control: 'pad a 1', length: 300 },
      { at: 200, do: 'record', length: 100 },
    ],
  });
  check(
    !dry.isError && /nothing sent: 1 would sound, 1 of 1 take would hear something/.test(text(dry)) && (await page.evaluate(() => window.__sent.length)) === allBefore,
    `rehearse_sequence plays the steps into the EP-133's model, its pad heard by the take, nothing sent: ${dry.isError ? JSON.stringify(dry) : text(dry)}`,
  );
  check((await page.getByRole('dialog').count()) === 0, 'and asks the person nothing');

  // ── a sweep of knob X: asked once, held until yes ─────────────────────────────────────────────────────────────────
  from = (await sent()).length;
  const sweep = [0, 1, 2].map((i) => ({ at: i * 400, do: 'set', device: ep, control: 'FX knob X', value: 20 + i * 40 }));
  const swept = call('run_sequence', { steps: sweep });
  const ask = page.getByRole('dialog').filter({ hasText: 'The agent asks to play a sequence' });
  await ask.waitFor({ timeout: 10000 });
  check((await sent(from)).length === 0 && /asks this once for all of it/.test(await ask.innerText()), 'a sweep of knob X is asked of the person once, nothing sent yet');
  await ask.getByRole('button', { name: 'Play it' }).click();
  const sweptR = await swept;
  const sweepSent = await sent(from);
  check(
    !sweptR.isError &&
      JSON.stringify(sweepSent.map((m) => m.data)) === '[[176,12,20],[176,12,60],[176,12,100]]' &&
      Math.abs(sweepSent[2].at - sweepSent[0].at - 800) < 1 &&
      (await page.getByRole('dialog').filter({ hasText: 'The agent asks' }).count()) === 0,
    'yes, and its three CC 12s go out 400 ms apart, asked no more',
  );
  from = (await sent()).length;
  const nope = call('run_sequence', { steps: sweep.slice(0, 1) });
  await ask.waitFor({ timeout: 10000 });
  await ask.getByRole('button', { name: 'Cancel' }).click();
  const nopeR = await nope;
  check(nopeR.isError && /said no/.test(text(nopeR)) && (await sent(from)).length === 0, 'no, and nothing is sent');

  // ── a slot on its speaker, a take ─────────────────────────────────────────────────────────────────────────────────
  const opsFrom = await page.evaluate(() => window.__ep.ops.length);
  const slot = await call('device_play_slot', { device: ep, slot: '7' });
  check(!slot.isError && (await page.evaluate((f) => window.__ep.ops.length - f, opsFrom)) > 0, 'device_play_slot plays slot 007 on its speaker');
  const take = await call('record_take', { length: 1000 });
  const takeName = /"takes": ?\[\s*"([^"]+)"/.exec(text(take))?.[1];
  check(!take.isError && /^recordings\/takes\//.test(takeName ?? ''), `record_take keeps a take: ${takeName}`);

  // ── longer than the bridge waits: it says it is working ───────────────────────────────────────────────────────────
  from = (await sent()).length;
  const progressBefore = got.filter((m) => m.method === 'notifications/progress').length;
  const long = await call(
    'run_sequence',
    {
      steps: [
        { at: 0, do: 'record', length: 13000 },
        { at: 200, do: 'note', device: ep, control: 'Pad A 2', length: 500 },
      ],
      crate: 'office-chair-filterama',
    },
    { progressToken: 'p1' },
  );
  const longOk = !long.isError && field(long, 'crate') === 'crates/office-chair-filterama';
  check(longOk, `a 13 s sequence outlives the bridge’s 12 s wait, its take put in a crate${longOk ? '' : `: ${text(long)}`}`);
  check(got.filter((m) => m.method === 'notifications/progress' && m.params.progressToken === 'p1').length > progressBefore, 'and the client is told its progress');
  const crate = await call('library_page', { name: 'crates/office-chair-filterama' });
  check(/recordings\/takes\//.test(text(crate)), 'the crate holds the take');
  const history = await call('library_changes', { limit: 3 });
  const rows = JSON.parse(text(history).split('\n\n')[1]);
  check(
    rows.some((c) => c.by === 'agent' && / recorded\.$/.test(c.what) && c.files.some((f) => f.startsWith('recordings/takes/'))),
    'the takes are the agent’s changes in the history',
  );

  // ── what it made, measured: three takes of a steady sine, its centroid flat ───────────────────────────────────────
  const three = await call('run_sequence', { steps: [0, 1, 2].map((i) => ({ at: i * 800, do: 'record', length: 600 })), crate: 'three-takes' });
  check(!three.isError && field(three, 'crate') === 'crates/three-takes', 'three takes in a crate');
  const measured = await call('recording_features', { crate: 'crates/three-takes', measure: 'centroidHz' });
  check(
    !measured.isError && /centroidHz is flat in their order/.test(text(measured)),
    `recording_features measures them, the sine's centroid flat: ${text(measured).split('\n')[0]}`,
  );
  const kick = await call('recording_features', { pages: ['crates/three-takes'] });
  check(kick.isError && /isn’t a recording/.test(text(kick)), 'a page that isn’t a recording is refused');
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
