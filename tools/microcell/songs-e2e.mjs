// A play sent to fifth as a song end to end (decision 222), run by hand and nightly, not by verify: it needs Chromium and
// takes about 30 s. The seed's band as a play on two instruments of cells, one with its cutoff set, a synth of the Circuit
// Tracks the setup cables to fifth's Bus C, and this browser; a fake fifth whose firmware plays songs (its model, losing
// every ninth part as a wire might): sent from the play's page, asked with what plays on its own sounds instead and what
// isn't in it; its folder on the card read back; sent again unchanged; changed and sent over itself, what it held kept
// first; undone; taken back; put on a fake protocell. SHOTS=<dir> keeps pictures; SONG=<dir> the song's files.
//   node tools/microcell/songs-e2e.mjs      (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { CIRCUIT_TRACKS, fakeDevices } from '../fakes/devices.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (s) => console.log(`· ${s}`);
const port = 5200 + Math.floor(Math.random() * 700);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) =>
  vite.stdout.on('data', (d) => {
    if (process.env.V) console.log(String(d));
    String(d).includes('Local') && resolve();
  }),
);
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));

const panelOf = (page) => page.getByRole('region', { name: 'Card' });

const PLAY = (cutoff) => `---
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
          cutoff: ${cutoff}
  - part: "0:0"
    chain:
      instrument:
        to: "[[devices/circuit-tracks]]"
        voice: synth2
  - part: "0:2"
    chain:
      instrument:
        to: computer
  - part: "0:9"
    chain:
      instrument:
        to: "[[instruments/seed/drum-kit]]"
mix:
  strips:
    - part: "0:1"
      level: 0.5
---
`;
const SETUP = `---
kind: setup
title: Desk
devices:
  - '[[devices/fifth]]'
  - '[[devices/circuit-tracks]]'
cables:
  - from: '[[devices/fifth#bus-c]]'
    to: '[[devices/circuit-tracks#midi-in]]'
    signal: midi
---
`;

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  /** The app in a page of its own, a fifth plugged in with these files on its card (a fake's card lasts as long as its page). */
  const tab = async (card, also = []) => {
    const p = await context.newPage();
    p.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && fail.push(`console: ${m.text()}`));
    p.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
    await p.addInitScript(fakeDevices, [{ driver: 'microcell-fifth', options: { card, dropPiece: 9 } }, ...CIRCUIT_TRACKS, ...also]);
    await p.addInitScript(() => localStorage.setItem('cell-universe.setup-loaded', 'setups/desk'));
    return p;
  };
  let page = await tab({});
  const write = (files) =>
    page.evaluate(async (all) => {
      const library = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      for (const [path, text] of Object.entries(all)) {
        const [folder, name] = path.split('/');
        const w = await (await (await library.getDirectoryHandle(folder, { create: true })).getFileHandle(name, { create: true })).createWritable();
        await w.write(text);
        await w.close();
      }
    }, files);
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.getByText(/fifth/).first().waitFor({ timeout: 30000 });
  for (let left = 2; left; left--) {
    await page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click();
    await page.waitForTimeout(2000);
  }
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.keyboard.press('Enter');
  await page
    .getByText(/seed.* added|Added/i)
    .first()
    .waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  await write({ 'plays/night-band.md': PLAY(0.4), 'setups/desk.md': SETUP });
  const open = async () => {
    await page.goto(`http://localhost:${port}/#/processors/plays/night-band`);
    await page.reload();
    await page.getByText('Night band').first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(1500);
  };
  await open();
  const sent = (cmd) => page.evaluate((c) => window.__sent.filter((m) => m[0] === 0xf0 && m[1] === 0x7d && m[4] === c).length, cmd);
  const send = () =>
    page
      .getByRole('button', { name: /Send to a device/ })
      .first()
      .click();
  let dialog = page.getByRole('dialog');
  /** The files sent whole to its card, by path, as its messages carried them. */
  const written = () =>
    page.evaluate(() => {
      const unpack = (b) => {
        const out = [];
        for (let i = 0; i < b.length; i += 8) for (let k = 1; k < 8 && i + k < b.length; k++) out.push(b[i + k] | (((b[i] >> (k - 1)) & 1) << 7));
        return out;
      };
      const files = {};
      let at;
      for (const m of window.__sent.filter((x) => x[0] === 0xf0 && x[1] === 0x7d)) {
        if (m[4] === 0x5a) files[(at = String.fromCharCode(...m.slice(13, -2)))] = {};
        if (m[4] === 0x5b && at) files[at][m[5] | (m[6] << 7) | (m[7] << 14)] = unpack(m.slice(8, -1));
      }
      return Object.fromEntries(Object.entries(files).map(([p, parts]) => [p, Object.values(parts).flat()]));
    });
  const text = (bytes) => JSON.parse(String.fromCharCode(...bytes));

  step('sent from its page: asked, what plays on its own sounds instead said');
  await send();
  await dialog.getByText(/kept on its card as the song “Night band”: \d+ scenes? on 4 tracks/).waitFor({ timeout: 20000 });
  const asked = await dialog.innerText();
  console.log(`  ${asked.replace(/\s+/g, ' ')}`);
  expect(/On its own General MIDI sounds instead: [^.]*is played by this browser\)/.test(asked), 'the browser’s part said to play on its own sounds');
  await shot(page, '1-asked');
  expect((await sent(0x5a)) === 0, 'nothing written before it is allowed');
  await dialog.getByRole('button', { name: 'Send' }).click();
  await page
    .getByText(/Night band is on fifth: choose “Night band” on its Songs screen/)
    .first()
    .waitFor({ timeout: 30000 });
  await shot(page, '2-sent');

  step('its folder: a song by the contract, its instruments and its clips');
  const files = await written();
  if (process.env.SONG)
    for (const [path, bytes] of Object.entries(files)) {
      mkdirSync(dirname(process.env.SONG + path), { recursive: true });
      writeFileSync(process.env.SONG + path, Uint8Array.from(bytes));
    }
  const song = text(files['/songs/Night band/song.json']);
  console.log(`  ${JSON.stringify(song).slice(0, 600)}`);
  expect(Object.keys(files).at(-1) === '/songs/Night band/song.json', `song.json last: ${Object.keys(files)}`);
  expect(
    Object.keys(song.clips).every((c) => files[`/songs/Night band/clips/${c}.json`]),
    'every clip sent',
  );
  expect(
    Object.values(song.instruments).every((i) => files[`/songs/Night band/instruments/${i}.celb`]?.length > 40),
    `every instrument sent: ${JSON.stringify(song.instruments)}`,
  );
  const routes = [1, 2, 3, 4].map((t) => [song.controls[`t${t}.route`], song.controls[`t${t}.channel`]]);
  expect(JSON.stringify(routes) === '[[5,1],[2,2],[0,3],[5,10]]', `cells, Bus C to Synth 2, its SAM2695, cells’ kit: ${JSON.stringify(routes)}`);
  expect(song.controls['t1.volume'] < song.controls['t4.volume'], 'the bass at half its level');

  step('sent again: nothing to change; its bass changed: replaced, what it held kept');
  const before = await sent(0x5d);
  await send();
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await page
    .getByText(/fifth already has Night band as it is/)
    .first()
    .waitFor({ timeout: 20000 });
  expect((await sent(0x5d)) === before, 'nothing written');
  await write({ 'plays/night-band.md': PLAY(0.9) });
  await page.close();
  // (and a scene kept on fifth itself, its drums on an instrument it has built in, turned down)
  const drums = song.scenes[Object.keys(song.scenes)[0]].play.t4;
  const verse = {
    format: 'microcell-song',
    version: 1,
    name: 'Verse',
    controls: { 'clock.bpm': 90, 'clock.swing': 58, 't4.route': 5, 't4.channel': 10, 't4.volume': 60, 't4.k3': 99, 't4.p2': 70, 'sam.reverb_time': 30 },
    instruments: { t4: 'kit_808' },
    processors: { t4: [null, 'Echo'] },
    clips: { 'steps-1': song.clips[drums] },
    scenes: { verse: { bars: 4, play: { t4: 'steps-1' } } },
    order: ['verse'],
  };
  const SCENE = {
    '/scenes/Verse/processors/Echo.celb': 'CELB echo',
    '/scenes/Verse/song.json': JSON.stringify(verse),
    '/scenes/Verse/clips/steps-1.json': String.fromCharCode(...files[`/songs/Night band/clips/${drums}.json`]),
  };
  page = await tab({ ...files, ...SCENE });
  dialog = page.getByRole('dialog');
  await open();
  await send();
  await dialog.getByText(/read back and kept in the library before it is replaced/).waitFor({ timeout: 20000 });
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await page
    .getByText(/Night band is on fifth/)
    .first()
    .waitFor({ timeout: 30000 });
  const again = await written();
  expect(Object.keys(again).length === 1 && /instruments/.test(Object.keys(again)[0]), `the bass alone written: ${Object.keys(again)}`);
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await page.waitForTimeout(3000);
  const undone = Object.entries(await written()).at(-1);
  expect(JSON.stringify(undone[1]) === JSON.stringify(files[undone[0]]), `undone, the bass as it was: ${undone[0]}`);

  step('on its Card page, whole');
  await page.goto(`http://localhost:${port}/#/devices/devices/fifth/~manage/microcell-card`);
  const panel = panelOf(page);
  await panel.locator('li').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  expect((await panel.locator('li').count()) === Object.keys(files).length + 3, `its files listed: ${await panel.locator('li').allInnerTexts()}`);
  await shot(page, '3-card');

  step('taken back from there: a score and a play, its tracks the parts, what stands in said');
  await panel.getByRole('button', { name: 'Take Night band' }).click();
  await page
    .getByText(/Night band is in the library as a score and a play\. Here .* for SAM2695 on T3/)
    .first()
    .waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  await shot(page, '4-taken');
  const kept = await page.evaluate(async () => {
    let at = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const read = async (path) => {
      let d = at;
      const parts = path.split('/');
      for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p);
      return (await (await d.getFileHandle(parts.at(-1))).getFile()).text();
    };
    return [await read('processors/performances/night-band.md'), await read('scores/fifth/night-band.md')];
  });
  if (process.env.SONG) writeFileSync(`${process.env.SONG}/taken.md`, kept.join('\n=====\n'));
  expect(/to: "?\[\[instruments\/seed\/saw-bass\]\]/.test(kept[0]), 'the bass on the library’s Saw bass');
  expect(/voice: synth2/.test(kept[0]), 'the cabled synth its own');
  expect(/&sections step=4n /.test(kept[1]) && /^&song over=&sections /m.test(kept[1]), 'the score’s sections and their order');

  step('and sent again: each track as it was');
  await send();
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await page
    .getByText(/Night band is on fifth|fifth already has Night band as it is/)
    .first()
    .waitFor({ timeout: 30000 });
  await page.waitForTimeout(500);
  const last = { ...files, ...(await written()) };
  const back = text(last['/songs/Night band/song.json']);
  expect(
    JSON.stringify(Object.entries(back.controls).sort()) === JSON.stringify(Object.entries(song.controls).sort()),
    `its controls as they were:\n${JSON.stringify(back.controls)}\n${JSON.stringify(song.controls)}`,
  );
  expect(JSON.stringify(back.instruments) === JSON.stringify(song.instruments), `its instruments: ${JSON.stringify(back.instruments)}`);
  // (a gate as the ticks it sounds for: 99 % and 92 % of an eighth's 12 are both 11)
  const clip = (c) => ({ ...c, name: '', steps: c.steps?.map((x) => ({ ...x, gate: Math.floor(([24, 12, 6, 3, 8, 4][c.rate] * x.gate) / 100) })) });
  const bare = (from, all) => {
    const scene = from.scenes[from.order[0]];
    return JSON.stringify([from.order.length, scene.bars, Object.entries(scene.play).map(([t, c]) => [t, clip(text(all[`/songs/Night band/clips/${c}.json`]))])]);
  };
  expect(bare(back, last) === bare(song, files), `its scene, note for note: ${bare(back, last).slice(0, 400)}\n${bare(song, files).slice(0, 400)}`);
  await shot(page, '5-back');

  step('a scene made on fifth taken: its built-in kit stood in for here, and itself again there');
  await page.goto(`http://localhost:${port}/#/devices/devices/fifth/~manage/microcell-card`);
  await panel.getByRole('button', { name: 'Take Verse' }).click();
  await page
    .getByText(/Verse is in the library as a score and a play\. Here .* for kit_808 on T4\. Not in it: the processors on T4, how the knobs of T4’s instrument are turned/)
    .first()
    .waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  await shot(page, '6-verse');
  await send();
  await dialog.getByText(/as the song “Verse”: 1 scene on 1 track/).waitFor({ timeout: 20000 });
  expect(!/instead/.test(await dialog.innerText()), `nothing said to play on another sound: ${await dialog.innerText()}`);
  await dialog.getByRole('button', { name: 'Send' }).click();
  await page
    .getByText(/Verse is on fifth/)
    .first()
    .waitFor({ timeout: 30000 });
  const all = await written();
  const there = text(all['/songs/Verse/song.json']);
  expect(there.instruments.t1 === 'kit_808' && !Object.keys(all).some((p) => /Verse\/instruments/.test(p)), `its own kit, by name: ${JSON.stringify(there.instruments)}`);
  expect(JSON.stringify(there.processors) === '{"t1":[null,"Echo"]}' && there.controls['t1.p2'] === 70, `its processor, by name on its link: ${JSON.stringify(there.processors)}`);
  expect(String.fromCharCode(...(all['/songs/Verse/processors/Echo.celb'] ?? [])) === 'CELB echo', 'and its file with it');
  expect(
    [there.controls['t1.volume'], there.controls['t1.channel'], there.controls['t1.k3'], there.controls['sam.reverb_time'], there.controls['clock.bpm']].join() ===
      '60,10,99,30,90',
    `set as it was: ${JSON.stringify(there.controls)}`,
  );

  step('put on a protocell from there: what it won’t play said, its folder whole, chosen by number');
  await page.close();
  const bundled = JSON.parse(JSON.parse(readFileSync(new URL('../../src/core/devices/microcell/manifests.json', import.meta.url), 'utf8')).manifests.protocell.text);
  const whole = bundled.controls.find((c) => c.id === 'play.whole');
  const manifest = JSON.stringify({
    ...bundled,
    controls: [...bundled.controls.filter((c) => c.id !== 'play.song'), { ...whole, id: 'play.song', label: 'Song (0: none)', nrpn: 0xe1 }],
    files: { folders: ['/songs'], largest: 16384 },
  });
  page = await tab({ ...files, ...SCENE }, [
    { driver: 'microcell-protocell', options: { manifest, card: { '/songs/Aria/song.json': SCENE['/scenes/Verse/song.json'] }, dropPiece: 7 } },
  ]);
  dialog = page.getByRole('dialog');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click({ timeout: 30000 });
  await page.waitForTimeout(2500);
  await page.goto(`http://localhost:${port}/#/devices/devices/fifth/~manage/microcell-card`);
  await panelOf(page).getByRole('button', { name: 'Put Night band on protocell' }).click({ timeout: 15000 });
  await dialog.getByText(/kept on its card as the song “Night band”/).waitFor({ timeout: 20000 });
  const told = await dialog.innerText();
  console.log(`  ${told.replace(/\s+/g, ' ')}`);
  expect(/Not in it: T2 \(Bus C\), T3 \(SAM2695\)\./.test(told), 'the tracks it can’t play said');
  await shot(page, '7-to-protocell');
  await dialog.getByRole('button', { name: 'Send' }).click();
  await page
    .getByText(/Night band is on protocell: choose song 2 to play it/)
    .first()
    .waitFor({ timeout: 30000 });
  const put = await written();
  expect(Object.keys(put).sort().join() === Object.keys(files).sort().join() && Object.keys(put).at(-1).endsWith('/song.json'), `its folder whole: ${Object.keys(put)}`);
  expect(
    Object.entries(files).every(([p, b]) => JSON.stringify(put[p]) === JSON.stringify(b)),
    'each file as it was',
  );
  await panelOf(page).getByRole('button', { name: 'Put Verse on protocell' }).click();
  await dialog.getByText(/Not in it: the processors on T4, what kit_808 plays \(neither protocell nor the library has it\)\./).waitFor({ timeout: 20000 });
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
console.log(
  '✓ a play sent to fifth as a song: asked, written whole, sent over itself, undone, on its Card page, taken back and sent again; a scene made there taken; put on a protocell',
);
