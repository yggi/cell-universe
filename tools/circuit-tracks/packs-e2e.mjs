// The packs on a Circuit Tracks (decision 225) in headless Chromium against the driver's model running Circuit Hacks, run
// by hand, not by verify (about 30 s): its page given the mod's line by a read; its packs listed in one file session; one
// opened to its projects, patches, samples and own-synth patches; the pack backed up; a project taken, and put in an
// empty slot; a pattern of it saved as a score, and the score put back in another track's pattern; a scene put; a patch
// erased and undone, the own-synth patch beside it kept; the pack taken whole and sent as a new one, and that erased.
// SHOTS=<dir> keeps pictures.
//   node tools/circuit-tracks/packs-e2e.mjs   (starts Vite on a free port, and stops it)
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fakeDevices, wav48 } from '../fakes/devices.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const fail = [];
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));

// a project saved by a device (fixtures/circuit, namirsab/circuit-tracks-tools @ f064cee, MIT), named, a note in Synth 1's
// pattern 3, which its scene 1 plays
const ncs = new Uint8Array(gunzipSync(readFileSync(join(import.meta.dirname, '../../fixtures/circuit/scene-3-to-6.ncs.gz'))));
[...'Night drive'.padEnd(32)].forEach((c, i) => (ncs[0x10 + i] = c.charCodeAt(0)));
ncs[0x2e4 + 2 * 0xca8] = 1;
ncs.set([60, 6, 0, 100], 0x2e4 + 2 * 0xca8 + 4);
// a bank: a patch in record 1, an own-synth patch of the mod beside it
const bank = new Uint8Array(4096).fill(0xff);
const at = (text, o, n) => [...text.padEnd(n)].forEach((c, i) => (bank[o + i] = c.charCodeAt(0)));
bank.fill(0, 512, 512 + 340);
at('Fat Bass', 512, 16);
bank.fill(0, 512 + 340, 1024);
at('CTM1', 512 + 340, 4);
at('My own', 512 + 340 + 44, 16);
const DEVICE = [
  {
    driver: 'circuit-tracks',
    options: {
      hacks: 'RC6.01',
      pack: 2,
      packs: {
        2: { name: '01_Dusty', files: { '5/0': { file: '00_Kick.wav', bytes: wav48(600, 37) } } },
        3: {
          name: '02_Mine',
          files: {
            '3/0': { file: '00_SESSION.ncs', bytes: [...ncs] },
            '4/0': { file: '00_PATCHBANK.cpb', bytes: [...bank] },
            '5/0': { file: '00_Kick.wav', bytes: wav48(2400, 37) },
            '5/7': { file: '07_Hat.wav', bytes: wav48(600, 911) },
            '7/0': { file: '00_META.ncm', bytes: [0, 7] },
          },
        },
      },
    },
  },
];

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((r) => vite.stdout.on('data', (d) => String(d).includes('Local') && r()));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1100 }, deviceScaleFactor: shots ? 2 : 1 });
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, DEVICE);
  const shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });
  const button = (name, exact = true) => page.getByRole('button', { name, exact });
  const packs = page.getByRole('region', { name: 'Packs' });
  const on = (name, exact = true) => packs.getByRole('button', { name, exact });
  const told = (text) => page.getByText(text).first().waitFor();
  const idle = () => on('Read again').waitFor();
  const commands = () => page.evaluate(() => window.__sent.filter((b) => b[0] === 0xf0 && b[6] === 3).map((b) => b[7]));
  const confirm = async (name) => page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
  /** A page picked in the library's dialog by its title. */
  const pick = async (title) => {
    const d = page.getByRole('dialog');
    await d.getByText(title, { exact: true }).first().click();
    await confirm('Next');
  };

  // (the first load is Vite's, which compiles the app as it is asked: the other runs' 30 s, not this page's 8)
  await page.goto(`http://localhost:${port}/#/devices`, { timeout: 30000 });
  const add = button('Add to the library').first();
  await add.waitFor({ timeout: 30000 });
  await page.waitForFunction(() => ![...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Add to the library' && b.disabled));
  await add.click();
  await add.waitFor({ state: 'detached' });
  await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks/~edit/ct-packs`);
  check(!(await commands()).length, 'no file session opened by opening the page');
  await on('Read its packs').click();
  await idle();
  const first = await commands();
  check(first.filter((c) => c === 0x40).length === 1 && first.at(-1) === 0x41, 'its packs listed in one session, closed');
  check(await on('2 Dusty loaded').isVisible(), 'the loaded pack said');

  await on('3 Mine').click();
  await on('1 Project 1').waitFor();
  check(await packs.getByText('Own-synth patches').isVisible(), 'Circuit Hacks’ layer known by the unit’s answer: own-synth patches offered');
  await on('Back up').click();
  await told(/3 · Mine is backed up: 5 files/);
  await shot('packs-1');

  await on('1 Project 1').click();
  await on('Take').click();
  await told(/^Took Night drive from 3 · Mine/);
  await idle();
  await on('2 empty').click();
  await on('Put…').click();
  await pick('Night drive');
  await confirm('Put');
  await told(/^Night drive is project 2 of 3 · Mine/);
  await on('2 Night drive').waitFor();
  await idle();
  check(true, 'a project taken, and put in an empty slot by its name');

  await on('Patterns and scenes').click();
  await on('Synth 1 pattern 3, 1 note').click();
  await on('Save as score').click();
  await told(/^Saved Night drive · Synth 1 · 3 as a score/);
  await on('MIDI 1 pattern 1, empty').click();
  await on('Put a score…').click();
  await pick('Night drive · Synth 1 · 3');
  await confirm('Replace');
  await on('MIDI 1 pattern 1, 1 note').waitFor();
  await idle();
  check(true, 'a pattern saved as a score, and the score put in another track’s pattern');
  await on('Scene 2, empty').click();
  await on('Put a scene…').click();
  await pick('Night drive');
  await page.getByRole('dialog').getByText('Scene 1', { exact: true }).click();
  await confirm('Next');
  await confirm('Put');
  await on('Scene 2, used').waitFor();
  await idle();
  check(true, 'a scene put in an empty one');
  await shot('packs-2');

  await packs.getByText('Patches', { exact: true }).click();
  await on('2 Fat Bass').click();
  await shot('packs-3');
  await on('Erase').last().click();
  await confirm('Erase');
  await told(/^Fat Bass is erased/);
  await on('2 empty').waitFor();
  await idle();
  await packs.getByText('Own-synth patches', { exact: true }).click();
  check(await on('2 My own').isVisible(), 'a patch erased, the own-synth patch in its padding left');
  await page
    .locator('li, div, article')
    .filter({ hasText: /^\s*Fat Bass is erased from 3 · Mine\.\s*Undo/ })
    .last()
    .getByRole('button', { name: 'Undo' })
    .click();
  await packs.getByText('Patches', { exact: true }).click();
  await on('2 Fat Bass').waitFor();
  await idle();
  check(true, 'and undone');

  await on('Take into the library').click();
  await page.waitForURL(/#\/bundles\/packs\/mine/);
  check(await page.getByText('Fat Bass').first().isVisible(), 'the pack taken whole');
  // (its address while it stood under Manage leads there)
  await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks/~manage/ct-packs`);
  await idle();
  await on('Send a pack…').click();
  await pick('Mine');
  await page.getByRole('dialog').getByText('Pack 5', { exact: true }).click();
  await confirm('Next');
  await confirm('Send');
  await told(/^Mine is pack 5 of Circuit Tracks/);
  await idle();
  await on('5 Mine').click();
  await on('2 Night drive').waitFor();
  check(true, 'sent as a new pack, its projects in their slots');
  await shot('packs-4');
  await on('Erase').first().click();
  await confirm('Erase');
  await told(/^5 · Mine is erased/);
  await idle();
  check(!(await on('5 Mine').count()), 'and erased');
  const all = await commands();
  check(all.filter((c) => c === 0x40).length === all.filter((c) => c === 0x41).length, 'every session opened was closed');
} catch (e) {
  fail.push(e.message);
  await browser
    .contexts()[0]
    ?.pages()[0]
    ?.screenshot({ path: join(shots ?? '/tmp', 'packs-failed.png') });
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`FAILED: ${fail.join('; ')}`);
  process.exit(1);
}
console.log('ok');
