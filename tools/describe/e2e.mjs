// A device described by hand end to end (decision 213), run by hand, not by verify: it needs Chromium and takes about 25 s.
// Web MIDI is stubbed with a USB MIDI box no driver knows. The box is kept and given a jack that passes its USB on; a setup
// is made of it; a synth with no port here is added by hand, named, with its jacks and channels, at the box's jack; its
// programs and controls are named on its Names page, one with named values and one for a program alone; its cable is
// taken off and put back on its page; its keys and its waveform go out by the box's port on the channel they are named on; a channel is renamed, one taken out and put back.
// SHOTS=<dir> keeps pictures.
//   node tools/describe/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

function fakeMidi() {
  const sent = (window.__sent = []);
  const port = (id, name, type) => {
    const p = { id, name, manufacturer: '', type, state: 'connected', connection: 'open', addEventListener() {}, removeEventListener() {}, clear() {} };
    return Object.assign(p, { open: async () => p, close: async () => p, send: (data) => void sent.push([id, ...data]) });
  };
  const access = {
    inputs: new Map([['in-box', port('in-box', 'MIDI Box', 'input')]]),
    outputs: new Map([['out-box', port('out-box', 'MIDI Box', 'output')]]),
    sysexEnabled: true,
    onstatechange: null,
    addEventListener() {},
    removeEventListener() {},
  };
  navigator.requestMIDIAccess = async () => access;
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d.name === 'midi' ? Promise.resolve({ state: 'granted' }) : query(d));
}

const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
let page;
const shot = async (name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
try {
  page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  page.setDefaultTimeout(10000);
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeMidi);
  const main = page.locator('main');
  const dialog = page.locator('dialog.dialog[open]');
  const section = (name) => main.locator(`section[aria-label="${name}"]`);
  const at = (path) => page.goto(`http://localhost:${port}/#/devices${path}`);
  const answer = async (name) => {
    const button = dialog.getByRole('button', { name, exact: true });
    await button.click({ timeout: 3000 }).catch(async () => fail.push(`the dialog could not be answered: ${await dialog.innerText()}`));
    await dialog.waitFor({ state: 'hidden' });
    await page.waitForTimeout(300);
  };
  const pageText = (name) =>
    page.evaluate(async (n) => {
      const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
      return (await (await dir.getFileHandle(`${n}.md`)).getFile()).text();
    }, name);

  step('the box kept, and a jack of it that passes its USB on');
  await at('');
  await main.locator('article.cell-ui-fold', { hasText: 'MIDI Box' }).first().getByRole('button', { name: 'Add to the library' }).click({ timeout: 40000 });
  await page.waitForTimeout(1200);
  await at('/devices/midi-box/~manage');
  await section('Jacks').getByRole('button', { name: 'Add a jack' }).click();
  await dialog.getByLabel('Name', { exact: true }).fill('Out');
  await dialog.getByRole('group', { name: 'Sends out' }).getByLabel('MIDI').check();
  await dialog.getByLabel('Passes on').selectOption({ label: 'what comes in at USB' });
  await shot('1-a-jack');
  await answer('Add');
  await section('Jacks').getByText('passes on USB').waitFor();

  step('a setup made of what is plugged in');
  await at('/devices/midi-box');
  await main.getByRole('button', { name: 'Make a setup of what is plugged in' }).click();
  await main.getByRole('button', { name: 'Make a setup of what is plugged in' }).waitFor({ state: 'detached' });

  step('a synth added by hand: its name, a cable from the box, its jacks and channels');
  await at('');
  await main.getByRole('button', { name: /Add a device/ }).first().click(); // prettier-ignore
  expect(await dialog.getByRole('button', { name: 'Add', exact: true }).isDisabled(), 'nothing added without a name');
  await dialog.getByLabel('Name', { exact: true }).fill('Attic synth');
  await dialog.getByLabel('Reached by').selectOption({ label: 'MIDI Box · Out' });
  await dialog.getByRole('button', { name: '+ MIDI thru' }).click();
  await dialog.getByRole('button', { name: '+ audio out' }).click();
  await dialog.getByLabel('Channel 1’s name').or(dialog.getByLabel("Channel 1's name")).fill('synth1');
  await dialog.getByRole('button', { name: '+ channel' }).click();
  await dialog.getByLabel('Its MIDI channel').nth(1).selectOption('10');
  await dialog.getByLabel("Channel 10's name").fill('drums');
  await dialog.getByLabel('What plays it').nth(1).selectOption('pads');
  await shot('2-add-a-device');
  await answer('Add');
  await page.waitForURL(/devices\/attic-synth/);
  await main.getByText('Main out').first().waitFor();
  await main
    .getByText(/Reached through MIDI Box/)
    .filter({ visible: true })
    .first()
    .waitFor();
  await shot('3-its-page');

  step('its programs named on its Voices, its controls on its Controls');
  await at('/devices/attic-synth/~edit/voices');
  await section('Programs').getByRole('button', { name: 'Add a program' }).click();
  await dialog.getByLabel('Name', { exact: true }).fill('epiano');
  await dialog.getByLabel('Program', { exact: true }).fill('1');
  await answer('Add');
  await section('Programs').getByText('epiano').waitFor();
  await shot('4-its-programs');
  await at('/devices/attic-synth/~edit/controls');
  await section('Controls').getByRole('button', { name: 'Add a control' }).click();
  await dialog.getByLabel('Name', { exact: true }).fill('waveform');
  await dialog.getByLabel('CC number').fill('10');
  await dialog.getByRole('button', { name: 'Named', exact: true }).click();
  await dialog.getByLabel("Value 1's name").fill('sine');
  await dialog.getByLabel('Value 1 to').fill('25');
  await dialog.getByRole('button', { name: '+ value' }).click();
  await dialog.getByLabel("Value 2's name").fill('square');
  await dialog.getByLabel('Value 2 to').fill('50');
  await shot('4-a-control');
  await answer('Add');
  await section('Controls').getByRole('button', { name: 'Add a control' }).click();
  await dialog.getByLabel('Name', { exact: true }).fill('tone');
  await dialog.getByLabel('CC number').fill('42');
  await dialog.getByLabel('While program').selectOption({ label: 'epiano, program 1' });
  await answer('Add');
  await section('Controls').getByText('sine, square').waitFor();
  await section('Controls').getByText('epiano 1').waitFor();
  await shot('5-names');

  step('a channel renamed keeps what is named on it; one taken out is put back by Undo');
  await at('/devices/attic-synth/~manage');
  await shot('5-its-manage');
  await section('Channels').getByText('synth1', { exact: true }).click();
  await dialog.getByLabel('Name', { exact: true }).fill('lead');
  await answer('Keep');
  await section('Channels').getByText('lead').first().waitFor();
  await at('/devices/attic-synth/~edit/controls');
  await section('Controls').getByText('lead').first().waitFor();
  await at('/devices/attic-synth/~manage');
  let text = await pageText('attic-synth');
  expect(/id: synth1/.test(text) && /name: lead/.test(text) && /part: synth1/.test(text), `its id kept: ${text}`);
  await section('Channels').getByRole('button', { name: 'Take lead out' }).click();
  expect(/1 program and 2 controls/.test(await dialog.innerText()), 'what goes with a channel said first');
  await answer('Take out');
  await section('Channels').getByText('lead').waitFor({ state: 'detached' });
  await page.locator('li.toast', { hasText: 'lead taken out' }).getByRole('button', { name: 'Undo' }).click();
  await section('Channels').getByText('lead').waitFor();
  expect((await pageText('attic-synth')) === text, 'the page as it was');

  step('its keys and its waveform played, out by the box’s port');
  await at('/devices/attic-synth');
  const outside = section('Its graph');
  await outside.locator('[data-node="devices/midi-box"]').waitFor();
  await shot('6-its-outside');
  await outside.getByRole('button', { name: 'Grid' }).click();
  const line = outside.locator('tr[data-jack]', { hasText: 'MIDI Box' });
  await line.getByRole('button', { name: /^Take the cable to MIDI Box off/ }).click();
  await outside.locator('tr[data-jack]', { hasText: 'MIDI Box' }).waitFor({ state: 'detached' });
  await outside.getByLabel(/^Put a cable on .*, in$/).first().selectOption({ label: 'Out' }); // prettier-ignore
  await line.waitFor();
  await shot('6-its-jacks');
  await at('/devices/attic-synth/~control');
  await main.getByText('waveform', { exact: true }).waitFor();
  await main.locator('select, button').filter({ hasText: 'square' }).first().waitFor();
  const choice = main.locator('select').filter({ hasText: 'square' }).first();
  if (await choice.count()) await choice.selectOption({ label: 'square' });
  else await main.getByRole('button', { name: 'square' }).or(main.getByRole('radio', { name: 'square' })).first().click(); // prettier-ignore
  await page.waitForTimeout(300);
  await shot('6-its-face');
  await main.getByText(/Reached through MIDI Box’s Out/).first().waitFor(); // prettier-ignore
  const key = main.getByRole('button', { name: /^C-?\d+$/ }).first();
  await key.scrollIntoViewIfNeeded();
  const box = await key.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.8);
  await page.mouse.down();
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const sent = await page.evaluate(() => window.__sent.filter((m) => m[1] < 0xf0));
  expect(sent.some((m) => m[0] === 'out-box' && m[1] === 0xb0 && m[2] === 10 && m[3] === 26), `square sent as 26 by the box: ${JSON.stringify(sent)}`); // prettier-ignore
  expect(
    sent.some((m) => m[0] === 'out-box' && m[1] === 0x90),
    `a note on channel 1 by the box: ${JSON.stringify(sent)}`,
  );
  await shot('7-played');
} catch (e) {
  fail.push(String(e.message ?? e));
  await page?.screenshot({ path: '/tmp/describe-failed.png' });
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n  ${fail.join('\n  ')}`);
  process.exit(1);
}
console.log('✓ a device described by hand and played through a cable, end to end');
