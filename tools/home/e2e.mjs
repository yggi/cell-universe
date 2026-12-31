// The home end to end (decisions 089 and 174), run by hand, not by verify: it needs Chromium and takes about 30 s. Web MIDI
// is stubbed with the Circuit Tracks' model and the audio with a Scarlett 2i2 USB hearing it (tools/fakes/devices.mjs). Both
// are added; the home draws the current setup's diagram (a plate for the Circuit Tracks, the Scarlett the computer's) and the
// status grid, its gauges and lamps each once, all on one screen with nothing scrolling, the journal the context's History;
// its wires are checked from the setup's diagram and the lamps follow; a plate chosen brings the device's actions; nothing is
// drawn green but a toast; a page that can't be read is a problem that moves nothing, listed in the status with Ignore;
// the home's page is written on Edit, changed, and the home follows it; on a phone the areas stack with no sideways scroll.
// SHOTS=<dir> keeps pictures.
//   node tools/home/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeDevices, SCARLETT } from '../fakes/devices.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
const expect = (ok, what) => ok || fail.push(what);
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  // the Circuit Tracks' model and a Scarlett hearing it while their cable is in (decision 112)
  await page.addInitScript(fakeDevices, [{ driver: 'circuit-tracks' }, SCARLETT]);

  step('the devices view: the Circuit Tracks on MIDI and the Scarlett on audio, both added');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.locator('article.cell-ui-fold.fresh').filter({ hasText: 'Circuit Tracks' }).first().waitFor({ timeout: 30000 });
  await page.locator('article.cell-ui-fold.fresh').filter({ hasText: 'Circuit Tracks' }).getByRole('button', { name: /^Add/ }).click();
  await page.waitForTimeout(800);
  // the Scarlett, which no driver of its own claims, is this computer's: kept from its Edit › Audio (decision 167)
  await page.goto(`http://localhost:${port}/#/devices/computer/~manage/audio`);
  await page.getByRole('list', { name: 'Its interfaces' }).getByRole('listitem').filter({ hasText: 'Scarlett 2i2 USB' }).getByRole('button', { name: 'Keep a page' }).click();
  await page.waitForTimeout(800);
  // nothing drawn green for being online (decision 089): green is a verdict, a moment's, and a toast's
  const greens = () =>
    page.evaluate(() => {
      const green = ['rgb(61, 220, 132)', 'rgb(73, 214, 154)'];
      const out = [];
      for (const el of document.querySelectorAll('.shell *')) {
        if (el.closest('[class*="toast"], .sr, [role="status"]')) continue;
        const s = getComputedStyle(el);
        for (const v of [s.color, s.backgroundColor, s.borderTopColor, s.fill, s.stroke])
          if (green.includes(v)) out.push(`${el.tagName.toLowerCase()}.${el.className?.baseVal ?? el.className}`);
      }
      return [...new Set(out)];
    });
  const onDevices = await greens();
  expect(!onDevices.length, `nothing green on the devices view: ${onDevices.join(', ')}`);

  step('the home: the setup and the status grid on one screen, the journal the context’s History');
  await page.goto(`http://localhost:${port}/#/overview`);
  const diagram = page.getByRole('region', { name: 'Setup', exact: true });
  await diagram.waitFor({ timeout: 10000 });
  await diagram.locator('.plate').filter({ hasText: 'Circuit Tracks' }).waitFor({ timeout: 10000 });
  expect((await diagram.locator('.plate').count()) === 1, `one plate, the Scarlett the computer's: ${await diagram.locator('.plate').allInnerTexts()}`);
  expect((await diagram.locator('.computer').innerText()).includes('Scarlett 2i2 USB'), "the Scarlett among the computer's audio");
  const status = page.getByRole('region', { name: 'Status' });
  expect(await status.isVisible(), 'the status shown');
  expect(await page.getByRole('complementary', { name: 'Context' }).getByRole('region', { name: 'History' }).isVisible(), "the History in the home's context");
  const names = (await status.locator('.tile .word').allInnerTexts()).map((t) => t.trim().toUpperCase());
  expect(names.length === new Set(names).size && names.includes('CLOCK') && names.includes('RECORDINGS'), `each reading once in the status: ${names.join()}`);
  const sections = await status.locator('section.section > h3').allInnerTexts();
  expect(sections.map((t) => t.toUpperCase()).join() === 'USE,EDIT,MANAGE,LIBRARY', `the status in sections: ${sections.join()}`);
  // a tile's ⋯ holds its way and its actions: Recordings' Record among them
  await status.getByRole('button', { name: 'More for Recordings' }).click();
  expect(await status.getByRole('menuitem', { name: 'Record', exact: true }).isVisible(), 'Record among the actions of Recordings');
  await page.keyboard.press('Escape');
  const stored = await status.getByLabel(/^Storage:/).innerText();
  expect(/\d+ pages?/.test(stored), `the library's pages on the Storage tile: ${stored}`);
  const midi = status.getByLabel(/^MIDI:/);
  expect(/1 device answering/.test((await midi.getAttribute('aria-label')) ?? ''), `the MIDI lamp: ${await midi.getAttribute('aria-label')}`);
  const still = await page.evaluate(() => {
    const view = document.querySelector('main.view');
    return { view: view.scrollHeight - view.clientHeight, page: document.documentElement.scrollWidth - innerWidth };
  });
  expect(still.view <= 1 && still.page <= 0, `nothing scrolls: ${JSON.stringify(still)}`);
  // the app settles (what the seed and the devices start ends), and the bar's hairline goes with its work
  const rests = await page
    .waitForFunction(() => !document.querySelector('header.bar > .hairline'), null, { timeout: 20000 })
    .then(() => true)
    .catch(() => false);
  expect(rests, `no hairline under the bar once all rests: ${await page.locator('header.bar > .hairline').evaluateAll((hs) => hs.map((h) => h.className).join())}`);
  expect((await diagram.getByRole('tab', { name: 'Now' }).getAttribute('aria-selected')) === 'true', 'the setup shown is the chosen tab');
  const onHome = await greens();
  expect(!onHome.length, `nothing green on the home: ${onHome.join(', ')}`);
  await shot(page, '1-home');

  step('its wires checked from the setup’s diagram, the lamp and the runs following');
  const check = diagram.getByRole('button', { name: /^Check \d wires?/ });
  const before = await page
    .getByRole('region', { name: 'Status' })
    .getByLabel(/^Wires:/)
    .getAttribute('aria-label');
  await check.click();
  await page.waitForFunction(() => !document.querySelector('[aria-label="Setup"]')?.textContent.includes('Checking…'), null, { timeout: 15000 });
  const after = await page
    .getByRole('region', { name: 'Status' })
    .getByLabel(/^Wires:/)
    .getAttribute('aria-label');
  expect(/2 of 2 wires/.test(after ?? ''), `the wires lamp after the check: ${before} → ${after}`);
  expect((await diagram.locator('g.run.verified').count()) >= 1, 'the USB cable drawn checked');

  step('the Circuit Tracks starts its clock: a moment said, its tile and plate lit, kept in the History');
  await page.evaluate(async () => {
    window.__fakes.emit('circuit-tracks', [0xfa]);
    for (let i = 0; i < 48; i++) {
      window.__fakes.emit('circuit-tracks', [0xf8]);
      await new Promise((r) => setTimeout(r, 20));
    }
  });
  const moment = page.getByRole('region', { name: 'Status' }).locator('p.moment');
  await page.waitForFunction(() => /Circuit Tracks (started|stopped)/.test(document.querySelector('[aria-label="Status"] p.moment')?.textContent ?? ''), null, { timeout: 10000 });
  expect(/Circuit Tracks (started \(Start\)|started sending its clock)/.test(await moment.innerText()), `the moment said: ${await moment.innerText()}`);
  expect((await page.getByRole('region', { name: 'Status' }).locator('.tile.moment').count()) >= 1, 'a tile lit by the moment');
  expect((await diagram.locator('.plate.moment').count()) === 1, 'the Circuit Tracks plate lit by the moment');
  const history = await page.getByRole('complementary', { name: 'Context' }).getByRole('region', { name: 'History' }).innerText();
  expect(/Circuit Tracks started/.test(history), `the moment in the History: ${history}`);
  await shot(page, '1b-moment');

  step("a plate chosen: the device's actions in the strip, its page beside them");
  await diagram.locator('.plate').filter({ hasText: 'Circuit Tracks' }).click();
  const strip = page.getByLabel('Circuit Tracks: what it can do');
  await strip.waitFor({ timeout: 5000 });
  expect(await strip.getByRole('toolbar', { name: 'Actions' }).getByRole('button', { name: 'Read' }).isVisible(), 'Read among its actions');
  expect((await strip.getByRole('link', { name: 'Its page' }).getAttribute('href')) === '#/devices/devices/circuit-tracks', 'its page linked');
  await shot(page, '2-chosen');

  step('a page that can’t be read: a problem told, nothing moved, listed in the status, ignored');
  // the library's .history/ as kept (decision 176): its files' text, or what the library holds instead where it isn't
  // there yet, so a run that misses it says what there was (cell-universe#266)
  const historyKept = () =>
    page.evaluate(async () => {
      const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      // (a month's file read while the app writes it again can be gone or unreadable for that moment: read again, up to
      // ten times 100 ms apart; and its months' files alone, a write under way showing Chromium's swap file beside them)
      let problem;
      for (let tries = 0; tries < 10; tries++, await new Promise((r) => setTimeout(r, 100)))
        try {
          const dir = await lib.getDirectoryHandle('.history');
          const out = [];
          for await (const [name, h] of dir) if (name.endsWith('.jsonl')) out.push(await (await h.getFile()).text());
          return out.join('');
        } catch (e) {
          problem = e.name;
        }
      const names = [];
      for await (const [name] of lib) names.push(name);
      return `(.history not read in ten tries: ${problem}; the library holds ${names.sort().join(', ')})`;
    });
  // (the history is written as it happens, a write at a time after the change: kept before the reload, or a reload
  // under a write still queued loses it, as on a slow runner)
  const keptBefore = Date.now();
  for (let k = await historyKept(); !(/Added devices\/circuit-tracks/.test(k) && /Circuit Tracks started/.test(k)); k = await historyKept()) {
    if (Date.now() - keptBefore > 10000) {
      fail.push(`the history not kept within 10 s, before the reload: ${k.slice(0, 400)}`);
      break;
    }
    await page.waitForTimeout(100);
  }
  console.log(`  (the history kept ${Date.now() - keptBefore} ms after the moment was seen)`);
  const top = async () => page.evaluate(() => document.querySelector('[aria-label="Setup"]')?.getBoundingClientRect().top ?? -1);
  const was = await top();
  await page.evaluate(async () => {
    const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const w = await (await lib.getFileHandle('broken.md', { create: true })).createWritable();
    await w.write('---\ntitle: Broken\nkind: nothing-at-all\n---\n');
    await w.close();
  });
  await page.reload();
  await page.getByRole('region', { name: 'Setup', exact: true }).waitFor({ timeout: 15000 });
  // the history kept in the library's .history/ (decision 176): read back after the reload
  const kept = await historyKept();
  expect(/Added devices\/circuit-tracks/.test(kept) && /Circuit Tracks started/.test(kept), `the history kept in .history/: ${kept.slice(0, 400)}`);
  const afterReload = page.getByRole('complementary', { name: 'Context' }).getByRole('region', { name: 'History' });
  await afterReload
    .getByText(/Added devices\/circuit-tracks/)
    .first()
    .waitFor({ timeout: 10000 });
  expect(/Circuit Tracks started/.test(await afterReload.innerText()), `the moments read back after a reload: ${await afterReload.innerText()}`);
  const problems = page.getByRole('region', { name: 'Status' }).getByRole('list', { name: 'Problems' });
  await problems.waitFor({ timeout: 15000 });
  expect((await problems.innerText()).includes('broken'), `the broken page among the problems: ${await problems.innerText()}`);
  expect((await top()) === was, `the setup where it was: ${was} → ${await top()}`);
  await problems.getByRole('listitem').filter({ hasText: 'broken' }).getByRole('button', { name: 'Ignore' }).click();
  expect(!(await problems.count()), 'the problem ignored');
  await page.reload();
  await page.getByRole('region', { name: 'Setup', exact: true }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  expect(!(await page.getByRole('region', { name: 'Status' }).getByRole('list', { name: 'Problems' }).count()), 'still ignored after a reload');

  step('the home edited: its page written, its gauges changed, the home following');
  await page.getByRole('toolbar', { name: 'Actions' }).first().getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Edit the home' }).click();
  await page.waitForURL(/#\/data\/views\/screens\/home/, { timeout: 10000 });
  await page.getByRole('region', { name: 'Status' }).waitFor({ timeout: 10000 });
  const home = await page.evaluate(async () => {
    const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const dir = await (await lib.getDirectoryHandle('views')).getDirectoryHandle('screens');
    return (await (await dir.getFileHandle('home.md')).getFile()).text();
  });
  expect(home.includes('layout: home') && home.includes('```setup area=setup') && home.includes('```status area=status'), `the home's page:\n${home}`);
  await page.evaluate(
    async (text) => {
      const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      const dir = await (await lib.getDirectoryHandle('views')).getDirectoryHandle('screens');
      const w = await (await dir.getFileHandle('home.md')).createWritable();
      await w.write(text);
      await w.close();
    },
    home.replace('large clock setup storage', 'large midi recordings'),
  );
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.reload();
  await page.getByRole('region', { name: 'Setup', exact: true }).waitFor({ timeout: 15000 });
  const gauges = (await page.getByRole('region', { name: 'Status' }).locator('.tile.large .word').allInnerTexts()).map((t) => t.trim().toUpperCase());
  expect(gauges.join() === 'MIDI,RECORDINGS', `the large tiles as the page names them: ${gauges.join()}`);
  expect(
    await page
      .getByRole('region', { name: 'Status' })
      .getByLabel(/^Clock:/)
      .isVisible(),
    'the clock a lamp now',
  );

  step('on a phone: the areas stacked, the status first, nothing sideways');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  const order = await page.evaluate(() => ['Status', 'Setup'].map((n) => document.querySelector(`[aria-label="${n}"]`)?.getBoundingClientRect().top ?? -1));
  expect(order[0] < order[1], `stacked in order: ${order.join(', ')}`);
  expect((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'no sideways scroll on a phone');
  await shot(page, '3-phone');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('✓ the home end to end');
