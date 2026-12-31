// The clock end to end (decisions 080 and 095), run by hand, not by verify: it needs Chromium and takes about 30 s. A fake
// Circuit Tracks on Web MIDI (its model on tools/fakes/devices.mjs), every message sent to it kept with its timestamp. The
// device is added; on the current setup this computer is made the leader and the Circuit Tracks follows, each said on
// the graph; the clock is started from the MIDI tab: Start first, then ticks 24 a quarter note at 150 BPM by their
// timestamps, moved to 100 BPM while it runs with no tick doubled, Stop when stopped, its place kept; then Continued:
// Song Position where it stopped, Continue, ticks, Stop. Then the
// device sends a clock of its own at 100 BPM with Start: it is offered to lead, chosen, its tempo shown, and the current
// setup saved as a page with its clock, which the setup's page reads back. SHOTS=<dir> keeps pictures.
//   node tools/clock/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CIRCUIT_TRACKS, fakeDevices } from '../fakes/devices.mjs';
import { keepNow } from '../setups/keep-now.mjs';
import { choose, chosenOf } from '../pick.mjs';

const fileOf = (page, end) =>
  page.evaluate(async (end) => {
    const root = await navigator.storage.getDirectory();
    const walk = async (dir, path) => {
      for await (const [name, h] of dir.entries()) {
        if (h.kind === 'directory') {
          const t = await walk(h, `${path}${name}/`);
          if (t) return t;
        } else if (`${path}${name}`.endsWith(end)) return (await h.getFile()).text();
      }
      return undefined;
    };
    return walk(root, '');
  }, end);

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

// the microphone a Sync out patched to an input: pulses of 5 ms each 250 ms, 120 BPM at 2 a quarter (decision 106)
const RATE = 48000;
const pcm = new Int16Array(8 * RATE);
for (let at = 0.01 * RATE; at < pcm.length - RATE * 0.005; at += RATE / 4) for (let i = 0; i < RATE * 0.005; i++) pcm[at + i] = 24000;
const wav = join(mkdtempSync(join(tmpdir(), 'clock-e2e-')), 'pulses.wav');
const head = Buffer.alloc(44);
head.write('RIFF', 0);
head.writeUInt32LE(36 + pcm.byteLength, 4);
head.write('WAVEfmt ', 8);
head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20);
head.writeUInt16LE(1, 22);
head.writeUInt32LE(RATE, 24);
head.writeUInt32LE(RATE * 2, 28);
head.writeUInt16LE(2, 32);
head.writeUInt16LE(16, 34);
head.write('data', 36);
head.writeUInt32LE(pcm.byteLength, 40);
writeFileSync(wav, Buffer.concat([head, Buffer.from(pcm.buffer)]));

const fail = [];
const check = (ok, what) => (ok ? console.log(`ok ${what}`) : fail.push(what));
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`, '--autoplay-policy=no-user-gesture-required'],
});
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, CIRCUIT_TRACKS);
  // every message sent kept with its timestamp, as the device would hear it
  await page.addInitScript(() => {
    const was = navigator.requestMIDIAccess;
    window.__timed = [];
    navigator.requestMIDIAccess = async (o) => {
      const access = await was(o);
      for (const out of access.outputs.values()) {
        const send = out.send.bind(out);
        out.send = (data, at) => {
          window.__timed.push({ b: [...data], at: at ?? performance.now() });
          return send(data, at);
        };
      }
      return access;
    };
  });

  step('the Circuit Tracks found and added');
  await page.goto(`http://localhost:${port}/#/devices`);
  const add = page.getByRole('button', { name: 'Add to the library' }).first();
  await add.waitFor({ timeout: 30000 });
  for (let i = 0; i < 100 && (await add.isDisabled().catch(() => false)); i++) await page.waitForTimeout(100);
  // (the fake audio devices are offered too: the Circuit Tracks is the first, and one fewer is offered once it is added)
  const offered = await page.getByRole('button', { name: 'Add to the library' }).count();
  await add.click();
  for (let i = 0; i < 150 && (await page.getByRole('button', { name: 'Add to the library' }).count()) >= offered; i++) await page.waitForTimeout(100);

  step('this computer leads the current setup, the Circuit Tracks following');
  await page.goto(`http://localhost:${port}/#/setups/now/~cables/clock`);
  const leads = page.getByRole('button', { name: 'Who leads the clock' }).first();
  await leads.waitFor({ timeout: 15000 });
  await choose(leads, 'This computer');
  const follows = page.getByRole('list', { name: 'Who follows the clock' }).first();
  await follows.getByText('follows', { exact: true }).waitFor({ timeout: 5000 });
  const problems = await page.getByRole('list', { name: "What stands in the clock's way" }).count();
  check(problems === 0, 'the Circuit Tracks follows over USB with its Clock Rx as it leaves the factory, nothing in the way');
  // its graph and the run over it on its Overview (decision 156)
  await page.goto(`http://localhost:${port}/#/setups/now`);
  await page.locator('.svelte-flow .role.follows').first().waitFor({ timeout: 5000 });
  check((await page.locator('.svelte-flow .role.leads').count()) === 1, 'the graph says who leads and who follows');
  // the run over the graph, in the bar above it (decision 109, cell-universe#282): where the clock is, its tempo, Start and Stop
  const run = page.locator('.bar').getByRole('group', { name: "The clock's run" });
  await run.waitFor({ timeout: 5000 });
  check((await run.innerText()).includes('this computer') && (await run.innerText()).includes('1.1.1'), `the graph's run says who leads and where: ${await run.innerText()}`);
  await run.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForTimeout(700);
  await run.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.waitForTimeout(300);
  const ran = await page.evaluate(() => window.__timed.filter((m) => m.b[0] === 0xf8).length);
  check(ran > 10 && !(await run.innerText()).includes('1.1.1'), `started and stopped from the graph: ${ran} ticks, now at ${await run.locator('.place').innerText()}`);
  await run.getByRole('button', { name: 'Continue', exact: true }).waitFor({ timeout: 2000 });
  await shot(page, '1-setup-clock');

  step('the clock started from the MIDI tab at 150 BPM, moved to 100 while it runs, stopped, and continued');
  const midiTab = page.getByRole('button', { name: /^MIDI/ }).first();
  if ((await midiTab.getAttribute('aria-pressed')) !== 'true') await midiTab.click();
  const pane = page.locator('#side-pane');
  const followers = pane.getByRole('list', { name: 'Who follows this computer' });
  await followers.getByRole('checkbox').first().waitFor({ timeout: 5000 });
  check(await followers.getByRole('checkbox').first().isChecked(), 'the Circuit Tracks follows this computer in the MIDI tab');
  const tempo = pane.getByRole('spinbutton', { name: "The clock's tempo" });
  await tempo.fill('150');
  await tempo.blur();
  const before = await page.evaluate(() => window.__timed.length);
  await pane.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForTimeout(1200);
  await shot(page, '2-running');
  const moved = await page.evaluate(() => performance.now());
  await tempo.fill('100');
  await tempo.blur();
  await page.waitForTimeout(1200);
  await pane.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.waitForTimeout(800);
  const place = await pane.getByLabel('Where the clock is').textContent();
  check(place !== '1.1.1', `the place kept where it stopped (${place})`);
  const mid = await page.evaluate(() => window.__timed.length);
  await pane.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.waitForTimeout(600);
  await pane.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.waitForTimeout(800);
  const clockOf = (ms) => ms.filter((m) => m.b[0] >= 0xf8 || m.b[0] === 0xf2);
  const sent = await page.evaluate((n) => window.__timed.slice(n), before).then((all) => clockOf(all.slice(0, mid - before)));
  const again = await page.evaluate((n) => window.__timed.slice(n), mid).then(clockOf);
  const kinds = sent.map((m) => m.b[0]);
  check(
    kinds[0] === 0xfa,
    `Start goes first (${kinds
      .slice(0, 3)
      .map((k) => k.toString(16))
      .join(' ')})`,
  );
  check(kinds.at(-1) === 0xfc, 'Stop goes last');
  const ticks = sent.filter((m) => m.b[0] === 0xf8).map((m) => m.at);
  const gaps = ticks.slice(1).map((t, i) => t - ticks[i]);
  const fast = gaps.filter((g, i) => ticks[i + 1] < moved - 50);
  const slow = gaps.filter((g, i) => ticks[i] > moved + 400);
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  check(ticks.length > 30, `ticks sent while it ran (${ticks.length})`);
  check(Math.abs(mean(fast) - 60_000 / (150 * 24)) < 0.2, `ticks 24 a quarter note at 150 BPM by their timestamps (${mean(fast).toFixed(3)} ms apart)`);
  check(Math.abs(mean(slow) - 60_000 / (100 * 24)) < 0.2, `then at 100 BPM once moved (${mean(slow).toFixed(3)} ms apart)`);
  check(
    gaps.every((g) => g > 60_000 / (150 * 24) - 0.5 && g < 60_000 / (100 * 24) + 0.5),
    'no tick doubled or dropped where the tempo moved',
  );
  check(sent.find((m) => m.b[0] === 0xfa).at < ticks[0], 'Start lands before the first tick');
  const sixteenths = Math.ceil(ticks.length / 6);
  check(
    again[0]?.b[0] === 0xf2 && again[1]?.b[0] === 0xfb && again[2]?.b[0] === 0xf8,
    `Continue goes after a Song Position (${again
      .slice(0, 3)
      .map((m) => m.b.map((x) => x.toString(16)).join(' '))
      .join(', ')})`,
  );
  const spp = again[0] ? again[0].b[1] + (again[0].b[2] << 7) : -1;
  check(spp === sixteenths, `the Song Position is where it stopped (${spp}, ${sixteenths} sixteenths sent)`);
  check(again.at(-1)?.b[0] === 0xfc, 'and Stop again');

  step("the current setup's patch: what the Circuit Tracks plays passed back to it on channel 2 (decision 095)");
  await page.goto(`http://localhost:${port}/#/setups/now/~cables/patch`);
  const jack = page.getByRole('button', { name: /^Circuit Tracks to Circuit Tracks/ }).first();
  await jack.waitFor({ timeout: 15000 });
  await jack.click();
  await page
    .getByRole('dialog', { name: /^Channel of/ })
    .getByRole('button', { name: '2', exact: true })
    .click();
  await page
    .getByRole('button', { name: /^Circuit Tracks to Circuit Tracks: .*2/ })
    .first()
    .waitFor({ timeout: 5000 });
  const kept = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find((k) => k.endsWith('patch')) ?? ''));
  check(!!kept && kept.includes('"channel":2'), `the app's patch kept in this browser (${kept})`);
  const beforeNote = await page.evaluate(() => window.__timed.length);
  await page.evaluate(() => window.__fakes.emit('circuit-tracks', [0x90, 60, 100]));
  await page.waitForTimeout(300);
  const passed = await page.evaluate((n) => window.__timed.slice(n).map((m) => m.b), beforeNote);
  check(
    passed.some((b) => b[0] === 0x91 && b[1] === 60 && b[2] === 100),
    `the note played passed on on channel 2 (${passed.map((b) => b.map((x) => x.toString(16)).join(' ')).join(', ')})`,
  );
  await page.evaluate(() => window.__fakes.emit('circuit-tracks', [0xf8]));
  await page.waitForTimeout(200);
  check(!(await page.evaluate((n) => window.__timed.slice(n), beforeNote)).some((m) => m.b[0] === 0xf8), 'a clock played into it is never passed on');
  await shot(page, '3-patch');

  step("this computer's keys crossed to the Circuit Tracks on channel 3, played from the MIDI tab as a controller's (decisions 106 and 182)");
  await page
    .getByRole('button', { name: /^Keys to Circuit Tracks/ })
    .first()
    .click();
  await page
    .getByRole('dialog', { name: /^Channel of/ })
    .getByRole('button', { name: '3', exact: true })
    .click();
  await page
    .getByRole('button', { name: /^Keys to Circuit Tracks: .*3/ })
    .first()
    .waitFor({ timeout: 5000 });
  const midiTab2 = page.getByRole('button', { name: /^MIDI/ }).first();
  if ((await midiTab2.getAttribute('aria-pressed')) !== 'true') await midiTab2.click();
  const listen = page.locator('#side-pane').getByRole('button', { name: 'Listen', exact: true });
  if (await listen.count()) await listen.first().click();
  const beforeKey = await page.evaluate(() => {
    // when the finger came down, on the clock the sends are timed by
    addEventListener('pointerdown', (e) => (window.__down = e.timeStamp), { capture: true, once: true });
    return window.__timed.length;
  });
  await page.locator('#side-pane').getByRole('group', { name: "This computer's keys" }).getByRole('button', { name: 'C4', exact: true }).click({ force: true });
  await page.waitForTimeout(300);
  const keyed = await page.evaluate((n) => window.__timed.slice(n).map((m) => m.b), beforeKey);
  // the surface a controller (decision 182): its note in where a device's comes in, out through the crossing at once
  const late = await page.evaluate((n) => {
    const on = window.__timed.slice(n).find((m) => m.b[0] === 0x92 && m.b[1] === 60);
    return on ? on.at - window.__down : undefined;
  }, beforeKey);
  const logged = await page.locator('#side-pane').getByRole('list', { name: 'The last messages' }).locator('li.rx').filter({ hasText: "This computer's keys" }).count();
  check(logged >= 2, `the MIDI log hears the keys come in as a device's input: ${logged} received from them`);
  check(late !== undefined && late <= 10, `C4 reached the Circuit Tracks through the crossing ${late?.toFixed(1)} ms after the finger came down (10 ms at most)`);
  check(
    keyed.some((b) => b[0] === 0x92 && b[1] === 60) && keyed.some((b) => (b[0] === 0x82 || (b[0] === 0x92 && b[2] === 0)) && b[1] === 60),
    `C4 on the keys sent on channel 3, then let go (${keyed.map((b) => b.map((x) => x.toString(16)).join(' ')).join(', ')})`,
  );

  step("the Circuit Tracks' latency set in the matrix's dialog, kept on its page and taken as its clock's offset");
  await page.getByTitle('Circuit Tracks: its settings').first().click();
  const latency = page.getByLabel(/^Latency/).first();
  await latency.fill('25');
  await latency.blur();
  await page.getByRole('button', { name: 'Close', exact: true }).first().click();
  await page.waitForTimeout(800);
  const devicePage = await fileOf(page, 'devices/circuit-tracks.md');
  check(/midi:\n\s+latency: 25/.test(devicePage ?? ''), `the device page keeps its latency (${devicePage?.match(/midi:[\s\S]*?(?=\n\S|$)/)?.[0] ?? 'none'})`);
  check((await page.locator('#side-pane').getByRole('spinbutton', { name: "Circuit Tracks's latency" }).inputValue()) === '25', 'the MIDI tab shows it as the clock’s offset');

  step('its clock heard back: Start, 96 clocks and Stop sent, the fake passing each clock back (cell-universe#105)');
  await page.evaluate(() => {
    let seen = window.__timed.length;
    window.__echo = setInterval(() => {
      const fresh = window.__timed.slice(seen);
      seen = window.__timed.length;
      for (const m of fresh) if (m.b[0] === 0xf8) window.__fakes.emit('circuit-tracks', [0xf8]);
    }, 5);
  });
  await page.goto(`http://localhost:${port}/#/setups/now/~cables/clock`);
  const hear = page.getByRole('button', { name: 'Hear it back' }).first();
  await hear.click();
  const back = page.getByText(/\d+ of 96 clocks came back/).first();
  await back.waitFor({ timeout: 10000 });
  const backText = await back.textContent();
  check(Number(backText.match(/(\d+) of 96/)[1]) >= 90, `heard back: ${backText}`);
  await page.evaluate(() => clearInterval(window.__echo));
  await shot(page, '3b-keys-and-back');

  step('the device sends a clock of its own at 100 BPM: offered to lead, chosen, its tempo shown');
  await page.evaluate(async () => {
    window.__fakes.emit('circuit-tracks', [0xfa]);
    for (let k = 0; k < 60; k++) {
      window.__fakes.emit('circuit-tracks', [0xf8]);
      await new Promise((r) => setTimeout(r, 25));
    }
  });
  const heard = pane.getByRole('list', { name: 'Clocks heard' }).getByText(/\d+\.\d BPM/);
  await heard.waitFor({ timeout: 5000 });
  const bpm = parseFloat(await heard.textContent());
  check(Math.abs(bpm - 100) < 8, `its tempo heard, about 100 BPM (${bpm}; timers in the page are coarse)`);
  await pane.getByRole('button', { name: 'Lead', exact: true }).click();
  await pane.getByText(/Circuit Tracks (runs|is stopped)/).waitFor({ timeout: 5000 });
  await shot(page, '4-device-leads');

  step('a Sync out heard on an audio input: its pulses found, 120 BPM at 2 a quarter (cell-universe#105)');
  await pane.getByRole('button', { name: 'Hear pulses' }).click();
  const pulsed = pane.getByRole('status').filter({ hasText: /pulse/ });
  await pulsed.waitFor({ timeout: 15000 });
  const pulseText = await pulsed.textContent();
  check(/pulses heard: 1(19\.\d|20(\.\d)?) BPM at 2 a quarter\.$/.test(pulseText), `the pulses' tempo: ${pulseText}`);

  step('the leading device runs at 100 BPM: a sequence on its grid starts on its next bar, its steps in quarters (decision 106)');
  await page.evaluate(() => {
    window.__fakes.emit('circuit-tracks', [0xfa]);
    window.__run = setInterval(() => window.__fakes.emit('circuit-tracks', [0xf8]), 25);
  });
  await page.waitForTimeout(1500);
  const gridded = await page.evaluate(async () => {
    const { clocks } = await import('/src/app/clock.svelte.ts');
    const { agentDevices } = await import('/src/app/contrib/agent-devices.ts');
    const grid = clocks.grid();
    const run = agentDevices.find((t) => t.name === 'run_sequence');
    const from = window.__timed.length;
    await run.run({ grid: true, steps: [0, 1].map((at) => ({ at, do: 'note', device: 'devices/circuit-tracks', note: 60, length: 0.5 })) }, () => {});
    const ons = window.__timed.slice(from).filter((m) => (m.b[0] & 0xf0) === 0x90);
    return { grid, ons: ons.map((m) => m.at) };
  });
  const bar = (60_000 / gridded.grid.bpm) * 4;
  const into = (((gridded.ons[0] - gridded.grid.origin * 1000) % bar) + bar) % bar;
  check(gridded.ons.length === 2 && Math.min(into, bar - into) < 2, `its first note on a bar (${into.toFixed(1)} ms into one of ${bar.toFixed(0)} ms)`);
  check(Math.abs(gridded.ons[1] - gridded.ons[0] - bar / 4) < 2, `its second a quarter later (${(gridded.ons[1] - gridded.ons[0]).toFixed(1)} ms)`);

  step("a take armed on the leader's Start, recorded until its Stop (decision 106)");
  await page.evaluate(() => (clearInterval(window.__run), window.__fakes.emit('circuit-tracks', [0xfc])));
  await page.goto(`http://localhost:${port}/#/record`);
  await page.getByRole('button', { name: 'Open the sample recorder' }).click();
  const onStart = page.getByRole('button', { name: 'On Start' });
  await onStart.waitFor({ timeout: 15000 });
  await onStart.click();
  await page.getByRole('button', { name: 'On its Start' }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__fakes.emit('circuit-tracks', [0xfa]));
  const stopRec = page.getByRole('button', { name: 'Stop recording' });
  await stopRec.waitFor({ timeout: 5000 });
  check(true, 'its Start started a take');
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.__fakes.emit('circuit-tracks', [0xfc]));
  await stopRec.waitFor({ state: 'detached', timeout: 5000 });
  await page.locator('.takes article.take').first().waitFor({ timeout: 15000 });
  check(true, 'its Stop stopped it, and the take was kept');
  await page.getByRole('button', { name: 'On its Start' }).click();

  step('what plays retempoed as the leader moves: twice as fast from what is queued on (decision 106)');
  const warped = await page.evaluate(async () => {
    const { playParts } = await import('/src/app/player.ts');
    const sent = [];
    const output = { send: (b, at) => (b[0] & 0xf0) === 0x90 && sent.push(at) };
    const notes = Array.from({ length: 16 }, (_, i) => ({ at: i * 0.2, length: 0.1, key: 60, velocity: 100, channel: 0 }));
    const playing = playParts([{ notes, output }], { key: 'warp', title: 'Warp' });
    await new Promise((r) => setTimeout(r, 600));
    const moved = playing.retempo(2);
    await playing.ended;
    return { moved, gaps: sent.slice(1).map((t, i) => t - sent[i]) };
  });
  check(warped.moved && warped.gaps.length === 15, `retempoed (${warped.gaps.length + 1} notes)`);
  check(Math.abs(warped.gaps[0] - 200) < 1 && Math.abs(warped.gaps.at(-1) - 100) < 1, `200 ms apart, then 100 (${warped.gaps.map((g) => g.toFixed(0)).join(' ')})`);

  step('the current setup saved as a page, its clock with it');
  await keepNow(page, port, 'Clocked');
  const text = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const walk = async (dir, path) => {
      for await (const [name, h] of dir.entries()) {
        if (h.kind === 'directory') {
          const t = await walk(h, `${path}${name}/`);
          if (t) return t;
        } else if (`${path}${name}`.endsWith('setups/clocked.md')) return (await h.getFile()).text();
      }
      return undefined;
    };
    return walk(root, '');
  });
  check(
    !!text && /clock:\n\s+leader: "\[\[devices\/circuit-tracks\]\]"/.test(text),
    `the page keeps the clock's leader (${text?.match(/clock:[\s\S]*?(?=\n\S|$)/)?.[0] ?? 'none'})`,
  );
  // its clock on Edit › Clock, its matrix on Edit › Patch (decision 152)
  await page.goto(`http://localhost:${port}/#/setups/setups/clocked/~cables/clock`);
  const pageLeads = page.getByRole('button', { name: 'Who leads the clock' }).first();
  await pageLeads.waitFor({ timeout: 10000 });
  check((await chosenOf(pageLeads)) === 'Circuit Tracks', `the setup's page reads its leader back (${await chosenOf(pageLeads)})`);
  await page.getByText('The app runs on it.').waitFor({ timeout: 5000 });
  await shot(page, '4-setup-page');

  step('what it needs set by hand (decision 153): the Circuit Tracks’ Clock Tx, unchecked as the factory leaves it, then said on with It is');
  await page.evaluate(() => (location.hash = '#/setups/setups/clocked/~settings'));
  const hand = page.getByRole('table', { name: 'What Clocked needs set by hand' });
  await hand.waitFor({ timeout: 10000 });
  const tx = hand.getByRole('row').filter({ hasText: 'MIDI Clock Tx' });
  check(
    /sends the clock to This computer/.test(await tx.innerText()) && /as it leaves the factory/.test(await tx.innerText()),
    'Clock Tx is listed, needed on to send the clock, only assumed',
  );
  const beforeSaid = await page.evaluate(() => window.__sent?.length ?? 0);
  await tx.getByRole('button', { name: 'It is' }).click();
  await tx.getByText(/said at/).waitFor({ timeout: 5000 });
  check(
    (await page.evaluate(() => window.__sent?.length ?? 0)) === beforeSaid && (await tx.getByRole('button', { name: 'It is' }).count()) === 0,
    'said on with It is, nothing sent',
  );
  await shot(page, '4-by-hand');
  await page.evaluate(() => (location.hash = '#/setups/setups/clocked/~cables/patch'));

  step('the Circuit Tracks taken out of the saved setup from its matrix, with all that names it, and put back (decision 106)');
  await page
    .getByRole('button', { name: /^Remove .*Circuit Tracks$/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Remove', exact: true }).first().click();
  await page.waitForTimeout(800);
  const without = await fileOf(page, 'setups/clocked.md');
  check(!!without && !without.includes('circuit-tracks') && !/^clock:/m.test(without), 'the page names it nowhere, and its clock went with its leader');
  await page.getByTitle('Add Circuit Tracks to the patch').first().click();
  await page.waitForTimeout(800);
  const readded = await fileOf(page, 'setups/clocked.md');
  check(!!readded && /devices:.*circuit-tracks/s.test(readded), 'offered over the matrix, it is added back');

  step("this computer's own page, from the devices' view: always here, its clock, keys and recorders in Use, its output in Edit, its driver in Manage (decision 150)");
  await page.goto(`http://localhost:${port}/#/devices`);
  const known = page.getByRole('region', { name: 'Known' });
  await known.getByText('This computer', { exact: true }).first().waitFor({ timeout: 5000 });
  check((await known.innerText()).indexOf('This computer') < (await known.innerText()).indexOf('Circuit Tracks'), 'this computer is the first of the known devices (decision 167)');
  await page.getByRole('link', { name: 'This computer' }).first().click();
  await page.waitForURL(/#\/devices\/computer$/, { timeout: 5000 });
  await page.getByText('always here', { exact: true }).first().waitFor({ timeout: 5000 });
  check(true, "this computer's page is always here");
  await page.goto(`http://localhost:${port}/#/devices/computer/~control/run`);
  await page.getByRole('button', { name: "Who leads the app's clock" }).first().waitFor({ timeout: 5000 });
  check(true, 'its Run holds the clock: who leads, Start and Stop');
  await page.goto(`http://localhost:${port}/#/devices/computer/~control/play`);
  const plays = page.getByRole('combobox', { name: "What this computer's keys play" });
  await plays.waitFor({ timeout: 5000 });
  await plays.selectOption({ label: 'Synth 1 · Circuit Tracks' });
  const beforeOwn = await page.evaluate(() => window.__timed.length);
  await page.locator('main').getByRole('group', { name: "This computer's keys" }).getByRole('button', { name: 'C4', exact: true }).click({ force: true });
  await page.waitForTimeout(300);
  const own = await page.evaluate((n) => window.__timed.slice(n).map((m) => m.b), beforeOwn);
  check(
    own.some((b) => b[0] === 0x90 && b[1] === 60) && own.some((b) => (b[0] === 0x80 || (b[0] === 0x90 && b[2] === 0)) && b[1] === 60),
    `its Keys play the voice chosen beside them: C4 to Synth 1 on channel 1 (${own.map((b) => b.map((x) => x.toString(16)).join(' ')).join(', ')})`,
  );
  await page.goto(`http://localhost:${port}/#/devices/computer/~control/record`);
  await page.getByText('In the background', { exact: true }).first().waitFor({ timeout: 5000 });
  check((await page.getByRole('heading', { name: /^Takes/ }).count()) > 0, 'its Record holds the sample and background recorders and the takes');
  await page.goto(`http://localhost:${port}/#/devices/computer/~edit/audio`);
  await page.getByText('Its output', { exact: true }).first().waitFor({ timeout: 5000 });
  check(true, 'its audio holds where its sound is heard');
  await page.goto(`http://localhost:${port}/#/devices/computer/~manage/driver`);
  await page.getByText('Web MIDI').first().waitFor({ timeout: 5000 });
  check((await page.getByText('+ Property').count()) === 0, 'its Manage lists what this browser offers, and it has no properties to edit');
  // its patchbay, engines and library, each a fact of a layer (decision 167)
  await page.goto(`http://localhost:${port}/#/devices/computer/~edit/midi/patchbay`);
  await page.getByRole('region', { name: 'Patchbay' }).getByText('Keys', { exact: true }).first().waitFor({ timeout: 5000 });
  check(true, 'its Edit › MIDI › Patchbay draws the patch, its keys a row');
  await page.goto(`http://localhost:${port}/#/devices/computer/~manage/engines`);
  await page.getByText('rendered here, by this computer’s code').first().waitFor({ timeout: 5000 });
  check((await page.getByRole('heading', { name: /^Cells/ }).count()) > 0, 'its Manage › Engines lists cells, rendered here');
  await page.goto(`http://localhost:${port}/#/devices/computer/~manage/library`);
  await page.getByText('Repositories it reads').first().waitFor({ timeout: 5000 });
  check(true, 'its Manage › Library says where the library is kept and what it reads');
  // its own page kept (decision 167): a device page of driver local, its notes and tags like any device's, still once and first
  await page.goto(`http://localhost:${port}/#/devices/computer/~edit`);
  await page.getByRole('region', { name: 'Its page' }).getByRole('button', { name: 'Keep a page' }).click();
  await page.waitForTimeout(800);
  const hostKept = await fileOf(page, 'devices/this-computer.md');
  check(!!hostKept && /^driver: local$/m.test(hostKept), 'its page kept as devices/this-computer.md, of driver local');
  await page.goto(`http://localhost:${port}/#/devices/computer/~manage`);
  await page.getByText('Say its roles…').first().waitFor({ timeout: 5000 });
  check(true, 'kept, its roles can be said and its notes kept, as any device’s');
  await page.goto(`http://localhost:${port}/#/devices`);
  const knownNow = page.getByRole('region', { name: 'Known' });
  await knownNow.getByText('This computer', { exact: true }).first().waitFor({ timeout: 5000 });
  check((await knownNow.getByText('This computer', { exact: true }).count()) === 1, 'still once among the known devices, first');
  await shot(page, '5-this-computer');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
