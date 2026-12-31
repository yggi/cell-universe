// A device's own page end to end (decision 177), run by hand, not by verify: it needs Chromium and takes about 40 s. A
// fake Circuit Tracks and a Scarlett hearing it are added, what is plugged in kept as Studio with a route from the
// Circuit Tracks' outputs to the Scarlett's inputs, and loaded. The Circuit Tracks' page: its outside a
// net, the route on Outputs and its USB cable to this computer, the Scarlett's inputs a jack of this computer, a node that
// leads to its page, then a grid, a line a jack (decision 214); its Play page its inside; its uses a table, Play, Edit and Manage by its roles; its Start and clock a moment over the table, its
// plate and its Sequencer's head lit; its graph large in the app's one sheet and back by Escape; on a phone's width its
// graph with nothing scrolling sideways; this computer's keys held by two fingers, one sliding on, an
// octave up (decision 178); its drums' pads struck by two fingers, one sliding on (decision 179); the home's diagram
// large by the same badge. SHOTS=<dir> keeps pictures.
//   node tools/device-page/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeDevices, SCARLETT } from '../fakes/devices.mjs';
import { keepNow } from '../setups/keep-now.mjs';
import { choose } from '../pick.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const expect = (ok, what) => (ok ? console.log(`ok ${what}`) : fail.push(what));
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name, clip) => process.env.SHOTS && (await (clip ?? page).screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [{ driver: 'circuit-tracks' }, SCARLETT]);

  step('the Circuit Tracks and the Scarlett added');
  await page.goto(`http://localhost:${port}/#/devices`);
  const fresh = page.locator('article.cell-ui-fold.fresh').filter({ hasText: 'Circuit Tracks' }).first();
  await fresh.waitFor({ timeout: 30000 });
  await fresh.getByRole('button', { name: /^Add/ }).click();
  await page.waitForTimeout(800);
  await page.goto(`http://localhost:${port}/#/devices/computer/~manage/audio`);
  await page.getByRole('list', { name: 'Its interfaces' }).getByRole('listitem').filter({ hasText: 'Scarlett 2i2 USB' }).getByRole('button', { name: 'Keep a page' }).click();
  await page.waitForTimeout(800);

  step('Studio kept, a route from its outputs to the Scarlett, loaded');
  await keepNow(page, port, 'Studio');
  await page.evaluate(() => (location.hash = '#/setups/setups/studio/~cables'));
  await choose(page.locator('form.add [aria-label="Cable from"]'), 'Circuit Tracks');
  await choose(page.locator('form.add [aria-label="Cable to"]'), 'Scarlett 2i2 USB');
  await page.getByRole('button', { name: 'Add a cable' }).click();
  await page.waitForTimeout(800);
  // loaded: its devices expected, from its row in the tree (decision 096)
  const studio = page
    .getByRole('tree', { name: 'The library' })
    .getByRole('treeitem')
    .filter({ has: page.getByText('Studio', { exact: true }) })
    .first();
  await studio.hover();
  await studio.getByRole('button', { name: /^Expect its devices/ }).click();
  await page.waitForTimeout(300);

  step('its page: its graph, its jacks a row each, the route and its USB cable');
  await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks`);
  const graph = page.getByRole('region', { name: 'Its graph' });
  const me = graph.locator('[data-node="devices/circuit-tracks"]');
  await me.waitFor({ timeout: 15000 });
  const mine = (await me.innerText()).replace(/\s+/g, ' ');
  expect(/Outputs/.test(mine) && /USB/.test(mine) && /MIDI In/.test(mine), `its jacks a row each: ${mine}`);
  expect(/In Studio/.test(await graph.innerText()), 'drawn in the loaded setup, Studio');
  const wires = graph.locator('[data-wire]');
  expect((await wires.count()) === 2, `two wires drawn, the route and the cable: ${await wires.count()}`);
  const computer = (await graph.locator('[data-node="computer"]').innerText()).replace(/\s+/g, ' ');
  expect(/Scarlett 2i2 USB/.test(computer), `the Scarlett's inputs a jack of this computer: ${computer}`);
  expect((await graph.getByRole('link', { name: /This computer/ }).count()) === 1, 'this computer a node at its USB cable');
  const views = graph.getByRole('group', { name: 'How its cables are drawn' });
  await views.getByRole('button', { name: 'Grid' }).click();
  const jacks = graph.getByRole('table', { name: 'Its jacks' });
  const rows = (await jacks.locator('tr[data-jack]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
  expect(rows.length >= 6, `a line a jack: ${rows.length}`);
  expect(
    rows.some((r) => /^Outputs.*Scarlett 2i2 USB/.test(r)),
    `the route on its outputs: ${rows.join(' | ')}`,
  );
  expect(
    rows.some((r) => /^USB.*This computer/.test(r)),
    'its USB cable on its USB line',
  );
  await shot(page, '1-jacks');
  await views.getByRole('button', { name: 'Net' }).click();
  await me.waitFor({ timeout: 5000 });

  step('its inside (decision 207): one sequencer of eight tracks, its instruments, its mixer, its jacks and what is in them');
  {
    await page.evaluate(() => (location.hash = '#/devices/devices/circuit-tracks/~control'));
    const graph = page.getByRole('region', { name: 'Its inside' });
    const flow = graph.locator('[data-stage-graph]');
    // (more rows than a net is read with on a page: a grid until one is chosen, decision 219)
    await graph.locator('[data-stage-grid]').waitFor({ timeout: 10000 });
    await graph.getByRole('group', { name: 'How it is drawn' }).getByRole('button', { name: 'Net' }).click();
    await flow.locator('[data-node="mixer"]').waitFor({ timeout: 10000 });
    const said = async (id) => (await flow.locator(`[data-node="${id}"]`).innerText()).replace(/\n/g, ' ');
    const tracks = await said('sequencer');
    expect(
      ['Transport', 'Synth 1', 'Synth 2', 'MIDI 1', 'MIDI 2', 'Drum 1', 'Drum 4'].every((p) => tracks.includes(p)),
      `one sequencer, its transport and eight tracks: ${tracks}`,
    );
    expect(
      /nothing plugged in/.test(await said('in:midi-in')) && /This computer/.test(await said('in:usb')),
      `what is in its jacks: ${await said('in:midi-in')}, ${await said('in:usb')}`,
    );
    expect(/This computer/.test(await said('out:outputs')), `where its outputs go: ${await said('out:outputs')}`);
    const channels = (await said('channels')).replace(/\s+/g, ' ');
    expect(
      /Synth 2 2/.test(channels) && /Drum 3 note 64 10/.test(channels) && /Project mix, effects 16/.test(channels),
      `each part on its channel, the drums one, the project its own: ${channels}`,
    );
    expect((await flow.locator('[data-wire^="in:usb/"]').count()) === 1, 'a cable one line, taken apart by channel');
    await page.evaluate(() => window.__fakes.emit('circuit-tracks', [0xbf, 12, 64]));
    await flow.locator('[data-node="mixer"] [data-row="synth1"] [data-cell="level"] .bar').waitFor({ timeout: 5000 });
    expect(true, 'Synth 1’s level shown once the device sends it');
    // (its reverb send for Synth 1: CC 88 on the project's channel, in the Programmer's Reference Guide)
    await page.evaluate(() => window.__fakes.emit('circuit-tracks', [0xbf, 88, 96]));
    await flow.locator('[data-node="mixer"] [data-row="synth1"] [data-cell="reverb"] .bar').waitFor({ timeout: 5000 });
    expect(!(await flow.locator('[data-node="mixer"] [data-cell="delay"] .bar').count()), 'its reverb send shown, its delay’s still not read');
    const seen = await flow.evaluate((g) => {
      const box = g.getBoundingClientRect();
      const out = g.querySelector('[data-node="out:outputs"]').getBoundingClientRect();
      return out.right <= box.right && out.left >= box.left;
    });
    expect(seen, 'drawn whole, to its outputs');
    await shot(page, '1-flow');
    // a row's own, then what is inside the mixer
    await flow.locator('[data-node="mixer"] [data-row="synth1"] button').click();
    const face = page.locator('[data-node-face="mixer/synth1"]');
    await face.getByRole('slider', { name: /reverb/ }).waitFor({ timeout: 5000 });
    await shot(page, '1-flow-row');
    await flow.getByRole('button', { name: 'Open Mixer' }).click();
    await flow.locator('[data-node="reverb"]').waitFor({ timeout: 5000 });
    expect(!(await face.count()) && (await flow.locator('[data-node="filter"]').count()) === 1, 'its effects and its master filter inside its mixer');
    await flow.locator('[data-node="reverb"] .title').click();
    await page.locator('[data-node-face="reverb"]').getByRole('group', { name: 'how much of each' }).waitFor({ timeout: 5000 });
    await page.waitForTimeout(300);
    await shot(page, '1-flow-mixer');
    await page
      .getByRole('navigation', { name: /^Where in/ })
      .getByRole('button')
      .first()
      .click();
    await flow.locator('[data-node="mixer"]').waitFor({ timeout: 5000 });
    // the same graph as a grid: a line a track, read across; a wire that leaves its line named
    const drawn = graph.getByRole('group', { name: 'How it is drawn' });
    await drawn.getByRole('button', { name: 'Grid' }).click();
    const grid = graph.locator('[data-stage-grid]');
    await grid.locator('[data-line="Synth 1"]').waitFor({ timeout: 5000 });
    const lines = await grid.locator('[data-line]').evaluateAll((all) => all.map((x) => x.getAttribute('data-line')));
    expect(lines.join() === 'MIDI,Clock,Synth 1,Synth 2,MIDI 1,MIDI 2,Drum 1,Drum 2,Drum 3,Drum 4,Project,Main', `a line a track: ${lines.join()}`);
    const line = async (l) => (await grid.locator(`[data-line="${l}"]`).innerText()).replace(/\s+/g, ' ');
    expect(/→ MIDI Out .*← Inputs 1 and 2 · 1/.test(await line('MIDI 1')), `where it leaves the device and comes back: ${await line('MIDI 1')}`);
    expect(/→ Outputs.* This computer/.test(await line('Main')), `its outputs, and what is in them: ${await line('Main')}`);
    expect((await grid.locator('[data-line="Synth 1"] [data-cell="level"] .bar').count()) === 1, 'its level on its line');
    await grid.locator('[data-line="Synth 1"] [data-node="mixer"] button').click();
    await face.getByRole('slider', { name: /reverb/ }).waitFor({ timeout: 5000 });
    await page.waitForTimeout(200);
    await shot(page, '1-grid');
    await grid.getByRole('button', { name: 'Open Mixer' }).click();
    await grid.locator('[data-line="Reverb"] [data-node="sum"]').waitFor({ timeout: 5000 });
    await shot(page, '1-grid-mixer');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'the grid scrolls in its own box on a phone');
    await shot(page, '1-grid-phone');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page
      .getByRole('navigation', { name: /^Where in/ })
      .getByRole('button')
      .first()
      .click();
    await graph.getByRole('button', { name: /^Open Inside .* large$/ }).click();
    await page
      .getByRole('dialog', { name: /^Inside / })
      .locator('[data-line="Main"]')
      .waitFor({ timeout: 5000 });
    await shot(page, '1-grid-large');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    // and as a rack: a column a track, every knob open in it, what they share across them
    await drawn.getByRole('button', { name: 'Rack' }).click();
    const rack = graph.locator('[data-stage-rack]');
    await rack.locator('[data-column="Synth 1"]').waitFor({ timeout: 5000 });
    const inRack = await rack.locator('[data-column]').evaluateAll((all) => all.map((x) => x.getAttribute('data-column')));
    expect(inRack.join() === 'Synth 1,Synth 2,MIDI 1,MIDI 2,Drum 1,Drum 2,Drum 3,Drum 4', `a column a track: ${inRack.join()}`);
    const knobs = (at) => rack.locator(at).getByRole('slider').count();
    const open = [await knobs('[data-column="Synth 1"] [data-node="mixer"]'), await knobs('[data-column="Drum 1"] [data-node="sampler"]'), await knobs('[data-node="mixer"].band')];
    expect(
      open.every((n) => n > 1),
      `its knobs open in its columns and across them: ${open.join(', ')}`,
    );
    await shot(page, '1-rack');
    await rack.getByRole('button', { name: /^Mixer: shut/ }).click();
    expect(
      (await knobs('[data-column="Synth 1"] [data-node="mixer"]')) === 0 && (await rack.locator('[data-column="Synth 1"] [data-cell="level"] .bar').count()) === 1,
      'a row shut says its values',
    );
    await rack.getByRole('button', { name: /^Mixer: open/ }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'the rack on a phone, a column at a time');
    await shot(page, '1-rack-phone');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await drawn.getByRole('button', { name: 'Net' }).click();
    await flow.locator('[data-node="mixer"]').waitFor({ timeout: 5000 });
    await graph.getByRole('button', { name: /^Open Inside .* large$/ }).click();
    const wide = page.getByRole('dialog', { name: /^Inside / });
    await wide.locator('[data-node="mixer"]').waitFor({ timeout: 5000 });
    await page.waitForTimeout(400);
    await shot(page, '1-flow-large');
    await page.keyboard.press('Escape');
    await wide.waitFor({ state: 'hidden', timeout: 5000 });
    await page.reload();
    await flow.locator('[data-node="mixer"]').waitFor({ timeout: 15000 });
    expect(true, 'the view looked at kept');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(600);
    expect(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'its inside scrolls nothing sideways on a phone');
    await shot(page, '1-flow-phone');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => (location.hash = '#/devices/devices/circuit-tracks'));
    await me.waitFor({ timeout: 5000 });
  }

  step('what it has: a feature a row, Play, Edit and Manage along its head (decision 215)');
  const table = page.getByRole('table', { name: 'What it has, by feature' });
  const heads = (await table.locator('thead th').allInnerTexts()).map((t) => t.split('\n')[0].trim());
  expect(heads.join('|') === 'Play|Edit|Manage', `the tiers along its head: ${heads.join(' | ')}`);
  const row = (name) => table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${name}`) }) });
  const cell = async (name, tier) => (await row(name).locator('td').nth(tier).innerText()).replace(/\s+/g, ' ');
  for (const f of ['Sequencer', 'Synths', 'Sampler', 'Mixer', 'The device']) expect((await row(f).count()) === 1, `a row for ${f}`);
  expect(/Synth 1, Synth 2/.test(await cell('Synths', 0)), `its synths played: ${await cell('Synths', 0)}`);
  expect(/Patch editor[\s\S]*On it and for it/.test(await cell('Synths', 1)), `its patches and their editor: ${await cell('Synths', 1)}`);
  expect(/Channels 1, 2/.test(await cell('Synths', 2)), `its channels: ${await cell('Synths', 2)}`);
  expect(/Samples/.test(await cell('Sampler', 1)) && !/Patches/.test(await cell('Sampler', 1)), `its samples at its sampler alone: ${await cell('Sampler', 1)}`);
  await shot(page, '1-page');

  step('its Start and clock: a moment over the table, its plate and its Sequencer lit');
  await page.waitForTimeout(9000); // its coming online no longer fresh
  await page.evaluate(async () => {
    window.__fakes.emit('circuit-tracks', [0xfa]);
    for (let i = 0; i < 48; i++) {
      window.__fakes.emit('circuit-tracks', [0xf8]);
      await new Promise((r) => setTimeout(r, 20));
    }
  });
  const line = page.getByRole('region', { name: 'What it has' }).locator('p.moment');
  await page.waitForFunction(() => /Circuit Tracks (started|stopped)/.test(document.querySelector('[aria-label="What it has"] p.moment')?.textContent ?? ''), null, {
    timeout: 10000,
  });
  expect(/Circuit Tracks started/.test(await line.innerText()), `the moment said: ${await line.innerText()}`);
  expect(await graph.locator('.node.moment[data-node="devices/circuit-tracks"]').count(), 'its node lit');
  const lit = await table.locator('tbody th.moment').allInnerTexts();
  expect(
    lit.some((t) => /sequencer/i.test(t)),
    `its Sequencer's row lit: ${lit.join(' | ')}`,
  );
  await shot(page, '2-moment');

  step('its graph large in the one sheet, back by Escape');
  await graph.getByRole('button', { name: 'Open Circuit Tracks in the setup large' }).click();
  const sheet = page.getByRole('dialog', { name: 'Circuit Tracks in the setup' });
  await sheet.locator('[data-node="devices/circuit-tracks"]').waitFor({ timeout: 5000 });
  const big = await sheet.evaluate((d) => d.getBoundingClientRect().width);
  expect(big > 1000, `the sheet near the whole screen: ${big}`);
  expect((await page.locator('[data-node="devices/circuit-tracks"]').count()) === 1, 'the graph drawn once while large');
  await shot(page, '3-large');
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'hidden', timeout: 5000 });

  step("on a phone's width: its graph in its own box, nothing scrolling sideways");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  expect(!wide, 'nothing scrolls sideways');
  expect((await wires.count()) === 2, 'its wires still drawn');
  await shot(page, '4-phone');
  await page.setViewportSize({ width: 1440, height: 1000 });

  step("this computer's keys (decision 178): two fingers at once, one sliding on, the octave switched");
  {
    const midiTab = page.getByRole('button', { name: /^MIDI/ }).first();
    if ((await midiTab.getAttribute('aria-pressed')) !== 'true') await midiTab.click();
    const keys = page.locator('#side-pane').getByRole('group', { name: "This computer's keys" });
    await keys.waitFor({ timeout: 5000 });
    const box = async (name) => await keys.getByRole('button', { name, exact: true }).boundingBox();
    const at = (b) => ({ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height - 6) });
    const c4 = at(await box('C4'));
    const e4 = at(await box('E4'));
    const f4 = at(await box('F4'));
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, i) => ({ ...p, id: p.id ?? i })) });
    const pressed = () => keys.locator('button[data-note][aria-pressed="true"]').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
    await touch('touchStart', [{ ...c4, id: 1 }]);
    await touch('touchStart', [
      { ...c4, id: 1 },
      { ...e4, id: 2 },
    ]);
    await page.waitForTimeout(100);
    const both = await pressed();
    expect(both.includes('C4') && both.includes('E4'), `two fingers hold C4 and E4: ${both.join(' ')}`);
    await touch('touchMove', [
      { ...c4, id: 1 },
      { ...f4, id: 2 },
    ]);
    await page.waitForTimeout(100);
    const slid = await pressed();
    expect(slid.includes('F4') && !slid.includes('E4') && slid.includes('C4'), `a finger slid from E4 onto F4: ${slid.join(' ')}`);
    await shot(page, '5-keys', keys);
    await touch('touchEnd', []);
    await page.waitForTimeout(100);
    expect((await pressed()).length === 0, 'every key let go');
    // coloured by the hub's pitch-colour v2 (yggi/music-commons contracts/pitch-colour @ 413271b): in OKLCH, the hue the
    // pitch class (30° a semitone, C at 0), the lightness the octave (0.72 at C4, 0.075 an octave); read back from each
    // swatch's hex, so within 1° and 0.005 for its rounding to 8 bits
    const swatch = (name) => keys.getByRole('button', { name, exact: true }).evaluate((b) => getComputedStyle(b).getPropertyValue('--swatch').trim());
    const [sc4, se4] = [await swatch('C4'), await swatch('E4')];
    await page.locator('#side-pane').getByRole('button', { name: 'Octave up' }).click();
    expect(await keys.getByRole('button', { name: 'C5', exact: true }).count(), 'an octave up reaches C5');
    const sc5 = await swatch('C5');
    const oklch = (hex) => {
      const lin = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      const toLms = [
        [0.4122214708, 0.5363325363, 0.0514459929],
        [0.2119034982, 0.6806995451, 0.1073969566],
        [0.0883024619, 0.2817188376, 0.6299787005],
      ];
      const toLab = [
        [0.2104542553, 0.793617785, -0.0040720468],
        [1.9779984951, -2.428592205, 0.4505937099],
        [0.0259040371, 0.7827717662, -0.808675766],
      ];
      const lms = toLms.map((r) => Math.cbrt(r[0] * lin[0] + r[1] * lin[1] + r[2] * lin[2]));
      const [L, a, b] = toLab.map((r) => r[0] * lms[0] + r[1] * lms[1] + r[2] * lms[2]);
      return { L, hue: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
    };
    const near = (hex, hue, L) => {
      const c = oklch(hex);
      return Math.abs(((c.hue - hue + 540) % 360) - 180) <= 1 && Math.abs(c.L - L) <= 0.005;
    };
    expect(
      near(sc4, 0, 0.72) && near(sc5, 0, 0.795) && near(se4, 120, 0.72),
      `C4, C5 and E4 in pitch-colour v2: hue 0, 0 and 120, lightness 0.72, 0.795 and 0.72 (${sc4}, ${sc5}, ${se4}: ${[sc4, sc5, se4].map((h) => `${Math.round(oklch(h).hue)}° L ${oklch(h).L.toFixed(3)}`).join(', ')})`,
    );
  }

  step('its Play page (decision 214): its voices played there, not over its own page, the played part’s face open: a synth’s patch and eight macros sent as turned');
  {
    expect((await page.locator('main').getByRole('region', { name: 'Play it' }).count()) === 0, 'its own page doesn’t play it');
    await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks/~control`);
    const play = page.getByRole('region', { name: 'Play it' });
    await play.waitFor({ timeout: 10000 });
    const voices = (await play.getByRole('group', { name: 'Voice' }).getByRole('button').allTextContents()).map((v) => v.trim());
    expect(
      ['Synth 1', 'Synth 2', 'Drums', 'MIDI 1', 'MIDI 2'].every((v) => voices.includes(v)),
      `a tab a voice: ${voices.join(', ')}`,
    );
    await play.getByRole('group', { name: 'Voice' }).getByRole('button', { name: 'Synth 2', exact: true }).click();
    const knobs = page.locator('[data-node-face="synths/synth2"]');
    await knobs.waitFor({ timeout: 5000 });
    const sliders = knobs.getByRole('slider');
    const said = (await knobs.innerText()).replace(/\s+/g, ' ');
    expect((await sliders.count()) === 8 && /plays/.test(said) && /Macro 1 .*Macro 8/.test(said), `Synth 2 played by its patch and its eight macros alone: ${said}`);
    expect(/Macro 1 –/.test(said), 'a macro not heard yet not guessed');
    await page.locator('[data-node="synths"] [data-row="synth1"] button').click();
    await page.locator('[data-node-face="synths/synth1"]').waitFor({ timeout: 5000 });
    expect(
      (await play.getByRole('group', { name: 'Voice' }).getByRole('button', { name: 'Synth 1', exact: true }).getAttribute('aria-pressed')) === 'true',
      'a part pressed in its graph is the one the keys play',
    );
    await play.getByRole('group', { name: 'Voice' }).getByRole('button', { name: 'Synth 2', exact: true }).click();
    await knobs.waitFor({ timeout: 5000 });
    const before = await page.evaluate(() => window.__sent.length);
    await sliders.first().focus();
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(300);
    const turned = await page.evaluate((n) => window.__sent.slice(n), before);
    expect(
      turned.some((b) => b[0] === 0xb1),
      `a knob turned sends on Synth 2's channel 2: ${JSON.stringify(turned.slice(0, 4))}`,
    );
    await shot(page, '6-play');
    await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks/~control/remote/voices`);
    await page.waitForURL(/~control$/, { timeout: 5000 });
    await play.waitFor({ timeout: 10000 });
    expect(true, 'the old address of its voices leads to its Play page');
    // a feature's place in the table opens it on Play; its cables' old address is its own page (decision 215)
    await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks/~edit/midi`);
    await page.waitForURL(/circuit-tracks$/, { timeout: 5000 });
    await row('Mixer').locator('td').first().getByRole('link').first().click();
    await page.waitForURL(/~control\/play\/mixer$/, { timeout: 5000 });
    await page.getByRole('region', { name: 'Mixer’s face' }).waitFor({ timeout: 5000 });
    expect(true, 'the table opens the Mixer on Play, its face under its inside');
    await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks/~control`);
    await play.waitFor({ timeout: 10000 });
  }

  step("its drums' pads (decision 179): two struck at once, one slid onto the next, all let go");
  {
    const play = page.getByRole('region', { name: 'Play it' });
    await play
      .getByRole('radio', { name: 'Drums' })
      .or(play.getByRole('button', { name: 'Drums', exact: true }))
      .first()
      .click();
    const pads = play.locator('.cell-ui-pads');
    await pads.waitFor({ timeout: 5000 });
    const all = pads.locator('button.pad');
    expect((await all.count()) === 4, `its 4 drums a pad each: ${await all.count()}`);
    const mid = async (i) => {
      const b = await all.nth(i).boundingBox();
      return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height - 6) };
    };
    const [p0, p1, p2] = [await mid(0), await mid(1), await mid(2)];
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    const lit = () => all.evaluateAll((bs) => bs.map((b, i) => (b.getAttribute('aria-pressed') === 'true' ? i : -1)).filter((i) => i >= 0));
    await touch('touchStart', [{ ...p0, id: 1 }]);
    await touch('touchStart', [
      { ...p0, id: 1 },
      { ...p1, id: 2 },
    ]);
    await page.waitForTimeout(100);
    expect((await lit()).join() === '0,1', `two pads struck at once: ${(await lit()).join()}`);
    await touch('touchMove', [
      { ...p0, id: 1 },
      { ...p2, id: 2 },
    ]);
    await page.waitForTimeout(100);
    expect((await lit()).join() === '0,2', `a finger slid onto the third pad: ${(await lit()).join()}`);
    await shot(page, '6-pads', pads);
    await touch('touchEnd', []);
    await page.waitForTimeout(100);
    expect((await lit()).length === 0, 'every pad let go');
  }

  step("the home's diagram large by the same badge");
  await page.goto(`http://localhost:${port}/#/overview`);
  const diagram = page.getByRole('region', { name: 'Setup', exact: true });
  await diagram.getByRole('button', { name: /^Open .* large$/ }).click();
  const homeSheet = page.getByRole('dialog', { name: /its diagram$/ });
  await homeSheet.waitFor({ timeout: 5000 });
  expect((await homeSheet.locator('.plate').count()) >= 1, 'its plates in the sheet');
  await page.keyboard.press('Escape');
  await homeSheet.waitFor({ state: 'hidden', timeout: 5000 });
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.log(`\n${fail.length} failed:\n${fail.join('\n')}`);
  process.exit(1);
}
console.log('\nall passed');
