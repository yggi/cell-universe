// The clock end to end (decisions 080 and 095), run by hand, not by verify: it needs Chromium and takes about 30 s. A fake
// Circuit Tracks on Web MIDI (tools/circuit-tracks/fake-device.mjs), every message sent to it kept with its timestamp. The
// device is added; on the current setup this computer is made the leader and the Circuit Tracks follows, each said on
// the graph; the clock is started from the MIDI tab: Start first, then ticks 24 a quarter note at 150 BPM by their
// timestamps, moved to 100 BPM while it runs with no tick doubled, Stop when stopped, its place kept; then Continued:
// Song Position where it stopped, Continue, ticks, Stop. Then the
// device sends a clock of its own at 100 BPM with Start: it is offered to lead, chosen, its tempo shown, and the current
// setup saved as a page with its clock, which the setup's page reads back. SHOTS=<dir> keeps pictures.
//   node tools/clock/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeCircuit } from '../circuit-tracks/fake-device.mjs';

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

const fail = [];
const check = (ok, what) => (ok ? console.log(`ok ${what}`) : fail.push(what));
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
  await page.addInitScript(fakeCircuit);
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
  await add.click();
  await add.waitFor({ state: 'detached', timeout: 15000 });

  step('this computer leads the current setup, the Circuit Tracks following');
  await page.goto(`http://localhost:${port}/#/setups`);
  const leads = page.getByRole('combobox', { name: 'Who leads the clock' }).first();
  await leads.waitFor({ timeout: 15000 });
  await leads.selectOption({ label: 'This computer' });
  const follows = page.getByRole('list', { name: 'Who follows the clock' }).first();
  await follows.getByText('follows', { exact: true }).waitFor({ timeout: 5000 });
  const problems = await page.getByRole('list', { name: "What stands in the clock's way" }).count();
  check(problems === 0, 'the Circuit Tracks follows over USB with its Clock Rx as it leaves the factory, nothing in the way');
  await page.locator('.svelte-flow .role.follows').first().waitFor({ timeout: 5000 });
  check((await page.locator('.svelte-flow .role.leads').count()) === 1, 'the graph says who leads and who follows');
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
  await page.goto(`http://localhost:${port}/#/setups`);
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
  await page.evaluate(() => window.__circuit.deliver([0x90, 60, 100]));
  await page.waitForTimeout(300);
  const passed = await page.evaluate((n) => window.__timed.slice(n).map((m) => m.b), beforeNote);
  check(
    passed.some((b) => b[0] === 0x91 && b[1] === 60 && b[2] === 100),
    `the note played passed on on channel 2 (${passed.map((b) => b.map((x) => x.toString(16)).join(' ')).join(', ')})`,
  );
  await page.evaluate(() => window.__circuit.deliver([0xf8]));
  await page.waitForTimeout(200);
  check(!(await page.evaluate((n) => window.__timed.slice(n), beforeNote)).some((m) => m.b[0] === 0xf8), 'a clock played into it is never passed on');
  await shot(page, '3-patch');

  step("this computer's keys crossed to the Circuit Tracks on channel 3, played from the MIDI tab (decision 106)");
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
  const beforeKey = await page.evaluate(() => window.__timed.length);
  await page.locator('#side-pane').getByRole('group', { name: "This computer's keys" }).getByRole('button', { name: 'C4', exact: true }).click({ force: true });
  await page.waitForTimeout(300);
  const keyed = await page.evaluate((n) => window.__timed.slice(n).map((m) => m.b), beforeKey);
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
      for (const m of fresh) if (m.b[0] === 0xf8) window.__circuit.deliver([0xf8]);
    }, 5);
  });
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
    window.__circuit.deliver([0xfa]);
    for (let k = 0; k < 60; k++) {
      window.__circuit.deliver([0xf8]);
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

  step('the current setup saved as a page, its clock with it');
  await page.getByRole('textbox', { name: "The setup's title" }).fill('Clocked');
  await page.getByRole('button', { name: 'Save as a setup' }).click();
  await page.waitForTimeout(800);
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
  await page.goto(`http://localhost:${port}/#/setups/setups/clocked`);
  const pageLeads = page.getByRole('combobox', { name: 'Who leads the clock' }).first();
  await pageLeads.waitFor({ timeout: 10000 });
  check((await pageLeads.inputValue()) === 'devices/circuit-tracks', "the setup's page reads its leader back");
  await page.getByText('The app runs on it.').waitFor({ timeout: 5000 });
  await shot(page, '4-setup-page');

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
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
