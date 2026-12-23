// A template set up for a device and edited on its page, end to end, run by hand, not by verify: a fake Circuit Tracks and
// a fake NTS-1 on Web MIDI (decision 112), both added; from the NTS-1's Edit › MIDI › Controls a Circuit Tracks MIDI
// template set up from its named controls, its page showing what each knob plays there by the NTS-1's names; a knob
// given CUTOFF and another the track's channel, saved into the page and its .syx, read back; the Circuit Tracks driver's
// own NTS-1 template added from its Templates and named by the NTS-1's driver; nothing sent to either.
// SHOTS=<dir> keeps pictures.
//   node tools/templates/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { CIRCUIT_TRACKS, fakeDevices } from '../fakes/devices.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
/** The library's template pages, as written. */
const pages = (page) =>
  page.evaluate(async () => {
    const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const dir = await (await lib.getDirectoryHandle('templates')).getDirectoryHandle('circuit-tracks');
    const out = {};
    for await (const [n, h] of dir.entries()) out[n] = n.endsWith('.md') ? await (await h.getFile()).text() : [...new Uint8Array(await (await h.getFile()).arrayBuffer())];
    return out;
  });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [...CIRCUIT_TRACKS, { driver: 'nts-1-mk2' }]);

  step('both devices added');
  await page.goto(`http://localhost:${port}/#/devices`);
  for (let n = 0; n < 2; n++) {
    const add = page.getByRole('button', { name: 'Add to the library' }).first();
    await add.waitFor({ timeout: 30000 });
    for (let i = 0; i < 100 && (await add.isDisabled().catch(() => false)); i++) await page.waitForTimeout(100);
    await add.click();
    await page.waitForTimeout(1500);
  }
  const sentBefore = await page.evaluate(() => window.__sent.length);

  step("a Circuit Tracks template set up from the NTS-1's Controls, each knob shown by what it plays there");
  await page.goto(`http://localhost:${port}/#/devices/devices/nts-1-digital-kit-mkii/~edit/midi/controls`);
  await page.getByRole('button', { name: /Set one up on Circuit Tracks/ }).click();
  await page.getByRole('button', { name: 'Set it up' }).click();
  await page.getByRole('columnheader', { name: 'Plays' }).waitFor({ timeout: 10000 });
  await page.getByRole('cell', { name: 'Oscillator · OSC TYPE' }).waitFor({ timeout: 5000 });
  await shot(page, '1-set-up');

  step('edited: Knob 1 the cutoff, Knob 8 on the track’s channel, saved with its file');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const knob1 = page.getByLabel('What Knob 1 plays');
  const cutoff = (await knob1.locator('option').allTextContents()).find((o) => o.includes('CUTOFF'));
  await knob1.selectOption({ label: cutoff });
  await page.getByLabel("Knob 8's channel").selectOption('track');
  await shot(page, '2-editing');
  // (an open change of its page while it is edited, decision 201: listed with every page's, the 2 controls changed)
  const opened = await page.evaluate(async () => {
    const { drafts } = await import('/src/app/drafts.svelte.ts');
    for (let i = 0; i < 50 && !drafts.all.some((x) => x.kind === 'its controls'); i++) await new Promise((r) => setTimeout(r, 100));
    return drafts.all.find((x) => x.kind === 'its controls')?.changes.length ?? 0;
  });
  if (!opened) fail.push('its edit is not listed among the open changes');
  const was = await pages(page);
  await page.getByRole('button', { name: 'Save' }).click();
  await page
    .getByText(/saved\./)
    .first()
    .waitFor({ timeout: 10000 });
  await page.getByRole('cell', { name: 'Filter · CUTOFF' }).first().waitFor({ timeout: 5000 });
  await shot(page, '3-saved');
  if (await page.evaluate(async () => (await import('/src/app/drafts.svelte.ts')).drafts.all.some((x) => x.kind === 'its controls')))
    fail.push('its open change stays once it is saved');
  const now = await pages(page);
  const md = Object.entries(now).find(([n]) => n.endsWith('.md'))[1];
  if (!/- name: Knob 1\n\s+channel: 1\n\s+cc: 43/.test(md)) fail.push('Knob 1 saved as CC 43 on channel 1');
  if (!/- name: Knob 8\n\s+channel: track/.test(md)) fail.push("Knob 8 saved on the track's channel");
  if (!/^for: "\[\[devices\/nts-1-digital-kit-mkii\]\]"$/m.test(md)) fail.push('its for: the NTS-1');
  const syx = Object.keys(now).find((n) => n.endsWith('.syx'));
  if (JSON.stringify(was[syx]) === JSON.stringify(now[syx])) fail.push('its .syx written again with the edit');
  // knob 8's flags byte carries the track's channel (40) in its container `49 07 02 00 00 <ch> <flags>`
  const bytes = now[syx];
  const at = bytes.findIndex((b, i) => b === 0x49 && bytes[i + 1] === 7);
  if (at < 0 || (bytes[at + 6] & 0x40) === 0) fail.push("its .syx's Knob 8 on the track's channel");

  step("the Circuit Tracks driver's own NTS-1 template added from its Templates, each knob named by the NTS-1's driver");
  await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks/~edit/midi/templates`);
  await page.getByText('NTS-1 on a MIDI track').waitFor({ timeout: 10000 });
  await page.getByRole('button', { name: 'Add to the library' }).click();
  await page.getByRole('columnheader', { name: 'Plays' }).waitFor({ timeout: 10000 });
  for (const name of ['Oscillator · OSC A', 'Filter · CUTOFF', 'Envelope · RELEASE', 'Reverb · REVERB MIX']) await page.getByRole('cell', { name }).waitFor({ timeout: 5000 });
  if (
    !(await page
      .getByText(/^Plays/)
      .first()
      .isVisible())
  )
    fail.push('it says it plays the NTS-1');
  await shot(page, '4-brought');
  const brought = (await pages(page))['nts-1.md'];
  if (!/^plays: nts-1-mk2$/m.test(brought ?? '')) fail.push('the brought page kept as templates/circuit-tracks/nts-1 playing an nts-1-mk2');

  step('the NTS-1 lists it as set up to play it; nothing was sent to either device');
  await page.goto(`http://localhost:${port}/#/devices/devices/nts-1-digital-kit-mkii/~edit/midi/controls`);
  await page.getByText('set up to play it').first().waitFor({ timeout: 10000 });
  // the one set up for it and the driver's that plays its kind
  if ((await page.getByText('set up to play it').count()) !== 2) fail.push('the NTS-1 lists both templates that play it');
  await shot(page, '5-nts-controls');
  const sent = (await page.evaluate(() => window.__sent)).slice(sentBefore).filter((b) => b[0] >= 0x80 && b[0] < 0xf0);
  if (sent.length) fail.push(`no channel message sent, saw ${JSON.stringify(sent.slice(0, 3))}`);
} catch (e) {
  fail.push(String(e));
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
