// A whole play sent to protocell end to end (decision 206), run by hand, not by verify: it needs Chromium and takes about
// 30 s. The seed's band as a play on three instruments of cells, one part muted, and a fake protocell (its model, which
// reads a play as microcell's own test writes one, losing every ninth part as a wire might): sent from the play's page,
// asked for with what isn't in it, to the first slot for plays, chosen and started; its bytes read back and compared
// with the play; stopped and played again from the device's page, sent again over itself, left, erased and undone.
// SHOTS=<dir> keeps pictures.
//   node tools/microcell/plays-e2e.mjs      (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeDevices } from '../fakes/devices.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (s) => console.log(`· ${s}`);
const port = 5200 + Math.floor(Math.random() * 700);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));

const PLAY = `---
kind: play
title: Night band
source: "[[scores/seed/band-a-minor]]"
loop: true
parts:
  - part: "0:1"
    chain:
      instrument:
        to: "[[instruments/seed/saw-bass]]"
        knobs:
          cutoff: 0.4
  - part: "0:0"
    chain:
      instrument:
        to: "[[instruments/seed/square-lead]]"
  - part: "0:2"
    chain:
      instrument:
        to: "[[instruments/seed/soft-pad]]"
  - part: "0:9"
    chain:
      instrument:
        to: "[[instruments/seed/drum-kit]]"
mix:
  strips:
    - part: "0:1"
      level: 0.5
    - part: "0:0"
      pan: 0.5
    - part: "0:2"
      mute: true
---
`;

try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 })).newPage();
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [{ driver: 'microcell-protocell', options: { dropPiece: 9 } }]);
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/protocell/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 30000 });
  await page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click();
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.keyboard.press('Enter');
  await page
    .getByText(/seed.* added|Added/i)
    .first()
    .waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  await page.evaluate(async (text) => {
    const library = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const dir = await library.getDirectoryHandle('plays', { create: true });
    const w = await (await dir.getFileHandle('night-band.md', { create: true })).createWritable();
    await w.write(text);
    await w.close();
  }, PLAY);
  await page.goto(`http://localhost:${port}/#/processors/plays/night-band`);
  await page.reload();
  await page.getByText('Night band').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  await shot(page, '1-play');

  /** What went to its configuration port since: controls set by NRPN, as [nrpn, value]. */
  const controls = (from) =>
    page.evaluate((n) => {
      const out = [];
      let at = 0;
      for (const { bytes: b } of window.__fakes.log.slice(n).filter((l) => l.bytes[0] === 0xb0 && l.to === 'protocell Config')) {
        if (b[1] === 99) at = b[2] << 7;
        if (b[1] === 98) at |= b[2];
        if (b[1] === 6) out.push([at, b[2] << 7]);
        if (b[1] === 38) out.at(-1)[1] |= b[2];
      }
      return out;
    }, from);
  const log = () => page.evaluate(() => window.__fakes.log.length);

  step('sent from its page: asked, what isn’t in it said, kept as play 1 and playing');
  let from = await log();
  await page
    .getByRole('button', { name: /Send to a device/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText(/kept there as play 1, an empty slot.*Not in it: where its parts are panned/).waitFor({ timeout: 20000 });
  await shot(page, '2-asked');
  await dialog.getByRole('button', { name: 'Send' }).click();
  await page
    .getByText(/Night band is play 1 of protocell, and plays now/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 20000 });
  expect(
    JSON.stringify(await controls(from)) ===
      JSON.stringify([
        [0xe0, 1024],
        [0x11, 16383],
      ]),
    `chosen by play.whole, then the clock started: ${JSON.stringify(await controls(from))}`,
  );

  step('on the device’s page: the one that plays, stopped, played again');
  await page.goto(`http://localhost:${port}/#/devices/devices/protocell/~edit/voices/microcell-slots`);
  const plays = page.getByRole('region', { name: 'Plays' });
  const night = plays.locator('li button.name', { hasText: 'Night band' });
  await night.waitFor({ timeout: 10000 });
  await page.waitForTimeout(800);
  await shot(page, '3-device');
  expect((await plays.locator('li.on').count()) === 1, 'the play chosen is marked');
  from = await log();
  await plays.locator('li button.name[aria-pressed="true"]').click();
  await plays.locator('li.on button.name[aria-pressed="false"]').waitFor({ timeout: 10000 });
  expect(JSON.stringify(await controls(from)) === JSON.stringify([[0x11, 0]]), `stopped, still chosen: ${JSON.stringify(await controls(from))}`);
  await night.click();
  await plays.locator('li.on button.name[aria-pressed="true"]').waitFor({ timeout: 10000 });

  step('sent again from here over itself, what it held kept first');
  const library = page.getByRole('region', { name: 'To load' });
  await library.getByRole('button', { name: 'Plays', exact: true }).click();
  await library.getByRole('button', { name: 'Load Night band' }).click();
  await dialog.getByText(/play 1, in place of “Night band”, which is read back and kept/).waitFor({ timeout: 20000 });
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await page
    .getByText(/Night band is play 1 of protocell/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 20000 });
  await page.waitForTimeout(1500);
  const kept = await page.evaluate(async () => {
    const found = [];
    const walk = async (dir, at) => {
      for await (const [n, h] of dir.entries())
        h.kind === 'directory' ? await walk(h, `${at}${n}/`) : /\.cpl$/.test(n) && found.push([at + n, [...new Uint8Array(await (await h.getFile()).arrayBuffer())]]);
    };
    await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('library'), '');
    return found;
  });
  expect(kept.length === 1 && String.fromCharCode(...kept[0][1].slice(0, 4)) === 'CPL1', `the play it held kept in the library: ${kept.map((k) => k[0])}`);
  expect(kept[0]?.[1][13] === 3, `three parts, the muted one left out: ${kept[0]?.[1][13]}`);
  console.log(`  ${kept[0]?.[0]}: ${kept[0]?.[1].length} bytes, ${kept[0]?.[1][13]} parts, ${(kept[0]?.[1][6] + kept[0]?.[1][7] * 256) / 100} bpm`);

  step('left: the channels on their own instruments again; erased, and undone');
  from = await log();
  await page.getByRole('button', { name: 'Leave the play' }).click();
  await page
    .getByText(/channels have their own instruments again/)
    .first()
    .waitFor({ timeout: 10000 });
  expect(
    JSON.stringify(await controls(from)) ===
      JSON.stringify([
        [0x11, 0],
        [0xe0, 0],
      ]),
    `the clock stopped, none chosen: ${JSON.stringify(await controls(from))}`,
  );
  await page.waitForTimeout(500);
  expect((await plays.locator('li.on').count()) === 0, 'none marked');
  await plays.getByRole('button', { name: 'Erase Night band' }).click();
  await dialog.getByText(/What play 1 holds is erased/).waitFor({ timeout: 5000 });
  await dialog.getByRole('button', { name: 'Erase' }).click();
  await plays.getByText(/None yet/).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await night.waitFor({ timeout: 15000 });

  step('an instrument of its own chosen while a play is');
  await night.click();
  await plays.locator('li.on').waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'clarinet' }).click();
  await page.getByRole('row').filter({ hasText: 'clarinet' }).getByText('channel 1', { exact: true }).waitFor({ timeout: 10000 });

  step('on a phone');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(300);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(wide <= 0, `no wider than the phone: ${wide} px over`);
  await shot(page, '4-phone');
} catch (e) {
  fail.push(e instanceof Error ? e.message : String(e));
  for (const c of browser.contexts()) for (const p of c.pages()) await shot(p, `failed-${Date.now()}`);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.map((f) => `✗ ${f}`).join('\n'));
  process.exit(1);
}
console.log('✓ a play sent whole to protocell, played there, stopped, sent over itself, left, erased and undone');
