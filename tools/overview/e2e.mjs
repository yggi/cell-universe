// The tree's rows and the MIDI tab's grid end to end (decision 096), run by hand, not by verify: it needs Chromium and
// takes about 30 s. The seed is added and its kick heard from its row in the tree, without opening it. A fake Circuit
// Tracks on Web MIDI (its model on tools/fakes/devices.mjs) is added: its row drawn as its icon, with where it is under
// its title. It sends a note, a control change and a clock with Start: the MIDI tab's grid shows each on its in row. This
// computer made to lead it (decision 095): it follows, and the run shows on its out row. The current setup is saved and expected from its row; the Circuit Tracks unplugged stays at the top of the devices, warned;
// let go of, it folds under Offline. SHOTS=<dir> keeps pictures.
//   node tools/overview/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { CIRCUIT_TRACKS, fakeDevices } from '../fakes/devices.mjs';
import { keepNow } from '../setups/keep-now.mjs';
import { choose } from '../pick.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (ok ? console.log(`ok ${what}`) : fail.push(what));
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name, clip) => process.env.SHOTS && (await (clip ?? page).screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, CIRCUIT_TRACKS);
  await page.addInitScript(() => {
    window.__buffers = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      if (this.buffer) window.__buffers++;
      return start.apply(this, a);
    };
  });
  const tree = page.getByRole('tree', { name: 'The library' });
  const row = (name) =>
    tree
      .getByRole('treeitem')
      .filter({ has: page.getByText(name, { exact: true }) })
      .first();

  step('the seed added, its kick heard from its row');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  // (the seed lands on this computer's Manage, which brings it, #272)
  await page.waitForURL(/#\/devices\/computer\/~manage/, { timeout: 30000 });
  await page.goto(`http://localhost:${port}/#/recordings`);
  await page.getByRole('searchbox', { name: 'Search the library' }).fill('kick');
  const kick = row('Kick');
  await kick.waitFor({ timeout: 10000 });
  const before = page.url();
  await kick.hover();
  await kick.getByRole('button', { name: 'Play Kick' }).click();
  await kick.getByRole('button', { name: 'Stop Kick' }).waitFor({ timeout: 5000 });
  check((await page.evaluate(() => window.__buffers)) > 0, 'the kick heard from its row');
  check(page.url() === before, 'its page not opened by the quick action');
  await page.mouse.move(800, 900);
  check(await kick.getByRole('button', { name: 'Stop Kick' }).isVisible(), 'its Stop stays while it plays, the row not pointed at');
  await shot(page, '1-kick-heard', page.locator('.pane.tree'));
  await kick.getByRole('button', { name: 'Stop Kick' }).click();
  await page.getByRole('searchbox', { name: 'Search the library' }).fill('');

  step('the Circuit Tracks added: its row its icon, where it is under its title');
  await page.goto(`http://localhost:${port}/#/devices`);
  const add = page.getByRole('button', { name: 'Add to the library' }).first();
  await add.waitFor({ timeout: 30000 });
  for (let i = 0; i < 100 && (await add.isDisabled().catch(() => false)); i++) await page.waitForTimeout(100);
  await add.click();
  await add.waitFor({ state: 'detached', timeout: 15000 });
  const ct = row('Circuit Tracks');
  await ct.waitFor({ timeout: 5000 });
  // read as it is added (decision 173): its row says so until the read ends
  for (let i = 0; i < 150 && (await ct.innerText()).includes('being read'); i++) await page.waitForTimeout(100);
  check((await ct.getByRole('img', { name: /Circuit Tracks, online/ }).count()) === 1, 'its row drawn as its icon, online');
  await shot(page, '2a-online', page.locator('.pane.tree'));
  check((await ct.innerText()).includes('Circuit Tracks MIDI'), `its port under its title (${(await ct.innerText()).replace(/\n/g, ' / ')})`);

  step('it sends a note, a control change and a clock: the grid shows each on its in row');
  const midiTab = page.getByRole('button', { name: /^MIDI/ }).first();
  if ((await midiTab.getAttribute('aria-pressed')) !== 'true') await midiTab.click();
  const pane = page.locator('#side-pane');
  const grid = pane.getByRole('table', { name: "What passes on each device's MIDI, in and out" });
  await grid.waitFor({ timeout: 5000 });
  await page.evaluate(async () => {
    const d = (b) => window.__fakes.emit('circuit-tracks', b);
    d([0x90, 60, 100]);
    d([0xb0, 74, 64]);
    d([0xfa]);
    for (let k = 0; k < 60; k++) {
      d([0xf8]);
      await new Promise((r) => setTimeout(r, 25));
    }
  });
  await page.waitForTimeout(300);
  const inRow = grid.getByRole('row').filter({ hasText: /^in/i }).first();
  const cells = await inRow.getByRole('cell').allInnerTexts();
  check(/\d+\.\d/.test(cells[1] ?? ''), `its clock's tempo (${cells[1]})`);
  check((cells[2] ?? '').includes('▶'), `its run running (${cells[2]})`);
  check((cells[4] ?? '').includes('C4') && (cells[4] ?? '').includes('×1'), `its note, held (${cells[4]})`);
  check((await inRow.getByRole('cell').nth(5).getAttribute('title'))?.includes('CC 74 = 64') ?? false, 'its control change');
  const lit = await inRow.getByRole('cell').nth(3).getAttribute('title');
  // (by its part's name, its number after: decision 212)
  check(/^Synth 1 · ch 1:/.test(lit ?? ''), `channel 1 lit, by its name (${lit})`);
  await shot(page, '2b-grid', grid);

  step('this computer leads, the Circuit Tracks follows: its part said, and the run on its out row (decision 095)');
  await choose(pane.getByRole('button', { name: "Who leads the app's clock" }), 'This computer');
  const part = grid.locator('.part').first();
  await part.waitFor({ timeout: 5000 });
  check((await part.innerText()).trim() === 'follows' && (await part.getAttribute('class')).includes('quiet'), `it follows, quiet while stopped (${await part.innerText()})`);
  await pane.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForTimeout(1500);
  const outCells = await grid.getByRole('row').filter({ hasText: /^out/i }).first().getByRole('cell').allInnerTexts();
  check(/\d+\.\d/.test(outCells[1] ?? ''), `this computer's tempo on its out row (${outCells[1]})`);
  check((outCells[2] ?? '').includes('▶'), `the run going on its out row (${outCells[2]})`);
  check((await part.getAttribute('class')).includes('normal'), 'it follows, the clock reaching its port');
  await shot(page, '2c-follows', grid);
  await pane.getByRole('button', { name: 'Stop', exact: true }).click();
  await choose(pane.getByRole('button', { name: "Who leads the app's clock" }), 'Nobody');

  step('the current setup saved and expected from its row');
  await keepNow(page, port, 'Jam');
  const jam = row('Jam');
  await jam.waitFor({ timeout: 10000 });
  check((await jam.innerText()).includes('1 of 1 here'), `its devices counted (${(await jam.innerText()).replace(/\n/g, ' / ')})`);
  await jam.hover();
  await jam.getByRole('button', { name: /Expect its devices/ }).click();
  check((await jam.innerText()).includes('loaded'), 'Jam marked loaded');

  step('the Circuit Tracks unplugged: warned at the top of the devices');
  await page.evaluate(async () => {
    const access = await navigator.requestMIDIAccess();
    access.inputs.clear();
    access.outputs.clear();
  });
  await pane.getByRole('button', { name: 'Look again' }).click();
  await ct.getByRole('img', { name: /not plugged in: Jam expects it/ }).waitFor({ timeout: 5000 });
  check((await ct.innerText()).includes('Jam expects it'), 'why it is expected, under its title');
  check(
    (await row('Devices')
      .getByRole('img', { name: /Circuit Tracks expected and not here/ })
      .count()) === 1,
    'the devices head warned',
  );
  check((await jam.getByRole('img', { name: /not here/ }).count()) === 1, 'Jam wants a look');
  await shot(page, '3-missing', page.locator('.pane.tree'));

  step('let go of: it folds under Offline');
  await jam.hover();
  await jam.getByRole('button', { name: /Expect its devices no longer/ }).click();
  const offline = row('Offline');
  await offline.waitFor({ timeout: 5000 });
  check((await offline.getAttribute('aria-expanded')) === 'true', 'Offline open, nothing being here');
  check((await tree.getByRole('treeitem', { level: 3 }).filter({ hasText: 'Circuit Tracks' }).count()) === 1, 'the Circuit Tracks under it');
  await shot(page, '4-offline', page.locator('.pane.tree'));
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`\n${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('\nall good');
