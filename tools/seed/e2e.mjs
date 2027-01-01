// The seed and its tools end to end (decision 049), run by hand, not by verify: it needs Chromium and takes about 30 s.
// The seed is added from the palette and this computer's Manage opened; a recording and a score of it open; the arpeggiator's page
// runs it over the chords, and its result is saved as a score; the arpeggio written in cells runs over them in cells' worker (decision 059); then a fake Circuit Tracks (its model on
// tools/fakes/devices.mjs) is added, and its Synth 2 auditioned over the bassline and the arpeggio: notes on Synth 2's channel.
// Before that, the bassline's page heard through cells' bass with no synth offered, and cells' bass and kit (decision 052): the bassline and a drum score rendered through each in cells' worker,
// and a buffer of sound started.
// SHOTS=<dir> keeps pictures.
//   node tools/seed/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { CIRCUIT_TRACKS, fakeDevices } from '../fakes/devices.mjs';
import { offeredBy, pickIn, pickKey, pickStarting, pickWindow, rowsOf } from '../pick.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
// (a performance's parts fold to a line each: opened, so their voices and knobs are there to use; for a second and a half,
// since a page gone to may still show the last one's performer for a moment)
const unfold = async (perform) => {
  // (no part folds since decision 154: the part chosen is open; kept for the pages that still fold)
  for (let i = 0; i < 10; i++) {
    await perform
      .locator('details')
      .evaluateAll((ds) => ds.forEach((d) => (d.open = true)))
      .catch(() => {});
    await new Promise((r) => setTimeout(r, 150));
  }
};
// a voice chosen in the pick window (decision 191, once decision 154's chooser): its button opened, the row taken by its name
const chooseIn = async (_scope, trigger, name) => pickStarting(trigger, name);
// what each part's voices are on: its pickers' names, in order
const chosenOn = async (perform) => (await perform.locator('.ons .voice-pick').allTextContents()).map((t) => t.trim());
const voiceOf = (perform, n) => perform.locator('.ons .voice-pick').nth(n);
// a stage's knob (a cell-ui knob, role slider) turned by its keys to a share, a hundredth a press: 0 to 1 as 0 to 100
/** The transport's Loop set on or off, whatever it was: a score loops by default, as cells loops a piece (decision 190). */
async function loopSet(scope, on) {
  const loop = scope.getByRole('button', { name: 'Loop', exact: true });
  if (((await loop.getAttribute('aria-pressed')) === 'true') !== on) await loop.click();
}
const turnTo = async (knob, x) => {
  await knob.focus();
  for (let i = 0; i < 120; i++) {
    const now = Number(await knob.getAttribute('aria-valuenow'));
    const want = Math.round(x * 100);
    if (now === want) return;
    await knob.press(now < want ? 'ArrowUp' : 'ArrowDown');
  }
  throw new Error(`the knob did not reach ${x}`);
};
// (a few ways side by side as buttons, more as a list)
const keysPlay = async (panel, label) => {
  const choice = panel.getByLabel('Its keys play');
  if ((await choice.evaluate((e) => e.tagName)) === 'SELECT') await choice.selectOption({ label });
  else await choice.getByRole('button', { name: label, exact: true }).click();
};
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, CIRCUIT_TRACKS);
  await page.addInitScript(() => {
    // a desktop's outputs, named, so the app chooses among them (decision 046): headless Chromium lists none, and where
    // none is listed the system chooses and the audio tab offers no choice (cell-universe#182)
    const outputs = [
      { deviceId: 'default', kind: 'audiooutput', label: 'Default - Speakers', groupId: 's' },
      { deviceId: 'speakers', kind: 'audiooutput', label: 'Speakers', groupId: 's' },
    ];
    navigator.mediaDevices.enumerateDevices = async () => outputs;
    window.__buffers = 0;
    // cells' live shell started (#156): its worklet, or the fallback's processor on the page's thread
    window.__live = 0;
    const Worklet = window.AudioWorkletNode;
    if (Worklet)
      window.AudioWorkletNode = class extends Worklet {
        constructor(...a) {
          super(...a);
          window.__live++;
        }
      };
    const script = BaseAudioContext.prototype.createScriptProcessor;
    BaseAudioContext.prototype.createScriptProcessor = function (...a) {
      window.__live++;
      return script.apply(this, a);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      if (this.buffer && this.buffer.duration > 1) window.__buffers++;
      return start.apply(this, a);
    };
  });

  step('what this computer brings, on its Manage › Engines: each engine a line, the samples’ recordings added at once with an Undo (#272)');
  {
    await page.goto(`http://localhost:${port}/#/devices/computer/~manage/engines`);
    const samples = page.locator('article[aria-label="What Samples brings"]');
    await samples.waitFor({ timeout: 15000 }).catch(() => fail.push('this computer’s page says nothing of what its samples bring'));
    for (const engine of ['Cells', 'Samples']) if (!(await page.locator(`article[aria-label="What ${engine} brings"]`).count())) fail.push(`no line for what ${engine} brings`);
    await samples.getByRole('button', { name: /^Add \d+$/ }).click();
    await samples
      .getByRole('button', { name: 'All here' })
      .waitFor({ timeout: 20000 })
      .catch(() => fail.push('the samples’ recordings not all added'));
    await shot(page, '0-brings');
  }

  step('the seed added from the palette');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  // (no crate gathers it, #272: it lands on this computer's Manage › Engines, which brings it)
  await page.waitForURL(/#\/devices\/computer\/~manage\/engines/, { timeout: 30000 }).catch(() => fail.push('the seed does not land on this computer’s Manage › Engines'));
  await shot(page, '1-brought');

  step('a recording of it, and a score');
  await page.goto(`http://localhost:${port}/#/recordings/recordings/seed/drums/kick`);
  await page.locator('canvas, svg').first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(800);
  await shot(page, '2-kick');
  await page.goto(`http://localhost:${port}/#/scores/scores/seed/bassline-root-fifth`);
  await page
    .locator('.roll')
    .first()
    .waitFor({ timeout: 10000 })
    .catch(() => fail.push('the bassline draws no roll'));
  await shot(page, '3-bassline');
  {
    // a score's page performs it, its one part on the voice named for its range, no synth offered with no Circuit Tracks (decisions 052 and 069)
    const perform = page.locator('section[aria-label="Perform"]');
    await perform.waitFor({ timeout: 10000 }).catch(() => fail.push('the bassline’s page has no Perform'));
    await unfold(perform);
    if (await page.locator('section.audition').count()) fail.push('the bassline’s page still has an Audition beside Perform');
    const through = await offeredBy(voiceOf(perform, 0));
    if (!through.includes('Saw bass') || through.some((t) => /Synth \d/.test(t))) fail.push(`the bassline is offered through ${JSON.stringify(through)}`);
    const first = (await chosenOn(perform))[0];
    if (first !== 'Saw bass') fail.push(`the bassline is first on ${first}, not the seed’s saw bass`);
    const before = await page.evaluate(() => window.__buffers + window.__live);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page
      .waitForFunction((n) => window.__buffers + window.__live > n, before, { timeout: 30000 })
      .catch(async () => fail.push(`the bassline’s page: not heard through the saw bass ${await perform.locator('.warn').allTextContents()}`));
    await perform
      .getByRole('button', { name: 'Stop', exact: true })
      .click({ timeout: 10000 })
      .catch(() => {});
  }

  step('cells’ arpeggiator over the chords, saved as a score');
  await page.goto(`http://localhost:${port}/#/processors/processors/seed/arpeggiator`);
  await page
    .locator('.roll')
    .first()
    .waitFor({ timeout: 10000 })
    .catch(() => fail.push('the arpeggiator’s result draws no roll'));
  const notes = await page
    .getByText(/\d+ notes/)
    .first()
    .textContent()
    .catch(() => '');
  if (!/\b(1[0-9]{2}|[4-9][0-9]) notes/.test(notes ?? '')) fail.push(`the arpeggiator gave few notes: ${notes}`);
  await shot(page, '4-arpeggiator');
  // (every control of cells' a knob or a choice on its face: its latch, rate, gate, order and octaves; on its ministage's
  // front panel, opened as the page opens, decision 190)
  {
    const face = page.locator('section[aria-label="Front panel"] [data-feature-face]').first();
    await face
      .getByRole('slider')
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => {});
    const controls =
      (await face.getByRole('slider').count()) + (await face.getByRole('group').count()) + (await face.locator('select').count()) + (await face.getByRole('switch').count());
    if (controls !== 5) fail.push(`cells’ arpeggiator shows ${controls} controls on its face, not its five`);
    // (each named as a performer calls it, not by cells' words: choice, by, laps, cells#1282)
    const words = (await face.textContent()) ?? '';
    for (const word of ['latch', 'rate', 'gate', 'order', 'octaves'])
      if (!words.includes(word)) fail.push(`cells’ arpeggiator’s face names no control ${word}: ${words.slice(0, 200)}`);
    await shot(page, '4b-arpeggiator-face');
    // (latched on its card, decision 186's values: the keys of its lane through it, the chord held playing on once let go)
    const perform = page.locator('section[aria-label="Perform"]');
    await face.getByRole('button', { name: 'latch', exact: true }).click();
    await page.waitForTimeout(800);
    const keys = perform.getByRole('group', { name: /keys$/ });
    for (const note of ['C4', 'E4']) {
      await keys.getByRole('button', { name: note, exact: true }).focus();
      await page.keyboard.down(' ');
      await page.waitForTimeout(400);
    }
    await page.keyboard.up(' ');
    await page.waitForTimeout(300);
    const latched = await perform
      .locator('[data-latched]')
      .getAttribute('data-latched', { timeout: 15000 })
      .catch(() => null);
    if (latched === null) fail.push(`cells’ arpeggiator latched on its card held no chord once the keys were let go: ${await perform.locator('.warn').allTextContents()}`);
    else console.log(`  (cells’ arpeggiator latched on its card: ${latched} held on)`);
    await shot(page, '4c-arpeggiator-latched');
    await face.getByRole('button', { name: 'gaps', exact: true }).click();
    await page.waitForTimeout(800);
  }
  await page.getByRole('button', { name: 'Save as a score' }).click();
  await page.waitForURL(/#\/scores\/scores\/arpeggiator-over-chords/, { timeout: 10000 }).catch(() => fail.push(`the result not opened as a score: ${page.url()}`));
  await shot(page, '5-saved');

  step('cells’ sequencer over the chords, its steps from the bassline, played on the FM piano');
  await page.goto(`http://localhost:${port}/#/processors/processors/seed/sequencer`);
  // (it brings no pattern of its own, decision 203: its steps from the seed's bassline)
  await unfold(page.locator('section[aria-label="Perform"]'));
  const steps = page.locator('.sequence').filter({ visible: true }).first();
  await steps.waitFor({ timeout: 15000 }).catch(() => fail.push('the sequencer’s page draws no steps'));
  await pickIn(steps.getByLabel(/steps from a score$/), 'Bassline');
  await page
    .locator('section.processor .roll')
    .first()
    .waitFor({ timeout: 15000 })
    .catch(() => fail.push('the sequencer’s result draws no roll'));
  const warned = await page
    .locator('section.processor .warn')
    .textContent({ timeout: 500 })
    .catch(() => '');
  if (warned) fail.push(`the sequencer said: ${warned}`);
  const count = page
    .locator('section.processor')
    .getByText(/\d+ notes/)
    .first();
  await count
    .filter({ hasText: /\b(1[0-9]{2}|[2-9][0-9]) notes/ })
    .waitFor({ timeout: 10000 })
    .catch(() => {});
  const inCells = await count.textContent().catch(() => '');
  if (!/\b(1[0-9]{2}|[2-9][0-9]) notes/.test(inCells ?? '')) fail.push(`the sequencer gave few notes: ${inCells}`);
  await shot(page, '5b-sequencer');
  // a sequencer on a piano (#158): cells' sequencer over the chords, played live on the seed's FM piano
  {
    const perform = page.locator('section[aria-label="Perform"]');
    await chooseIn(perform, voiceOf(perform, 0), 'FM piano');
    const before = await page.evaluate(() => window.__live);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction((n) => window.__live > n, before, { timeout: 30000 }).catch(() => fail.push('the sequencer not played on the FM piano'));
    await page.waitForTimeout(800);
    await page.locator('header.bar [aria-label="Playing"]').getByRole('button', { name: 'Stop' }).click();
  }

  step(
    'the seed’s saw bass and kit auto-played on their keys, over what suits each, the notes lit as they sound, a knob turned as it plays, then played by hand, the saw bass through the arpeggiator and through the sequence written over a score’s &in (decisions 122, 125 and 131, #272)',
  );
  for (const [name, over] of [
    ['saw-bass', 'Bassline'],
    ['seed-kit', 'Drums, a breakbeat'],
  ]) {
    await page.goto(`http://localhost:${port}/#/instruments/instruments/seed/${name}`);
    const panel = page.locator('section[aria-label="Play it"]');
    await panel.waitFor({ timeout: 10000 }).catch(() => fail.push(`${name}: no panel to play it`));
    if (await page.locator('section.audition').count()) fail.push(`${name}: still an Audition below its text`);
    const auto = panel.getByRole('group', { name: 'Auto-play' });
    const chosen = ((await auto.getByLabel('Auto-play over').textContent()) ?? '').trim();
    if (name === 'saw-bass' && chosen !== over) fail.push(`${name}: auto-plays over ${chosen} first, not ${over}`);
    await pickIn(auto.getByLabel('Auto-play over'), over);
    const knobs = page.locator('section[aria-label="Knobs"]');
    if (name === 'saw-bass') {
      const names = await knobs.getByRole('slider').evaluateAll((all) => all.map((k) => k.getAttribute('aria-label')));
      if (names.join() !== 'cutoff,res') fail.push(`${name}: its knobs are ${names.join(', ')}, not cutoff and res`);
    }
    const before = await page.evaluate(() => window.__buffers + window.__live);
    const actions = page.getByRole('toolbar', { name: 'Actions' });
    await actions.getByRole('button', { name: 'Hear', exact: true }).click();
    await page
      .waitForFunction((n) => window.__buffers + window.__live > n, before, { timeout: 30000 })
      .catch(async () =>
        fail.push(
          `${name}: ${over} not heard through cells ${await panel
            .locator('.warn')
            .textContent()
            .catch(() => '')}`,
        ),
      );
    // (its keys light what sounds, as the readhead passes it)
    await panel
      .getByRole('group', { name: /keys$/ })
      .locator('button[aria-pressed="true"]')
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push(`${name}: no key lit while ${over} plays on it`));
    if (name === 'saw-bass') {
      const lives = await page.evaluate(() => window.__live);
      await turnTo(knobs.getByRole('slider', { name: 'cutoff' }), 0.8);
      await page.waitForTimeout(600);
      if ((await page.evaluate(() => window.__live)) !== lives) fail.push(`${name}: the cutoff turned started it again`);
    }
    await shot(page, `6-cells-${name}`);
    await actions.getByRole('button', { name: 'Stop', exact: true }).click();
    // (played by hand: a key pressed into it on cells' shell at the ring for hands, heard a ring's depth later; #202 rung 3)
    const key = panel.getByRole('group', { name: /keys$/ }).locator('button[data-note]').first();
    await key.focus();
    await page.keyboard.down(' ');
    const waited = await panel
      .locator('[data-waited]')
      .getAttribute('data-waited', { timeout: 20000 })
      .catch(() => null);
    await page.waitForTimeout(300);
    await page.keyboard.up(' ');
    if (waited === null) fail.push(`${name}: a key struck by hand was not pressed into it: ${await panel.locator('.warn').allTextContents()}`);
    else {
      console.log(`  (${name} by hand: a key heard ${Math.round(Number(waited) * 1000)} ms after it is struck)`);
      if (!(Number(waited) <= 0.1)) fail.push(`${name}: a key struck by hand waited ${Math.round(Number(waited) * 1000)} ms, over 100`);
    }
    if (name === 'saw-bass') {
      // (through cells' arpeggiator over the keys held, its &held loaded at each key struck: #158; among the processors, a list)
      await keysPlay(panel, 'through the arpeggiator');
      await key.focus();
      await page.keyboard.down(' ');
      const loaded = await panel
        .locator('[data-waited]')
        .getAttribute('data-waited', { timeout: 20000 })
        .catch(() => null);
      await page.waitForTimeout(600);
      await page.keyboard.up(' ');
      if (loaded === null) fail.push(`${name}: a key held was not taken by the arpeggiator: ${await panel.locator('.warn').allTextContents()}`);
      else console.log(`  (${name} through the arpeggiator: the keys held heard ${Math.round(Number(loaded) * 1000)} ms after a key is struck)`);
      await keysPlay(panel, 'note for note');
    }
  }

  step('the seed’s saw bass rendered into samples over a range asked for, each a recording with its note, gathered in a crate (decision 128)');
  {
    await page.goto(`http://localhost:${port}/#/instruments/instruments/seed/saw-bass`);
    await page.getByRole('toolbar', { name: 'Actions' }).getByRole('button', { name: 'Render samples', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor({ timeout: 10000 }).catch(() => fail.push('no dialog to render samples in'));
    for (const [label, value] of [
      ['Lowest note', '36'],
      ['Highest note', '42'],
      ['Held', '0.5'],
      ['Tail', '0.25'],
    ]) {
      await dialog.getByLabel(label, { exact: true }).fill(value);
      await dialog.getByLabel(label, { exact: true }).press('Tab');
    }
    const counted = await dialog.getByText(/notes, \d+ s$/).textContent();
    if (counted !== '3 notes, 2 s') fail.push(`the samples dialog counts ${counted}`);
    const keys = await dialog.getByLabel('Notes rendered').textContent();
    if (!keys?.includes('C2 D#2 F#2')) fail.push(`the samples dialog renders ${keys}`);
    await shot(page, '6a-saw-bass-samples');
    await dialog.getByRole('button', { name: 'Render', exact: true }).click();
    await page.waitForURL(/#\/crates\/crates\/saw-bass-samples/, { timeout: 60000 }).catch(() => fail.push('the samples not gathered in a crate'));
    for (const t of ['Saw bass C2', 'Saw bass D#2', 'Saw bass F#2'])
      await page
        .getByText(t, { exact: true })
        .first()
        .waitFor({ timeout: 10000 })
        .catch(() => fail.push(`the crate has no ${t}`));
    const md = await page
      .evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        const lib = await root.getDirectoryHandle('library');
        let dir = lib;
        for (const d of ['recordings', 'rendered', 'saw-bass']) dir = await dir.getDirectoryHandle(d);
        const texts = [];
        for await (const [n, h] of dir.entries()) if (n.endsWith('.md')) texts.push(await (await h.getFile()).text());
        return texts.find((t) => t.includes('title: Saw bass D#2')) ?? `none of ${texts.length} pages is D#2`;
      })
      .catch((e) => `unread: ${e}`);
    if (!/^note: 39$/m.test(md) || !md.includes('[[instruments/seed/saw-bass]]')) fail.push(`Saw bass D#2's page: ${md.slice(0, 400)}`);
    await shot(page, '6b-saw-bass-samples-crate');
  }

  step('an instrument’s audition kept on its page: what it is heard over, read back as it opens (decision 190 step 4)');
  {
    await page.goto(`http://localhost:${port}/#/instruments/instruments/seed/saw-bass`);
    const over = page.getByLabel('Auto-play over');
    await over.waitFor({ timeout: 20000 }).catch(() => fail.push('saw bass has no Auto-play over'));
    const was = ((await over.textContent()) ?? '').trim();
    const rows = await rowsOf(over);
    const row = rows.find((r) => r.title !== was);
    const other = row?.key.replace(/^score:/, '');
    if (!row || !other) fail.push(`saw bass has one score to play over: ${rows.map((r) => r.title).join(', ')}`);
    else {
      await pickKey(over, `score:${other}`);
      const changed = page.getByRole('group', { name: 'Changed here' });
      await changed.waitFor({ timeout: 10000 }).catch(() => fail.push('a score chosen to play over shows no change to keep'));
      // (its audition a draft like any page's, decision 201: in the open changes too)
      if (
        !(await page.evaluate(async () => (await import('/src/app/drafts.svelte.ts')).drafts.changesOf('instruments/seed/saw-bass#its audition').some((c) => c.path[0] === 'over')))
      )
        fail.push('the audition’s change is not among the open changes');
      await changed.getByRole('button', { name: 'Keep as its audition' }).click();
      await changed.waitFor({ state: 'detached', timeout: 10000 }).catch(() => fail.push('the audition kept still shows a change'));
      const md = await page.evaluate(async () => {
        let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
        for (const d of ['instruments', 'seed', 'saw-bass']) dir = await dir.getDirectoryHandle(d);
        return (await (await dir.getFileHandle('audition.md')).getFile()).text();
      });
      if (!md.includes(`over: "[[${other}]]"`)) fail.push(`saw bass has no audition's page over ${other}:\n${md}`);
      await page.reload();
      await over.waitFor({ timeout: 20000 }).catch(() => {});
      const now = ((await over.textContent().catch(() => '')) ?? '').trim();
      if (now !== row.title) fail.push(`saw bass opens over ${now || 'nothing'}, not ${row.title}`);
      if (await page.getByRole('group', { name: 'Changed here' }).count()) fail.push('saw bass opens changed from the audition it keeps');

      step('an audition as a page of its own (decision 210):read from the page below, kept there again, moved with its instrument, gone with it');
      const saw = 'instruments/seed/saw-bass';
      const fileAt = (path) =>
        page.evaluate(async (path) => {
          let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
          const parts = path.split('/');
          for (const d of parts.slice(0, -1)) if (!(dir = await dir.getDirectoryHandle(d).catch(() => null))) return null;
          const f = await dir.getFileHandle(parts.at(-1)).catch(() => null);
          return f && (await f.getFile()).text();
        }, path);
      const kept = (await fileAt(`${saw}/audition.md`)) ?? '';
      if (!kept.includes(`over: "[[${other}]]"`) || (await fileAt(`${saw}.md`)).includes('audition:')) fail.push(`the audition is not a page of its own:\n${kept}`);
      await page.reload();
      await over.waitFor({ timeout: 20000 }).catch(() => {});
      if (((await over.textContent().catch(() => '')) ?? '').trim() !== row.title) fail.push(`saw bass does not open over ${row.title} from the page below it`);
      const third = (await rowsOf(over)).find((r) => r.title !== row.title);
      await pickKey(over, third.key);
      await changed.getByRole('button', { name: 'Keep as its audition' }).click();
      await changed.waitFor({ state: 'detached', timeout: 10000 }).catch(() => fail.push('the audition kept on its page still shows a change'));
      const again = (await fileAt(`${saw}/audition.md`)) ?? '';
      if (!again.includes(`over: "[[${third.key.replace(/^score:/, '')}]]"`) || (await fileAt(`${saw}.md`)).includes('audition:'))
        fail.push(`the audition is not kept on its page again:\n${again}`);
      await page.goto(`http://localhost:${port}/#/processors/${saw}/audition`);
      await page
        .getByRole('heading', { name: 'Audition of', exact: false })
        .first()
        .waitFor({ timeout: 10000 })
        .catch(() => fail.push('the audition’s own page does not open'));
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/audition-page.png` });
      const open = await page.evaluate(async () => (await import('/src/app/drafts.svelte.ts')).drafts.changesOf('instruments/seed/saw-bass#its audition').length);
      if (open) fail.push(`the audition kept on its page leaves ${open} open changes`);
      const undo = () => page.evaluate(async () => void (await (await import('/src/app/changes.svelte.ts')).changes.undo(undefined, 'person')));
      const does = (what) =>
        page.evaluate(async (what) => {
          const { session } = await import('/src/app/session.svelte.ts');
          const p = session.library.pages.get('instruments/seed/saw-bass');
          if (what === 'move') await (await import('/src/app/organize.svelte.ts')).move(p, 'instruments/mine/saw');
          else if (what === 'copy') await (await import('/src/app/pages.svelte.ts')).duplicate(p);
          else await (await import('/src/app/pages.svelte.ts')).remove(p);
        }, what);
      await does('move');
      if (!(await fileAt('instruments/mine/saw/audition.md')) || (await fileAt(`${saw}/audition.md`))) fail.push('the audition did not move with its instrument');
      await undo();
      await does('copy');
      if (!(await fileAt(`${saw}-copy/audition.md`))) fail.push('a copy of the instrument has no audition');
      await undo();
      await does('remove');
      if (await fileAt(`${saw}/audition.md`)) fail.push('the audition stayed when its instrument was deleted');
      await undo();
      if ((await fileAt(`${saw}/audition.md`)) !== again) fail.push('undoing the delete did not bring the audition back');
    }
  }

  step('a drum score as steps on the seed kit:steps struck as it plays live, heard where struck with no new start, saved as a pattern of my own (decision 118)');
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/drums-breakbeat`);
    const steps = page.locator('section[aria-label="Steps"]');
    await steps.waitFor({ timeout: 10000 }).catch(() => fail.push('the breakbeat has no steps'));
    const rows = await steps.getByRole('group').evaluateAll((all) => all.map((g) => `${g.getAttribute('aria-label')} ${g.querySelectorAll('button').length}`));
    if (rows.length !== 9 || !rows.every((r) => r.endsWith(' 32'))) fail.push(`the breakbeat's steps: ${JSON.stringify(rows)}`);
    const struck = await steps.getByRole('group', { name: 'Kick' }).getByRole('button', { pressed: true }).count();
    if (struck !== 7) fail.push(`the breakbeat's kick struck ${struck} times`);
    const perform = page.locator('section[aria-label="Perform"]');
    const on = await chosenOn(perform);
    if (on.join('|') !== 'Sample kit') fail.push(`the breakbeat is on ${JSON.stringify(on)}`);
    await loopSet(perform, true);
    // recorded as a take (decision 116), so what played live is set against its moves rendered headless: the steps
    // struck as it plays are loads among them, heard where they were struck
    const live0 = await page.evaluate(() => window.__live);
    await perform.getByRole('button', { name: 'Play and record a take' }).click();
    await page.waitForFunction((n) => window.__live > n, live0, { timeout: 30000 }).catch(() => fail.push('the breakbeat not played live'));
    await page.waitForTimeout(1500);
    const started = await page.evaluate(() => window.__live);
    const now = await steps.locator('.step.now').count();
    if (now !== 9) fail.push(`the step heard now is not shown: ${now} cells`);
    await steps.getByRole('button', { name: 'Cowbell, step 3', exact: true }).click();
    await page.waitForTimeout(700);
    await steps.getByRole('button', { name: 'Clap, step 13', exact: true }).click();
    await page.waitForTimeout(2500);
    if ((await page.evaluate(() => window.__live)) !== started) fail.push('a step struck started the breakbeat again');
    await shot(page, '6a-steps');
    await perform.getByRole('button', { name: 'Stop' }).click();
    const take = perform.locator('.take');
    await take.waitFor({ timeout: 30000 }).catch(() => fail.push('the breakbeat’s take was not kept'));
    const moves = Number((/(\d+) moves/.exec((await take.textContent().catch(() => '')) ?? '') ?? [])[1]);
    if (moves !== 2) fail.push(`the breakbeat's take kept ${moves} moves, not its two steps`);
    await take
      .getByRole('button', { name: 'Render its moves headless' })
      .click({ timeout: 5000 })
      .catch(() => {});
    const apart = take.getByLabel('The take against its render');
    await apart.waitFor({ timeout: 120000 }).catch(() => fail.push('the breakbeat’s take not rendered headless'));
    const db = Number(await apart.getAttribute('data-db').catch(() => 'NaN'));
    const late = Number(await take.getAttribute('data-late'));
    console.log(
      `  (the steps struck as it played, against them rendered headless: ${db === -Infinity ? 'sample for sample the same' : `${db.toFixed(1)} dB`}, ${late} late quanta)`,
    );
    if (!(db <= -60) && late === 0) fail.push(`the breakbeat's take is ${db} dB from its steps rendered headless`);
    await steps.getByRole('button', { name: 'Save as a pattern of my own' }).click();
    await page.waitForURL(/#\/scores\/scores\/patterns\//, { timeout: 10000 }).catch(() => fail.push(`the pattern not opened: ${page.url()}`));
    const mine = page.locator('section[aria-label="Steps"]');
    await mine.waitFor({ timeout: 10000 }).catch(() => fail.push('the pattern has no steps'));
    if (!(await mine.getByRole('button', { name: 'Cowbell, step 3', exact: true, pressed: true }).count())) fail.push('the pattern lost its cowbell');
    // the person's own pattern saved in place, an Undo away
    await mine.getByRole('button', { name: 'Kick, step 1', exact: true }).click();
    await mine.getByRole('button', { name: 'Save steps' }).click();
    await page.waitForTimeout(800);
    await page.reload();
    await mine.waitFor({ timeout: 10000 });
    if (await mine.getByRole('button', { name: 'Kick, step 1', exact: true, pressed: true }).count()) fail.push('the pattern’s steps not saved in place');
  }

  step("a score's notes edited on its large roll: a note added on a tap and taken away on a tap, saved as a score of my own, then in place (#235 item 3)");
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/bassline-root-fifth`);
    const count = async () => Number(/(\d+) notes/.exec((await page.locator('p.soft', { hasText: ' notes · ' }).first().textContent()) ?? '')?.[1] ?? NaN);
    await page.locator('p.soft', { hasText: ' notes · ' }).first().waitFor({ timeout: 10000 });
    const was = await count();
    await page
      .getByRole('button', { name: /its notes large$/ })
      .first()
      .click();
    const sheet = page.locator('dialog[open]');
    await sheet.getByRole('button', { name: 'Edit notes' }).click();
    await sheet.getByLabel("An added note's length").selectOption({ label: '1/4' });
    const box = await sheet.locator('.cell-ui-roll .roll').boundingBox();
    // the top row at the start: above the bassline's notes, an octave's rows shown at least
    const at = { x: box.x + box.width * 0.03, y: box.y + 4 };
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(200);
    const added = await count();
    if (added !== was + 1) fail.push(`a tap beside the notes left ${added} notes, not ${was + 1}`);
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(200);
    if ((await count()) !== was) fail.push(`a tap on the note added left ${await count()} notes, not ${was}`);
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(200);
    await shot(page, '6c-notes-edited');
    await sheet.getByRole('button', { name: 'Save as a score of my own' }).click();
    await page.waitForURL(/#\/scores\/scores\/[^/]*my-edit$/, { timeout: 10000 }).catch(() => fail.push(`the edited score not opened: ${page.url()}`));
    await page.locator('p.soft', { hasText: ' notes · ' }).first().waitFor({ timeout: 10000 });
    if ((await count()) !== was + 1) fail.push(`the score of my own has ${await count()} notes, not ${was + 1}`);
    // the person's own saved in place: the note taken away again, kept across a reload
    await page
      .getByRole('button', { name: /its notes large$/ })
      .first()
      .click();
    await sheet.getByRole('button', { name: 'Edit notes' }).click();
    await page.mouse.click(at.x, at.y);
    await sheet.getByRole('button', { name: 'Save notes' }).click();
    await page.waitForTimeout(800);
    await page.reload();
    await page.locator('p.soft', { hasText: ' notes · ' }).first().waitFor({ timeout: 10000 });
    if ((await count()) !== was) fail.push(`the score of my own, saved in place, has ${await count()} notes, not ${was}`);
  }

  step('the band performed: each part on its voices, a voice added, transposed, looped, kept as a performance (decision 069)');
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/band-a-minor`);
    const perform = page.locator('section[aria-label="Perform"]');
    await perform.waitFor({ timeout: 10000 }).catch(() => fail.push('the band’s page has no Perform'));
    await unfold(perform);
    const rows = await perform.locator('.part .who .name').evaluateAll((all) => all.map((t) => t.textContent?.trim()));
    if (rows.join('|') !== 'Channel 1|Channel 2|Channel 3|Drums') fail.push(`the band’s parts: ${JSON.stringify(rows)}`);
    const on = await chosenOn(perform);
    if (on.join('|') !== 'Square lead|Saw bass|Soft pad|Sample kit') fail.push(`the band's parts first go to ${JSON.stringify(on)}`);
    await perform.getByRole('checkbox', { name: 'Play Channel 3' }).uncheck();
    // the bassline doubled an octave up in this browser
    await perform.getByRole('button', { name: 'Choose Channel 2' }).click();
    await perform.getByRole('button', { name: 'Add a voice to Channel 2' }).click();
    await chooseIn(perform, voiceOf(perform, 2), 'Synth');
    await perform.getByRole('button', { name: 'Choose Channel 2' }).click();
    // (a "+" in every part's Events cell, decision 190: no row shut on the full stage); transposing a card there (step 8)
    if (!(await perform.locator('.parts .col-head', { hasText: 'Events' }).count())) fail.push('a full stage has no events row');
    await pickIn(perform.getByLabel('Channel 2: through a processor'), 'Transpose');
    await perform.getByLabel('Channel 2 on this voice, transposed').nth(1).selectOption({ label: '+oct' });
    // and the chords' semitone list reaches a major third
    await perform.getByRole('button', { name: 'Choose Channel 1' }).click();
    await pickIn(perform.getByLabel('Channel 1: through a processor'), 'Transpose');
    if (!(await perform.getByLabel('Channel 1 on this voice, transposed').locator('option', { hasText: '+4 · a major third up' }).count()))
      fail.push('no semitone between the steps');
    // the whole a fourth up
    await pickIn(perform.getByLabel('Every part: through a processor'), 'Transpose');
    await perform.getByRole('combobox', { name: 'Transpose', exact: true }).selectOption('5');
    if (!(await perform.getByText('a fourth up', { exact: true }).isVisible())) fail.push('the transposition is not named');
    await loopSet(perform, true);
    const before = await page.evaluate(() => window.__buffers + window.__live);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    // (its parts on instruments of cells rendered together, one piece, decision 105)
    // (its parts on cells' live shell, the kit's recordings heard by it: decision 105, #156 and yggi/cells#1097)
    await page.waitForFunction((n) => window.__buffers + window.__live >= n + 1, before, { timeout: 45000 }).catch(() => fail.push('the band: its cells parts not started'));
    const bar = page.locator('header.bar [aria-label="Playing"]');
    await bar
      .getByText('Band, four parts')
      .waitFor({ timeout: 20000 })
      .catch(() => {});
    if (!(await bar.textContent().catch(() => ''))?.includes('Band, four parts')) fail.push(`the bar says ${await bar.textContent().catch(() => '')}`);
    await shot(page, '6-perform');

    // the same stage as a graph (decision 189): Arrange a row a part, the play's Transpose on every part, Channel 2 fanned
    // out over its two voices, Channel 3 off; the choice kept in this browser, then back to the table
    // (a screen its whole graph fits: six columns, and two more as processors are put on it)
    const screen = page.viewportSize();
    await page.setViewportSize({ width: 2200, height: 1100 });
    await perform.getByRole('button', { name: 'Net', exact: true }).click();
    const graph = perform.locator('[data-stage-graph]');
    await graph
      .locator('[data-node="score"]')
      .waitFor({ timeout: 5000 })
      .catch(() => fail.push('the stage has no graph'));
    const scoreRows = await graph.locator('[data-node="arrange"] li[data-part] .name span').allTextContents();
    if (scoreRows.join('|') !== 'Channel 1|Channel 2|Channel 3|Drums') fail.push(`the graph's Arrange rows: ${JSON.stringify(scoreRows)}`);
    if (!(await graph.locator('[data-node="every-0"]', { hasText: 'Transpose' }).count())) fail.push('the graph has no Transpose on every part');
    const ids = await graph.locator('[data-node="arrange"] li[data-part]').evaluateAll((all) => all.map((li) => li.getAttribute('data-part')));
    const voices2 = await graph.locator(`[data-node="voice-${ids[1]}"] li[data-row^="layer-"]`).count();
    if (voices2 !== 2) fail.push(`Channel 2 on ${voices2} instruments of its node, not 2`);
    if (await graph.locator(`[data-wire][data-part="${ids[2]}"]`).count()) fail.push('Channel 3, off, is wired on the graph');
    if (!(await perform.locator('.parts').isHidden())) fail.push('the table is still shown beside the graph');
    if ((await page.evaluate(() => localStorage.getItem('cell-universe.lens.stage'))) !== 'net') fail.push('the net is not kept as the stage’s lens');
    // as it plays (decision 189 step 2): the parts heard lit, their meters moving; a part pointed at followed, the rest faded
    if (!(await graph.locator('[data-wire][data-lit]').count())) fail.push('no wire is lit on the graph as the band plays');
    // (each by what passes on it: Channel 2's between its notes dark, the keys' by hand with none held)
    const passes = await page.evaluate(async () => {
      const seen = {};
      const until = performance.now() + 4000;
      while (performance.now() < until) {
        await new Promise((r) => requestAnimationFrame(r));
        for (const w of document.querySelectorAll('[data-stage-graph] [data-wire]')) (seen[w.dataset.wire] ??= { lit: 0, dark: 0 })[w.hasAttribute('data-lit') ? 'lit' : 'dark']++;
      }
      return seen;
    });
    const second = Object.entries(passes).find(([w]) => w.startsWith(`arrange/${ids[1]}>`))?.[1];
    if (!second?.lit || !second.dark) fail.push(`Channel 2's notes light their wire ${JSON.stringify(second)}, not as they pass`);
    if (Object.entries(passes).some(([w, x]) => w.startsWith('input-') && x.lit)) fail.push('the keys’ wire is lit with no key held');
    await page
      .waitForFunction(() => [...document.querySelectorAll('[data-stage-graph] [data-meter] i')].some((i) => parseFloat(i.style.width) > 0), undefined, { timeout: 5000 })
      .catch(() => fail.push('no meter moves on the graph’s mix as the band plays'));
    await graph.locator(`[data-node="arrange"] li[data-part="${ids[1]}"]`).hover();
    const faded = await graph.locator('.node.faded').evaluateAll((all) => all.map((n) => n.getAttribute('data-part')));
    if (!faded.length || faded.includes(ids[1])) fail.push(`Channel 2 followed fades ${JSON.stringify(faded)}`);
    await shot(page, '6g-graph');
    // (cell-universe#442) Channel 2's two instruments on one node, a wire in and a wire out; its wires level from row to
    // row; the Transpose a knob a part but the drums, turned for one part alone
    if ((await graph.locator(`[data-wire][data-part="${ids[1]}"]`).count()) !== 3) fail.push('Channel 2’s way is not one wire a step');
    const turns = graph.locator('[data-node="every-0"]').getByRole('slider');
    if ((await turns.count()) !== 2) fail.push(`the Transpose has ${await turns.count()} knobs, not one each for the two parts that play notes`);
    const turn = turns.nth(1);
    const wasAt = await turn.getAttribute('aria-valuetext');
    await turn.focus();
    for (let i = 0; i < 3; i++) await turn.press('ArrowUp');
    const nowAt = await turn.getAttribute('aria-valuetext');
    if (wasAt !== '+5' || nowAt !== '+8' || (await turns.first().getAttribute('aria-valuetext')) !== '+5') fail.push(`Channel 2's own shift: ${wasAt} to ${nowAt}`);
    await shot(page, '6g-turned');
    await turn.dblclick();
    await page.waitForTimeout(200);
    if ((await turn.getAttribute('aria-valuetext')) !== '+5') fail.push(`Channel 2's shift is not back at the play's: ${await turn.getAttribute('aria-valuetext')}`);
    // the Mixer's face on the graph (decision 193): its strips, the table's own
    await graph.locator('[data-node="mix"] .title').click();
    const faceOf = (id) => perform.locator(`[data-node-face="${id}"]`);
    const strips = await faceOf('mix')
      .getByRole('slider', { name: /: level$/ })
      .count();
    if (strips !== 3) fail.push(`the mixer's face on the graph has ${strips} faders, not its 3 parts'`);
    await shot(page, '6g-mixer');
    await graph.locator('[data-node="mix"] .title').click();
    // edited on the graph (decision 189 steps 3 and 4): two processors of audio put on Channel 1's wire into the mix,
    // the first dragged past the second, one's face opened, both taken off by their ✕
    const one = ids[0];
    await pickIn(graph.locator(`.pick-button[data-at="audio:${one}:0"]`), 'Tape echo');
    await graph
      .locator(`[data-node="audio-${one}-0"]`)
      .waitFor({ timeout: 5000 })
      .catch(() => fail.push('a processor put on a wire is not on the graph'));
    await pickIn(graph.locator(`.pick-button[data-at="audio:${one}:0"]`).first(), 'Compressor');
    const audioOrder = () =>
      graph.locator(`[data-step][data-row^="audio-${one}-"], [data-node^="audio-${one}-"]`).evaluateAll((all) =>
        all
          .map((n) => [n.getBoundingClientRect().y, n.querySelector('.name span, .title strong').textContent.trim()])
          .sort((a, b) => a[0] - b[0])
          .map((x) => x[1]),
      );
    await page.waitForTimeout(300);
    if ((await audioOrder()).join('|') !== 'Compressor|Tape echo') fail.push(`Channel 1's audio on the graph: ${JSON.stringify(await audioOrder())}`);
    {
      // (the two one node, a step each: the first dragged down past the second)
      if ((await graph.locator(`[data-node="chain-audio-${one}-0"] [data-step]`).count()) !== 2) fail.push('two processors in turn are not one node of the graph');
      await shot(page, '6g-chain');
      const a = await graph.locator(`[data-step][data-row="audio-${one}-0"]`).boundingBox();
      const b = await graph.locator(`[data-step][data-row="audio-${one}-1"]`).boundingBox();
      await page.mouse.move(a.x + 40, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(a.x + 40, a.y + a.height, { steps: 5 });
      await page.mouse.move(b.x + 40, b.y + b.height, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(500);
    }
    if ((await audioOrder()).join('|') !== 'Tape echo|Compressor') fail.push(`Channel 1's audio dragged: ${JSON.stringify(await audioOrder())}`);
    await graph.locator('[data-step] .row', { hasText: 'Tape echo' }).click();
    await faceOf(`audio-${one}-0`)
      .locator('.feature-face')
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push('the tape echo’s face does not open under the graph'));
    if ((await perform.locator('[data-node-face]').count()) !== 1) fail.push('more than one face under the graph');
    // every other node its own face, the Transpose turned through nothing staying put (decision 200)
    await graph.locator('[data-node="every-0"] .title').click();
    await perform
      .locator('[data-node-face]')
      .getByRole('group', { name: 'When a transposition is heard' })
      .waitFor({ timeout: 5000 })
      .catch(() => fail.push('the Transpose has no face under the graph'));
    await graph.locator('[data-node^="voice-"] .title').first().click();
    await shot(page, '6g-instrument');
    await shot(page, '6g-graph-edited');
    for (const t of ['Tape echo', 'Compressor']) await graph.getByRole('button', { name: `Take ${t} off` }).click();
    if (await graph.locator('[data-node^="audio-"], [data-node^="chain-audio-"]').count()) fail.push('a processor taken off by its ✕ is still on the graph');
    await graph.locator(`[data-node="arrange"] li[data-part="${ids[0]}"] button`).click();
    await perform.getByRole('button', { name: 'Grid', exact: true }).click();
    if (!(await perform.locator(`.part.chosen[data-part="${ids[0]}"]`).count())) fail.push('a part chosen on the graph is not the table’s');
    await perform.locator('.master').scrollIntoViewIfNeeded();
    await shot(page, '6h-rack-wide');
    await page.setViewportSize(screen);
    await perform.locator('.master').scrollIntoViewIfNeeded();
    await shot(page, '6h-rack');
    // the rack (decision 190): a column a part, its rows shut to their summaries for every column and kept in this browser
    {
      const xs = await perform.locator('.part[data-part] .col.ons').evaluateAll((cs) => cs.map((c) => Math.round(c.getBoundingClientRect().x)));
      if (new Set(xs).size !== xs.length) fail.push(`the parts are not columns side by side: ${xs.join(', ')}`);
      // Arrange over them (decision 193): an outlet a part, each over the column it opens, choosing it
      const outlets = perform.getByRole('group', { name: /^Arrange/ }).getByRole('button');
      const over = await outlets.evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().x)));
      if (over.length !== xs.length || over.some((x, i) => x < xs[i] - 2 || x > xs[i] + 30)) fail.push(`Arrange's outlets at ${over.join(', ')}, its columns at ${xs.join(', ')}`);
      await outlets.nth(1).click();
      if (!(await perform.locator(`.part.chosen[data-part="${ids[1]}"]`).count())) fail.push('an outlet of Arrange does not choose its part');
      await outlets.nth(0).click();
      await perform.getByRole('button', { name: /^Mixer: shut/ }).click();
      if (await perform.locator('.col.mix .fader, .col.mix .knob').first().isVisible()) fail.push('a shut Mixer row still shows its faders');
      if ((await page.evaluate(() => localStorage.getItem('cell-universe.stage.rows.shut'))) !== 'mix') fail.push('the shut row is not kept');
      await perform.getByRole('button', { name: /^Mixer: open/ }).click();
    }

    // what is heard, seen: the audio tab from the bar's speaker, the output and a picture (decision 076)
    await page
      .locator('header.bar')
      .getByRole('button', { name: /^Audio/ })
      .click();
    const pop = page.getByRole('region', { name: 'Audio' });
    await pop
      .getByLabel('Audio output')
      .waitFor({ timeout: 5000 })
      .catch(() => fail.push('no output to choose in the audio tab'));
    await pop.getByRole('radio', { name: 'Scope' }).click();
    const checked = await pop.getByRole('radiogroup', { name: 'Picture' }).getByRole('radio', { checked: true }).allTextContents();
    if (checked.join() !== 'Scope') fail.push(`the pictures chosen: ${JSON.stringify(checked)}`);
    await pop
      .locator('.picture canvas, .picture svg')
      .first()
      .waitFor({ timeout: 5000 })
      .catch(() => fail.push('the audio tab draws no picture'));
    if (!(await pop.getByText('Band, four parts').first().isVisible())) fail.push('the audio tab does not say what plays');
    await shot(page, '6b-listen');
    await page
      .locator('header.bar')
      .getByRole('button', { name: /^Audio/ })
      .click();

    await bar.getByRole('button', { name: 'Stop' }).click();
    await page.waitForTimeout(300);
    if (await bar.isVisible()) fail.push('the bar still shows a performance after Stop');

    // its mix (decision 184): the bassline at half its level, the drums soloed, kept with it
    await perform.getByRole('button', { name: 'Choose Channel 2' }).click();
    // (its fader pressed at its middle: half its level)
    await perform.getByRole('slider', { name: 'Channel 2: level' }).click();
    await perform.getByRole('button', { name: 'Solo Drums' }).click();
    // kept as a page of its own, performing its score as kept
    await perform.getByLabel('The performance’s title').or(perform.getByLabel("The performance's title")).fill('Band, live');
    await perform.getByRole('button', { name: 'Keep this performance' }).click();
    await page.waitForURL(/#\/processors\/processors\/performances\/band-live/, { timeout: 10000 }).catch(() => fail.push(`the performance not opened: ${page.url()}`));
    const kept = page.locator('section[aria-label="Perform"]');
    await kept.waitFor({ timeout: 10000 }).catch(() => fail.push('the performance’s page performs nothing'));
    const keptOn = await chosenOn(kept);
    if (keptOn.join('|') !== 'Square lead|Saw bass|Synth|Sample kit') fail.push(`the performance kept ${JSON.stringify(keptOn)}`);
    if (!(await kept.getByText('a fourth up', { exact: true }).isVisible())) fail.push('the performance lost its transposition');
    await kept.getByRole('button', { name: 'Choose Channel 2' }).click();
    const keptBy = await kept.getByLabel('Channel 2 on this voice, transposed').evaluateAll((all) => all.map((s) => s.value));
    if (keptBy.join('|') !== '0|12') fail.push(`the bassline's voices kept transposed by ${JSON.stringify(keptBy)}`);
    if ((await kept.getByRole('button', { name: 'Solo Drums' }).getAttribute('aria-pressed')) !== 'true') fail.push('the performance lost its drums soloed');
    const level = await kept.getByRole('slider', { name: 'Channel 2: level' }).getAttribute('aria-valuenow');
    if (Number(level) !== 50) fail.push(`the bassline's level kept as ${level} %, not 50 %`);
    await shot(page, '6c-kept');
    await loopSet(kept, false);
  }

  step(
    'Zelluläre Aktivität on its own page: performed on the seed’s default instruments, every part folded to a line, one heard, one played by hand on the keys (decision 140, #272)',
  );
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/pieces/zellulaere-aktivitaet`);
    const perform = page.locator('section[aria-label="Perform"]');
    await perform
      .locator('.part .name', { hasText: /^lead$/ })
      .waitFor({ timeout: 20000 })
      .catch(() => fail.push('Zelluläre Aktivität has no Perform'));
    const on = await chosenOn(perform);
    if (on.join('|') !== 'Saw bass|Stab|Square lead|Drum kit|Drum kit') fail.push(`Zelluläre Aktivität first goes to ${JSON.stringify(on)}`);
    const shown = await perform.locator('.part.chosen').count();
    if (shown !== 1) fail.push(`Zelluläre Aktivität lights ${shown} of its parts, not the one chosen`);
    await perform.locator('.part .who').nth(1).click();
    if (!(await perform.getByRole('slider', { name: /^arpeggio: cutoff$/ }).isVisible())) fail.push('the arpeggio’s knobs not shown when its part opens');
    const before = await page.evaluate(() => window.__live);
    await loopSet(perform, true);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction((n) => window.__live > n, before, { timeout: 30000 }).catch(() => fail.push('Zelluläre Aktivität not played live'));
    await page.waitForTimeout(1500);
    const problems = await page.locator('.notice, [role="alert"], .warn').allTextContents();
    if (problems.some((t) => /not a head|Unknown cell/.test(t))) fail.push(`Zelluläre Aktivität: ${problems.join(' ')}`);
    await shot(page, '6d0-wales');
    await perform.getByRole('button', { name: 'Stop', exact: true }).click();
    // (the keys play a part picked in its line: the lead's, on the square lead)
    await perform.getByRole('button', { name: 'Choose lead' }).click();
    const hands = perform.locator('.hands');
    const picked = await hands.locator('.keys-head strong').textContent();
    if (picked !== 'lead') fail.push(`the keys play ${picked}, not the lead picked`);
    const key = hands.getByRole('group', { name: /keys$/ }).locator('button[data-note]').nth(12);
    await key.focus();
    await page.keyboard.down(' ');
    const waited = await hands
      .locator('[data-waited]')
      .getAttribute('data-waited', { timeout: 20000 })
      .catch(() => null);
    await page.waitForTimeout(300);
    await page.keyboard.up(' ');
    if (waited === null) fail.push(`Zelluläre Aktivität: a key struck on the lead's keys was not pressed into it: ${await hands.locator('.warn').allTextContents()}`);
    else console.log(`  (Zelluläre Aktivität's lead by hand: a key heard ${Math.round(Number(waited) * 1000)} ms after it is struck)`);
  }

  step('Zelluläre Aktivität played from halfway, picked on its roll: cells’ live player seeks there, its readhead past the point (decision 143, yggi/cells#1140)');
  {
    const perform = page.locator('section[aria-label="Perform"]');
    await page
      .getByRole('button', { name: /its notes/ })
      .first()
      .click();
    const roll = page.locator('dialog .roll canvas').first();
    await roll.waitFor({ timeout: 5000 });
    const box = await roll.boundingBox();
    for (let y = 0.02; y < 1 && !(await page.getByText(/^Plays from/).count()); y += 0.07) {
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * y);
      await page.waitForTimeout(150);
    }
    await page.keyboard.press('Escape');
    const said = await page
      .getByText(/^Plays from/)
      .first()
      .innerText()
      .catch(() => '');
    const [, m, sec] = said.match(/(\d+):(\d+)/) ?? [];
    const from = Number(m) * 60 + Number(sec);
    if (!(from > 0)) fail.push(`Zelluläre Aktivität: no start picked on its roll: "${said}"`);
    await page.evaluate(() => ((window.__probeLive = true), (window.__onsets = [])));
    const before = await page.evaluate(() => window.__live);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction((n) => window.__live > n, before, { timeout: 30000 }).catch(() => fail.push('Zelluläre Aktivität not played live from a point'));
    await page.waitForTimeout(1000);
    const at = await page
      .locator('header.bar .readhead .num')
      .first()
      .innerText()
      .catch(() => '');
    const [, am, as] = at.match(/(\d+):(\d+)/) ?? [];
    const heard = Number(am) * 60 + Number(as);
    const problems = await page.locator('.notice, [role="alert"], .warn').allTextContents();
    console.log(`  (Zelluläre Aktivität from ${from} s: its readhead at ${at.replace(/\s+/g, ' ')})`);
    if (!(heard >= from && heard <= from + 3)) fail.push(`Zelluläre Aktivität from ${from} s read ${at}`);
    if (problems.some((t) => /from the top|didn’t start/.test(t))) fail.push(`Zelluläre Aktivität from a point: ${problems.join(' ')}`);
    // (each part's meter, read back from cells' taps as it plays: from its middle, where every part sounds, each within 4 s)
    const meters = perform.getByRole('meter', { name: /’s level$/ });
    const loudest = new Map();
    for (let t = 0; t < 40; t++) {
      for (const m of await meters.all()) {
        const name = await m.getAttribute('aria-label');
        loudest.set(name, Math.max(loudest.get(name) ?? 0, Number(await m.getAttribute('aria-valuenow'))));
      }
      await page.waitForTimeout(100);
    }
    if (loudest.size !== 5) fail.push(`Zelluläre Aktivität shows ${loudest.size} parts' meters, not its 5`);
    const quiet = [...loudest].filter(([, v]) => v <= 0).map(([n]) => n);
    if (quiet.length) fail.push(`Zelluläre Aktivität's meters never moved: ${quiet.join(', ')}`);
    await shot(page, '6d1-meters');
    console.log(`  (its parts' meters, loudest over 4 s: ${[...loudest].map(([n, v]) => `${n.replace(/’s level$/, '')} ${v} %`).join(', ')})`);
    // (each note it played, said by cells' onset probe (#1161): at the context's second its sound started, on the piece's
    // sixteenths at 112 bpm counted from its first frame, since it starts from a sixteenth (decision 143))
    const onsets = await page.evaluate(() => ((window.__probeLive = false), window.__onsets.filter((o) => !o.pressed)));
    const sixteenth = 60 / 112 / 4;
    const off = onsets.map((o) => {
      const at = (o.time - o.start) / sixteenth;
      return Math.abs(at - Math.round(at)) * sixteenth * 1000;
    });
    const voices = new Set(onsets.map((o) => o.voice));
    const farthest = Math.max(0, ...off);
    console.log(`  (cells' probe: ${onsets.length} notes in about 5 s on ${voices.size} voices, the farthest ${farthest.toFixed(3)} ms off its sixteenths)`);
    if (onsets.length < 40) fail.push(`Zelluläre Aktivität from a point: cells' probe said ${onsets.length} notes in about 5 s, not 40 or more`);
    if (voices.size < 5) fail.push(`Zelluläre Aktivität from a point: notes on ${[...voices].join(', ')} alone`);
    if (farthest > 0.1) fail.push(`Zelluläre Aktivität from a point: a note ${farthest.toFixed(3)} ms off its sixteenth`);
    if (onsets.some((o, i) => o.time < o.start || (i > 0 && o.time < onsets[i - 1].time)))
      fail.push('Zelluläre Aktivität from a point: a note heard before its piece began, or out of order');
    await perform.getByRole('button', { name: 'Stop', exact: true }).click();
  }

  step(
    'Zelluläre Aktivität live from its text with its lead on the browser’s synth from its MIDI beside it, its bass put on another instrument of cells and its arpeggio muted as it plays, then its bass moved onto the synth and its lead back onto cells, never from the top (#272)',
  );
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/pieces/zellulaere-aktivitaet`);
    const perform = page.locator('section[aria-label="Perform"]');
    await voiceOf(perform, 2)
      .waitFor({ timeout: 15000 })
      .catch(() => fail.push('Zelluläre Aktivität has no Perform'));
    await chooseIn(perform, voiceOf(perform, 2), 'Synth');
    // (a loop plays from its notes, decision 154: the loop an earlier step left on let go)
    const loop = perform.getByRole('button', { name: 'Loop', exact: true });
    if ((await loop.getAttribute('aria-pressed')) === 'true') await loop.click();
    const before = await page.evaluate(() => window.__live);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction((n) => window.__live > n, before, { timeout: 30000 }).catch(() => fail.push('Zelluläre Aktivität with a part on the synth not played live'));
    const how = await page
      .locator('[data-from-text]')
      .first()
      .getAttribute('data-from-text', { timeout: 5000 })
      .catch(() => null);
    if (how !== 'yes')
      fail.push(
        `Zelluläre Aktivität with a part on the synth plays from its notes: ${await page
          .locator('[data-from-text]')
          .first()
          .innerText()
          .catch(() => '')}`,
      );
    const at = async () => {
      const [, m, sec] =
        (
          await page
            .locator('header.bar .readhead .num')
            .first()
            .innerText()
            .catch(() => '')
        ).match(/(\d+):(\d+)/) ?? [];
      return Number(m) * 60 + Number(sec);
    };
    await page.waitForTimeout(3000);
    await chooseIn(perform, voiceOf(perform, 0), 'Sub bass');
    await page.waitForTimeout(2000);
    await perform.locator('.part input[type=checkbox]').nth(1).uncheck();
    await page.waitForTimeout(2000);
    const heard = await at();
    if (!(heard >= 5)) fail.push(`Zelluläre Aktivität played again from the top as its voices changed: its readhead at ${heard} s`);
    const on = await chosenOn(perform);
    if (on[0] !== 'Sub bass') fail.push(`Zelluläre Aktivität's bass went to ${on[0]}`);
    // (a part moved off cells onto the synth, and the lead back from the synth onto cells, as it plays: no new start, #272)
    const started = await page.evaluate(() => window.__live);
    await chooseIn(perform, voiceOf(perform, 0), 'Synth');
    await page.waitForTimeout(2000);
    await chooseIn(perform, voiceOf(perform, 2), 'Square lead');
    await page.waitForTimeout(2000);
    const moved = await at();
    if (!(moved >= heard + 3)) fail.push(`Zelluläre Aktivität played again from the top as a part moved between cells and the synth: its readhead at ${moved} s`);
    if ((await page.evaluate(() => window.__live)) !== started) fail.push('Zelluläre Aktivität started again as a part moved between cells and the synth');
    const after = await chosenOn(perform);
    if (after[0] !== 'Synth' || after[2] !== 'Square lead') fail.push(`Zelluläre Aktivität's parts on ${after.join(', ')}`);
    await perform.getByRole('button', { name: 'Stop', exact: true }).click();
  }

  step('a MIDI score played live from its cells player, its part on an instrument of cells, then with a click on its beats (decision 187)');
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/melody-a-minor`);
    const perform = page.locator('section[aria-label="Perform"]');
    await perform
      .getByRole('button', { name: 'Play', exact: true })
      .waitFor({ timeout: 15000 })
      .catch(() => fail.push('the melody has no Perform'));
    const loop = perform.getByRole('button', { name: 'Loop', exact: true });
    if ((await loop.getAttribute('aria-pressed')) === 'true') await loop.click();
    for (const clicked of [false, true]) {
      const before = await page.evaluate(() => window.__live);
      if (clicked) {
        // (the click waits, nothing cut, until Restart plays it again from its next bar: the owner's ask of 2026-12-23)
        await perform.getByRole('button', { name: 'Click', exact: true }).click();
        await page.waitForTimeout(600);
        if ((await page.evaluate(() => window.__live)) !== before) fail.push('the melody started again as its click was added, before Restart');
        const bar = perform.getByRole('group', { name: 'Changed here' });
        await bar
          .getByRole('button', { name: /6 changes|changes?/ })
          .first()
          .click();
        const waits = await bar.locator('li.waits').count();
        if (!waits) fail.push('the changes bar lists no change waiting for Restart');
        // (its draft, decision 201: the tree's row marked by what the stage says it changed)
        if (!(await page.locator('[data-unsaved*="melody"]').count())) fail.push('the melody changed on its stage is not marked in the tree');
        await bar.getByRole('button', { name: /Restart/ }).click();
      } else await perform.getByRole('button', { name: 'Play', exact: true }).click();
      await page.waitForFunction((n) => window.__live > n, before, { timeout: 30000 }).catch(() => fail.push(`the melody${clicked ? ' with a click' : ''} not played live`));
      const how = page.locator('[data-from-text]').first();
      if ((await how.getAttribute('data-from-text', { timeout: 5000 }).catch(() => null)) !== 'yes')
        fail.push(`the melody${clicked ? ' with a click' : ''} plays from its notes: ${await how.innerText().catch(() => '')}`);
      else if (!/its player of cells/.test(await how.innerText())) fail.push('the melody says it plays from a text of its own');
      await page.waitForTimeout(1000);
    }
    // (the click added as it plays: played again from where it plays, at its next bar, never from the top; the owner's ask of 2026-12-22)
    const [, m, sec] =
      (
        await page
          .locator('header.bar .readhead .num')
          .first()
          .innerText()
          .catch(() => '')
      ).match(/(\d+):(\d+)/) ?? [];
    const heard = Number(m) * 60 + Number(sec);
    console.log(`  (the melody with its click: its readhead at ${heard} s)`);
    // (what a change disrupts as it plays said before it is touched: the click marked, the legend under the transport)
    const legend = await perform
      .getByRole('note')
      .filter({ hasText: 'wait for Restart' })
      .innerText()
      .catch(() => '');
    console.log(`  (as it plays: ${legend.replace(/\s+/g, ' ')})`);
    if (!/the click/.test(legend)) fail.push(`the click is not said to play it again from the next bar: ${legend}`);
    if (!(await perform.locator('button.again[aria-label="Click"]').count())) fail.push('the click is not marked as playing it again');
    // (its part's lights lit as its notes and its sound pass, the stage plan's step 5)
    const lit = await page
      .waitForFunction(() => document.querySelectorAll('section[aria-label="Perform"] [data-lit]').length >= 2, null, { timeout: 4000 })
      .then(() => true)
      .catch(() => false);
    if (!lit) fail.push('the melody’s part and voice not lit as it plays');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lights.png` });
    if (!(heard >= 2)) fail.push(`the melody played again from the top as its click was added: its readhead at ${heard} s`);
    await perform.getByRole('button', { name: 'Click', exact: true }).click();
    await perform.getByRole('button', { name: 'Stop', exact: true }).click();
  }

  step('a part through the Arpeggiator and the play transposed, still played from its player’s text: the processors on its voice’s line (decision 201 step 6, cells#1286)');
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/melody-a-minor`);
    const perform = page.locator('section[aria-label="Perform"]');
    await perform.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 15000 });
    await pickIn(perform.getByLabel('Channel 1: through a processor'), 'Arpeggiator');
    await pickIn(perform.getByLabel('Every part: through a processor'), 'Transpose');
    const before = await page.evaluate(() => window.__live);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction((n) => window.__live > n, before, { timeout: 30000 }).catch(() => fail.push('the melody through the Arpeggiator not played live'));
    const how = page.locator('[data-from-text]').first();
    if ((await how.getAttribute('data-from-text', { timeout: 5000 }).catch(() => null)) !== 'yes')
      fail.push(
        `the melody through the Arpeggiator plays from its notes: ${await page.evaluate(async () => {
          const m = await import('/src/app/perform.svelte.ts');
          return JSON.stringify(m.fromItsText.by);
        })}`,
      );
    await page.waitForTimeout(1500);
    const toast = await page
      .locator('[role="status"], .toast')
      .allTextContents()
      .catch(() => []);
    if (toast.some((t) => /can.t|not heard|error|No fragment/i.test(t))) fail.push(`the melody through the Arpeggiator: ${toast.join(' / ')}`);
    // on the graph as it plays (decision 189): the wire out of the Arpeggiator lit by what cells says it gives out, its
    // keys on it while the part is pointed at
    await perform.getByRole('button', { name: 'Net', exact: true }).click();
    const net = perform.locator('[data-stage-graph]');
    await net.locator('[data-node^="events-"]').waitFor({ timeout: 5000 });
    await net.locator('[data-node^="events-"]').hover();
    const passed = await page.evaluate(async () => {
      const { liveGives } = await import('/src/app/perform.svelte.ts');
      const wires = [...document.querySelectorAll('[data-stage-graph] [data-wire][data-part]')];
      const of = (pattern) => wires.find((w) => pattern.test(w.dataset.wire));
      const at = [of(/> ?events-/), of(/^events-/), of(/^voice-/)];
      const seen = { into: 0, out: 0, sound: 0 };
      // (frames in a row it stands otherwise than cells says: one or two as it is drawn anew)
      let run = 0;
      let wrong = 0;
      const words = new Set();
      const until = performance.now() + 5000;
      while (performance.now() < until) {
        await new Promise((r) => requestAnimationFrame(r));
        const lit = at.map((w) => w?.hasAttribute('data-lit'));
        Object.keys(seen).forEach((id, i) => (seen[id] += lit[i] ? 1 : 0));
        run = lit[1] !== Object.values(liveGives.of).some((k) => k.length) ? run + 1 : 0;
        wrong = Math.max(wrong, run);
        for (const x of document.querySelectorAll('.wire-words')) words.add(x.textContent.trim());
      }
      return { wires: wires.map((w) => w.dataset.wire), known: [...liveGives.known], seen, wrong, words: [...words] };
    });
    console.log(`  (what passes on the graph: ${JSON.stringify(passed)})`);
    await shot(page, '6e-wires');
    if (passed.known.length !== 1) fail.push(`cells says what ${passed.known.length} processors give out, not the Arpeggiator's alone`);
    if (!passed.seen.into || !passed.seen.out || !passed.seen.sound) fail.push(`a wire of the melody is never lit as it plays: ${JSON.stringify(passed.seen)}`);
    if (passed.wrong > 5) fail.push(`the wire out of the Arpeggiator is not lit by what cells says: ${passed.wrong} frames`);
    // (an octave over the melody's own: its keys, not the score's)
    if (!passed.words.some((w) => /^[A-G][♯♭]?6/.test(w))) fail.push(`no key of the Arpeggiator’s said on its wire: ${JSON.stringify(passed.words)}`);
    await perform.getByRole('button', { name: 'Stop', exact: true }).click();
    await page.waitForTimeout(200);
    if (await net.locator('[data-wire][data-lit]').count()) fail.push('a wire stays lit on the graph once stopped');
    await perform.getByRole('button', { name: 'Grid', exact: true }).click();
    await shot(page, '6e-through-text');
    await perform
      .getByRole('button', { name: /^Revert/ })
      .first()
      .click()
      .catch(() => fail.push('no Revert after the processors were added'));
  }

  step('a part’s sound through the tape echo, on a shell of its own laid on the play’s start, then the play’s own main chain through it (decision 185 step 7)');
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/melody-a-minor`);
    const perform = page.locator('section[aria-label="Perform"]');
    await perform.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 15000 });
    const transport = perform.getByRole('group', { name: 'Transport' });
    const shells = async (what, at_least) => {
      const before = await page.evaluate(() => window.__live);
      await transport.getByRole('button', { name: 'Play', exact: true }).click();
      await page
        .waitForFunction(([n, k]) => window.__live >= n + k, [before, at_least], { timeout: 30000 })
        .catch(async () => fail.push(`${what}: ${(await page.evaluate(() => window.__live)) - before} shells started, not ${at_least}`));
      await page.waitForTimeout(1500);
      const toast = await page
        .locator('[role="status"], .toast')
        .allTextContents()
        .catch(() => []);
      if (toast.some((t) => /not heard|passed by|too late/.test(t))) fail.push(`${what}: ${toast.join(' / ')}`);
      await transport.getByRole('button', { name: 'Stop', exact: true }).click();
    };
    // (a "+" in every part's Audio cell, decision 190)
    // (the seed's general processors of audio offered beside the echo: a filter, a compressor)
    const offered = await offeredBy(perform.getByLabel(/: its sound through a processor$/).first());
    for (const want of ['Filter', 'Compressor']) if (!offered.includes(want)) fail.push(`${want} not offered as a processor of audio: ${offered.join(', ')}`);
    await pickIn(perform.getByLabel(/: its sound through a processor$/).first(), 'Tape echo');
    if (!(await perform.locator('[data-audio]').count())) fail.push('the tape echo is not on the part’s lane');
    // (its instrument on a shell, the echo on another)
    await shells('a part through the tape echo', 2);
    await shot(page, '6f-lane-audio');
    await perform.getByRole('button', { name: /^Take Tape echo off .*sound$/ }).click();
    // (the filter on the lane in its place, its six knobs on its card's face)
    await pickIn(perform.getByLabel(/: its sound through a processor$/).first(), 'Filter');
    await perform.getByRole('button', { name: /^Filter’s controls on / }).click();
    const filterFace = perform.locator('[data-audio="processors/seed/filter"] [data-feature-face]').getByRole('slider');
    await filterFace
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => {});
    const knobs = await filterFace.count();
    if (knobs < 6) fail.push(`the filter's card shows ${knobs} controls, not 6`);
    await shot(page, '6f-lane-filter');
    await perform.getByRole('button', { name: /^Take Filter off .*sound$/ }).click();
    await pickIn(perform.getByLabel('The main chain: through a processor'), 'Tape echo');
    // (the play's piece on a shell, its main chain's echo on another)
    await shells('the play through its main chain', 2);
    await perform.getByRole('button', { name: 'Take Tape echo off the main chain' }).click();
    // (an audio part: a recording laid on the play's start, through its own echo; decision 186's audio parts)
    const add = perform.getByLabel('Add a part');
    // (a recording found in the "+ part" window, decision 191: the first that is not this computer's input)
    await add.click();
    const parts = pickWindow(add);
    const row = parts.locator('li[role="option"][data-key^="recording:"]:not([data-key="recording:input"])').first();
    const recording = await row.waitFor({ timeout: 5000 }).then(
      () => true,
      () => false,
    );
    if (!recording) {
      fail.push('no recording offered for an audio part');
      await parts.getByRole('combobox').press('Escape');
    } else {
      await row.click();
      const lane = perform.locator('[data-audio-part="Audio 1"]');
      await lane.waitFor({ timeout: 5000 }).catch(() => fail.push('the audio part has no lane'));
      await pickIn(lane.getByLabel('Audio 1: its sound through a processor'), 'Tape echo');
      // (its echo's controls set here, kept on the play, moved as it plays; decision 186's values)
      await lane.getByRole('button', { name: 'Tape echo’s controls on Audio 1’s sound' }).click();
      const face = perform.locator('[data-feature-face="audio:Audio 1"]');
      const knob = face.getByRole('slider').first();
      await knob.waitFor({ timeout: 10000 }).catch(() => fail.push('the tape echo’s controls not opened on the audio part'));
      if (await knob.count()) await turnTo(knob, 0.7);
      const buffers = await page.evaluate(() => window.__buffers);
      await shells('an audio part through the tape echo', 2);
      if ((await page.evaluate(() => window.__buffers)) <= buffers) fail.push('the audio part’s recording not started');
      await shot(page, '6g-audio-part');
      await perform.getByRole('button', { name: 'Take Audio 1 off', exact: true }).click();
      if (await perform.locator('[data-audio-part]').count()) fail.push('the audio part still there after it was taken off');
    }
  }

  step('the bassline’s part put through cells’ arpeggiator, played on the saw bass from its notes, and taken out again (decision 166)');
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/bassline-root-fifth`);
    const perform = page.locator('section[aria-label="Perform"]');
    const through = perform.getByLabel(/through a processor$/).first();
    await through.waitFor({ timeout: 15000 }).catch(() => fail.push('the bassline’s part offers no processor to go through'));
    await pickIn(through, 'Arpeggiator');
    const before = await page.evaluate(() => window.__live);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction((n) => window.__live > n, before, { timeout: 30000 }).catch(() => fail.push('the bassline through the arpeggio not played'));
    await page.waitForTimeout(1500);
    const problems = await page.locator('.notice, [role="alert"], .warn').allTextContents();
    if (problems.some((t) => /processor|not a head|Unknown cell/.test(t))) fail.push(`the bassline through the arpeggio: ${problems.join(' ')}`);
    await shot(page, '6e-through');
    // (taken off its lane's events by its card as it plays, decision 185: its piece written anew and swapped in on its
    // beat, never started again; the stage plan's step 1.2)
    const started = await page.evaluate(() => window.__live);
    await perform
      .getByRole('button', { name: /^Take Arpeggiator off / })
      .first()
      .click();
    await page.waitForTimeout(1500);
    if (await perform.locator('[data-event]').count()) fail.push('the arpeggio still on the bassline after it was taken off');
    if (!(await perform.getByRole('button', { name: 'Stop', exact: true }).isVisible())) fail.push('the bassline stopped as the arpeggio was taken off');
    const again = (await page.evaluate(() => window.__live)) - started;
    if (again) fail.push(`the bassline started again ${again} time(s) as the arpeggio was taken off as it plays`);
    await perform.getByRole('button', { name: 'Stop', exact: true }).click();
  }

  step('one of cells’ pieces performed on the instruments it takes: a knob turned, kept, rendered whole to a recording (decisions 105, 140)');
  {
    await page.goto(`http://localhost:${port}/#/processors/processors/seed/zellulaere-aktivitaet-performed`);
    const perform = page.locator('section[aria-label="Perform"]');
    await perform.waitFor({ timeout: 10000 }).catch(() => fail.push('the piece’s performance performs nothing'));
    await unfold(perform);
    const on = await chosenOn(perform);
    if (on.length < 4 || !on.some((x) => x?.startsWith('Drum kit')) || !on.some((x) => x?.startsWith('Saw bass'))) fail.push(`the piece's parts are on ${JSON.stringify(on)}`);
    const cutoff = perform.getByRole('slider', { name: /: cutoff$/ }).first();
    await cutoff.waitFor({ timeout: 15000 }).catch(() => fail.push('no cutoff knob on a voice of cells'));
    await turnTo(cutoff, 0.9).catch(() => fail.push('the cutoff knob does not turn'));
    await perform.getByRole('button', { name: 'Keep as it plays now' }).click();
    await page.waitForTimeout(500);
    await page.reload();
    await perform.waitFor({ timeout: 10000 });
    await unfold(perform);
    const kept = await perform
      .getByRole('slider', { name: /: cutoff$/ })
      .first()
      .getAttribute('aria-valuenow', { timeout: 15000 })
      .catch(() => '');
    if (kept !== '90') fail.push(`the cutoff kept as ${kept} %`);
    await shot(page, '6d-piece-knobs');
    // played live on cells' shell (#156): a knob turned while it plays is heard without a new start, one a load moves likewise
    const live0 = await page.evaluate(() => window.__live);
    const t0 = Date.now();
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page
      .locator('header.bar [aria-label="Playing"]')
      .waitFor({ timeout: 30000 })
      .then(() => console.log(`  (live: heard ${Date.now() - t0} ms after Play)`))
      .catch(() => fail.push('the piece never began playing live'));
    await page.waitForFunction((n) => window.__live > n, live0, { timeout: 30000 }).catch(() => fail.push('the piece’s voices of cells are not played live'));
    await page.waitForTimeout(1500);
    const started = await page.evaluate(() => window.__live);
    await turnTo(perform.getByRole('slider', { name: /: cutoff$/ }).first(), 0.3);
    await page.waitForTimeout(600);
    const decay = perform.getByRole('slider', { name: /: decay$/ }).first();
    if (await decay.count()) await turnTo(decay, 0.8);
    await page.waitForTimeout(800);
    // a controller's knob learned onto the cutoff (decisions 115 and 129): the next control change binds it, the next turns it
    await perform
      .getByRole('button', { name: /Learn cutoff from/ })
      .first()
      .click();
    await perform
      .getByRole('button', { name: /Move a control/ })
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push('the cutoff never waited for a control'));
    await page.evaluate(() => window.__fakes.emit('circuit-tracks', [0xb0, 74, 10]));
    await perform
      .getByRole('button', { name: /cutoff turned by (.+ · )?CC 74 · ch 1/ })
      .first()
      .waitFor({ timeout: 5000 })
      .catch(() => fail.push('the cutoff not bound to CC 74'));
    // kept on the setup the app runs on (decision 129): with none loaded, the controller added and a setup made and loaded
    const loadedSetup = await page.evaluate(() => localStorage.getItem('cell-universe.setup-loaded'));
    if (!loadedSetup?.startsWith('setups/')) fail.push(`the control was kept on no setup loaded (${loadedSetup})`);
    await page.evaluate(async () => {
      for (let v = 0; v <= 127; v += 4) {
        window.__fakes.emit('circuit-tracks', [0xb0, 74, v]);
        await new Promise((r) => setTimeout(r, 33));
      }
      window.__fakes.emit('circuit-tracks', [0xb0, 74, 127]);
    });
    await page.waitForTimeout(300);
    const turned = await perform
      .getByRole('slider', { name: /: cutoff$/ })
      .first()
      .getAttribute('aria-valuenow');
    if (turned !== '100') fail.push(`CC 74 at 127 left the cutoff at ${turned}`);
    if ((await page.evaluate(() => window.__live)) !== started) fail.push('a knob turned while it played live started it again');
    if (!(await page.locator('header.bar [aria-label="Playing"]').isVisible())) fail.push('it stopped playing as a knob turned');
    await shot(page, '6d2-piece-live');
    await perform.getByRole('button', { name: 'Stop' }).click();
    // a take (decision 116): every voice on cells' shell, the kit's recordings with them (yggi/cells#1097); recorded
    // from its first frame as knobs turn, kept, its moves rendered headless and set against it (#156: within −60 dB, its
    // length within a block)
    console.log(`  (the take's voices: ${(await chosenOn(perform)).join(', ')})`);
    const takeSeconds = Number(process.env.TAKE_SECONDS ?? 8);
    await perform.getByRole('button', { name: 'Play and record a take' }).click();
    await perform
      .getByRole('button', { name: /Recording a take as it plays/ })
      .waitFor({ timeout: 30000 })
      .catch(() => fail.push('the take never began recording'));
    const t1 = Date.now();
    for (let i = 0; Date.now() - t1 < takeSeconds * 1000; i++) {
      await page.evaluate((v) => window.__fakes.emit('circuit-tracks', [0xb0, 74, v]), (i * 17) % 128);
      if (i % 25 === 12) await turnTo(perform.getByRole('slider', { name: /: res$|: decay$/ }).first(), (i % 10) / 10).catch(() => {});
      await page.waitForTimeout(40);
    }
    await perform.getByRole('button', { name: 'Stop' }).click();
    const take = perform.locator('.take');
    await take.waitFor({ timeout: 30000 }).catch(async () =>
      fail.push(
        `the take was not kept: ${await page
          .locator('.warn, [role=alert], .toast')
          .allTextContents()
          .catch(() => [])}`,
      ),
    );
    if (!(await take.isVisible())) console.log(`  (${fail.join(' | ')})`);
    const got = await take.evaluate((el) => ({ ...el.dataset }), undefined, { timeout: 1000 }).catch(() => ({}));
    const frames = Number(got.frames);
    const played = Number(got.played);
    console.log(
      `  (take: ${(frames / Number(got.rate)).toFixed(2)} s, ${frames - played} frames from what played, ${got.late} late quanta, turns heard within ${Math.round(Number(got.wait) * 1000)} ms)`,
    );
    if (!(Number(got.wait) <= 0.05)) fail.push(`a turn waited ${Math.round(Number(got.wait) * 1000)} ms to be heard, over 50`);
    if (!(Math.abs(frames - played) <= 512)) fail.push(`the take's length ${frames} is not within a block of what played, ${played}`);
    if (!(frames > (takeSeconds - 1) * Number(got.rate))) fail.push(`the take is ${frames} frames, short of ${takeSeconds} s`);
    await take
      .getByRole('button', { name: 'Render its moves headless' })
      .click({ timeout: 5000 })
      .catch(() => {});
    const apart = take.getByLabel('The take against its render');
    await apart.waitFor({ timeout: 120000 }).catch(() => fail.push('the take’s moves not rendered headless'));
    const db = Number(await apart.getAttribute('data-db').catch(() => 'NaN'));
    console.log(`  (the take against its moves rendered headless: ${db === -Infinity ? 'sample for sample the same' : `${db.toFixed(1)} dB`})`);
    if (!(db <= -60) && Number(got.late) === 0) fail.push(`the take is ${db} dB from its moves rendered headless, over −60 dB with no quantum late`);
    await shot(page, '6d3-piece-take');
    // its knob moves kept as sweeps (decision 124, #159): written by cells as lines on the piece's grid, kept on the page
    await take
      .getByRole('button', { name: 'Keep its sweeps' })
      .click({ timeout: 5000 })
      .catch(() => fail.push('no Keep its sweeps on the take'));
    await perform
      .getByRole('button', { name: /: cutoff swept; let its sweep go$/ })
      .first()
      .waitFor({ timeout: 15000 })
      .catch(async () =>
        fail.push(
          `the cutoff not swept: ${await perform
            .locator('.warn')
            .allTextContents()
            .catch(() => [])}`,
        ),
      );
    await page.waitForTimeout(500);
    const swept = await page.evaluate(async () => {
      let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      for (const d of ['processors', 'seed']) dir = await dir.getDirectoryHandle(d);
      return (await (await dir.getFileHandle('zellulaere-aktivitaet-performed.md')).getFile()).text();
    });
    const line = /sweeps:\s*\n\s*cutoff:\s*\n\s*step: 64n\n\s*values: \[([^\]]*)\]/.exec(swept);
    const values = line ? line[1].split(',').map(Number) : [];
    console.log(`  (the cutoff's sweep: ${values.length} steps of 64n, ${new Set(values).size} values)`);
    if (!values.length || values.length % 64 || new Set(values).size < 8)
      fail.push(`the page keeps the cutoff's sweep as ${JSON.stringify(swept.match(/sweeps:[^]{0,300}/)?.[0] ?? 'nothing')}`);
    await page.reload();
    await perform.waitFor({ timeout: 10000 });
    await unfold(perform);
    await perform
      .getByRole('button', { name: /: cutoff swept; let its sweep go$/ })
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => fail.push('the sweep not read back after a reload'));
    // played live with its sweep, the tempo moved in place (cells' decision 127): nothing starts again
    const live1 = await page.evaluate(() => window.__live);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction((n) => window.__live > n, live1, { timeout: 30000 }).catch(() => fail.push('the swept piece is not played live'));
    await page.waitForTimeout(1500);
    const sweptStarted = await page.evaluate(() => window.__live);
    const tempo = perform.getByRole('slider', { name: 'Tempo' }).or(perform.locator('label.slide', { hasText: 'Tempo' }).getByRole('slider'));
    await tempo.first().fill('1.2');
    await page.waitForTimeout(1200);
    if ((await page.evaluate(() => window.__live)) !== sweptStarted) fail.push('a tempo moved while it played live started it again');
    if (!(await page.locator('header.bar [aria-label="Playing"]').isVisible())) fail.push('it stopped playing as its tempo moved');
    await shot(page, '6d4-piece-swept');
    await perform.getByRole('button', { name: 'Stop' }).click();
    await perform.getByRole('button', { name: 'Render to a recording' }).click();
    await page.waitForURL(/#\/recordings\/recordings\/rendered\//, { timeout: 120000 }).catch(async () =>
      fail.push(
        `the piece not rendered to a recording: ${page.url()} ${await page
          .locator('.warn, [role=alert], .toast')
          .allTextContents()
          .catch(() => [])}`,
      ),
    );
    await shot(page, '6e-piece-rendered');
  }

  step('a Circuit Tracks added, Synth 2 auditioned');
  await page.goto(`http://localhost:${port}/#/devices`);
  // (added already where a control was learned from it, decision 129)
  await page
    .getByText(/Circuit Tracks/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 30000 });
  const add = page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first();
  if (await add.isVisible().catch(() => false)) await add.click();
  await page.waitForTimeout(1500);
  // its audition on its Play page (decisions 160 and 214): a voice chosen, the lead locked to it, a beat under it on a kit of cells'
  await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks/~control/play`);
  const play = page.locator('section[aria-label="Play it"]');
  await play.waitFor({ timeout: 10000 });
  // its voices by the device (decision 068): the synths, its drums and the MIDI tracks
  const voices = (await play.getByRole('group', { name: 'Voice' }).getByRole('button').allTextContents()).map((v) => v.trim());
  for (const want of ['Synth 1', 'Synth 2', 'Drums', 'MIDI 1', 'MIDI 2'])
    if (!voices.includes(want)) fail.push(`the Circuit Tracks is played as ${JSON.stringify(voices)}, no ${want}`);
  await play.getByRole('group', { name: 'Voice' }).getByRole('button', { name: 'Synth 2', exact: true }).click();
  const track = play.getByRole('group', { name: 'Auto-play' });
  await track.waitFor({ timeout: 10000 });
  for (const name of ['Bassline', 'Arpeggiator']) {
    await pickIn(track.getByLabel('Auto-play over'), name);
    const before = await page.evaluate(() => window.__sent.length);
    await play.getByRole('group', { name: 'Transport' }).getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForTimeout(700);
    const sent = await page.evaluate((n) => window.__sent.slice(n), before);
    const ons = sent.filter((b) => (b[0] & 0xf0) === 0x90);
    if (!ons.length || !ons.every((b) => (b[0] & 0x0f) === 1)) fail.push(`${name}: expected notes on channel 2, saw ${JSON.stringify(sent.slice(0, 6))}`);
    await shot(page, `7-audition-${name.toLowerCase()}`);
    await play.getByRole('group', { name: 'Transport' }).getByRole('button', { name: 'Stop', exact: true }).click();
  }
  {
    await play.getByRole('button', { name: 'Add drums' }).click();
    const backing = play.getByRole('group', { name: 'Accompaniment' });
    await backing.getByLabel('Accompaniment plays').waitFor({ timeout: 5000 });
    await pickIn(track.getByLabel('Auto-play over'), 'Bassline');
    const before = await page.evaluate(() => window.__sent.length);
    await play.getByRole('group', { name: 'Transport' }).getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForTimeout(1500);
    const sent = await page.evaluate((n) => window.__sent.slice(n), before);
    const ons = sent.filter((b) => (b[0] & 0xf0) === 0x90);
    // the beat rendered by cells, never sent to the device: only Synth 2's notes on the wire
    if (!ons.length || !ons.every((b) => (b[0] & 0x0f) === 1))
      fail.push(`the bassline over a beat: expected only Synth 2's notes on the wire, saw ${JSON.stringify(sent.slice(0, 6))}`);
    const heading = await page
      .getByRole('banner')
      .innerText()
      .catch(() => '');
    if (!/Bassline on Circuit Tracks, Drums/.test(heading)) fail.push(`the playback does not name the beat under the bassline: ${heading.slice(0, 200)}`);
    await shot(page, '7-audition-with-drums');
    await play.getByRole('group', { name: 'Transport' }).getByRole('button', { name: 'Stop', exact: true }).click();
    // played along (#350 step 5): the beat alone heard, the bassline left to a hand, so nothing of it on the wire
    await backing.getByRole('button', { name: 'Play along' }).click();
    const along = await page.evaluate(() => window.__sent.length);
    await play.getByRole('group', { name: 'Transport' }).getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForTimeout(1500);
    const alongSent = await page.evaluate((n) => window.__sent.slice(n), along);
    if (alongSent.some((b) => (b[0] & 0xf0) === 0x90 && b[2] > 0)) fail.push(`played along: expected the bassline left to a hand, saw ${JSON.stringify(alongSent.slice(0, 6))}`);
    await play.getByRole('group', { name: 'Transport' }).getByRole('button', { name: 'Stop', exact: true }).click();
    await backing.getByRole('button', { name: 'Play along' }).click();
    await backing.getByRole('button', { name: 'No accompaniment' }).click();
  }

  step('a new Circuit Tracks patch found in Synth 1 by its sound, auto-played on its keys there, on Synth 1 alone, its notes lit (decisions 123 and 125, #220)');
  {
    // (the fake's synths play the guide's defaults under other names, so a new patch sounds as Synth 1 does: once the
    // synths are read the play panel says Synth 1 holds it and offers no load, cell-universe#315)
    await page.goto(`http://localhost:${port}/#/devices`);
    await page.getByRole('button', { name: /New Circuit Tracks patch/ }).click();
    const play = page.locator('section[aria-label="Play it"]');
    await play
      .getByText(/^In Synth 1 of Circuit Tracks, on channel 1/)
      .waitFor({ timeout: 10000 })
      .catch(async () =>
        fail.push(
          `the new patch not found in Synth 1 by its sound: ${await play
            .locator('.lines')
            .innerText()
            .catch(() => '')}`,
        ),
      );
    const auto = play.getByRole('group', { name: 'Auto-play' });
    await auto.waitFor({ timeout: 10000 }).catch(() => fail.push('no auto-play on the patch once Synth 1 holds it'));
    await pickIn(auto.getByLabel('Auto-play over'), 'Bassline');
    const before = await page.evaluate(() => window.__sent.length);
    await play.getByRole('group', { name: 'Transport' }).getByRole('button', { name: 'Play', exact: true }).click();
    // (looked for on every frame: a note is lit for a sixth of a second and the bassline's lie on a grid of half a second, as
    // a locator's looks do, so waitFor can fall between them for as long as it waits, cell-universe#266)
    await page
      .waitForFunction(() => document.querySelector('section[aria-label="Play it"] [role=group][aria-label$="on Synth 1"] button[aria-pressed="true"]'), null, {
        timeout: 10000,
        polling: 'raf',
      })
      .catch(async () =>
        // (what there was instead, for a run that misses it on the runner alone: the panel's lines, its groups, the
        // transport's buttons and the notes sent since Play, cell-universe#266)
        fail.push(
          `no key of the patch lit while the bassline plays on it: ${JSON.stringify(
            await play
              .evaluate(
                (el, n) => ({
                  lines: [...el.querySelectorAll('.lines li')].map((l) => l.textContent.trim().slice(0, 80)),
                  groups: [...el.querySelectorAll('[role=group]')].map((g) => g.getAttribute('aria-label')),
                  transport: [...el.querySelectorAll('[aria-label=Transport] button')].map(
                    (b) => `${b.textContent.trim()}${b.getAttribute('aria-pressed') ? `:${b.getAttribute('aria-pressed')}` : ''}`,
                  ),
                  sent: window.__sent.slice(n).slice(0, 8),
                }),
                before,
              )
              .catch((e) => e.message),
          )}`,
        ),
      );
    const sent = await page.evaluate((n) => window.__sent.slice(n), before);
    const ons = sent.filter((b) => (b[0] & 0xf0) === 0x90);
    if (!ons.length || !ons.every((b) => (b[0] & 0x0f) === 0)) fail.push(`the patch auto-played: expected notes on channel 1 alone, saw ${JSON.stringify(sent.slice(0, 6))}`);
    await shot(page, '7b-patch-auto-play');
    await play.getByRole('group', { name: 'Transport' }).getByRole('button', { name: 'Stop', exact: true }).click();
  }

  step(
    'a performance’s knobs on the Circuit Tracks’ Synth 2: added, turned, sent as its maker documents them, one a sixteenth; its patch picked and recalled as it starts (decisions 117 and 119)',
  );
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/band-a-minor`);
    const perform = page.locator('section[aria-label="Perform"]');
    await perform.waitFor({ timeout: 10000 }).catch(() => fail.push('the band’s page has no Perform'));
    await unfold(perform);
    await chooseIn(perform, voiceOf(perform, 1), 'Synth 2');
    await perform.getByRole('button', { name: 'Choose Channel 2' }).click();
    const adder = perform.getByLabel('Add a knob of Synth 2 to Channel 2');
    await adder.waitFor({ timeout: 5000 }).catch(() => fail.push('no knob of Synth 2 offered on its voice'));
    const offered = await adder.locator('option').allTextContents();
    if (offered.length < 3) fail.push(`Synth 2's knobs offered: ${JSON.stringify(offered)}`);
    // (its patch first, decision 119; then its knobs)
    if (offered[1] !== 'patch') fail.push(`Synth 2's first knob offered is ${offered[1]}, not its patch`);
    const name = 'Interpolate';
    await adder.selectOption({ label: name });
    const slider = perform.getByRole('slider', { name: `Channel 2: ${name}` });
    await slider.waitFor({ timeout: 5000 }).catch(() => fail.push(`no slider for ${name} on Channel 2`));
    const before = await page.evaluate(() => window.__sent.length);
    // (eleven turns at once by its keys: to the bottom, then a coarse step up ten times)
    await slider.focus();
    await slider.press('Home');
    for (let x = 0; x < 10; x++) await slider.press('PageUp');
    await page.waitForTimeout(600);
    const sent = await page.evaluate((n) => window.__sent.slice(n), before);
    // (the audition's stop, its all notes off, a channel mode message, aside)
    const ccs = sent.filter((b) => (b[0] & 0xf0) === 0xb0 && b[1] < 120);
    if (!ccs.length || !ccs.every((b) => (b[0] & 0x0f) === 1)) fail.push(`${name}: expected controls on channel 2, saw ${JSON.stringify(sent.slice(0, 6))}`);
    // eleven turns at once are paced: the first sent, the last after a sixteenth, nothing between
    const values = ccs.filter((b) => ![99, 98, 38].includes(b[1])).map((b) => b[2]);
    if (!values.length || values.length > 3 || values.at(-1) === 0) fail.push(`${name}: eleven turns sent as ${JSON.stringify(values)}`);
    await perform.getByRole('button', { name: `Take ${name} off Channel 2's voice` }).click();
    if (await slider.isVisible().catch(() => false)) fail.push(`${name} not taken off`);
    // its patch (decision 119): picked, a program change on its channel, and recalled as it starts, before its knobs
    await adder.selectOption({ label: 'patch' });
    const patch = perform.getByLabel('Channel 2: patch', { exact: true });
    await patch.waitFor({ timeout: 5000 }).catch(() => fail.push('no patch on Synth 2’s voice'));
    const picked = await page.evaluate(() => window.__sent.length);
    await patch.selectOption({ label: '6' });
    await page.waitForTimeout(300);
    const programs = (await page.evaluate((n) => window.__sent.slice(n), picked)).filter((b) => (b[0] & 0xf0) === 0xc0);
    if (JSON.stringify(programs) !== '[[193,5]]') fail.push(`patch 6 sent as ${JSON.stringify(programs)}`);
    await adder.selectOption({ label: name });
    const started = await page.evaluate(() => window.__sent.length);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForTimeout(1500);
    const first = (await page.evaluate((n) => window.__sent.slice(n), started)).filter((b) => (b[0] & 0x0f) === 1 && (b[0] & 0xf0) !== 0x90 && (b[0] & 0xf0) !== 0x80);
    if (JSON.stringify(first[0]) !== '[193,5]' || (first[1]?.[0] ?? 0) !== 0xb1) fail.push(`Synth 2 began with ${JSON.stringify(first.slice(0, 3))}`);
    await page.locator('header.bar [aria-label="Playing"]').getByRole('button', { name: 'Stop' }).click();
    await shot(page, '7b-device-knob');
    // kept, its patch written as the device labels it, read back after a reload
    await perform.getByLabel('The performance’s title').or(perform.getByLabel("The performance's title")).fill('Band on Synth 2');
    await perform.getByRole('button', { name: 'Keep this performance' }).click();
    await page.waitForURL(/#\/processors\/processors\/performances\/band-on-synth-2/, { timeout: 10000 }).catch(() => fail.push(`the performance not opened: ${page.url()}`));
    const text = await page.evaluate(async () => {
      let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      for (const d of ['processors', 'performances']) dir = await dir.getDirectoryHandle(d);
      return (await (await dir.getFileHandle('band-on-synth-2.md')).getFile()).text();
    });
    if (!/chosen:\s*\n\s*synth2_patch: 6\n/.test(text))
      fail.push(`the performance's page keeps its patch as ${JSON.stringify(text.match(/chosen[^]*?\n\s*\w+:.*\n/)?.[0] ?? text.slice(0, 600))}`);
    await page.reload();
    await page
      .locator('section[aria-label="Perform"] .part')
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => {});
    await page.locator('section[aria-label="Perform"]').getByRole('button', { name: 'Choose Channel 2' }).click();
    const keptPatch = page.locator('section[aria-label="Perform"]').getByLabel('Channel 2: patch', { exact: true });
    await keptPatch.waitFor({ timeout: 10000 }).catch(() => fail.push('the kept performance has no patch'));
    if ((await keptPatch.inputValue().catch(() => '')) !== '6') fail.push(`the kept patch reads ${await keptPatch.inputValue().catch(() => '')}`);
  }

  step('a score’s own controls on the Circuit Tracks’ Synth 2: a cells piece’s program and its cc74 moving, written to MIDI by cells, sent on its channel (decision 132)');
  {
    // (cells' midi-knobs, its lead's program=12 bank=1 cc74=&open cc71=.4, as cells writes its MIDI: its filter opening
    // over a bar and closing over the next, yggi/cells#1122)
    const { codeShifts, compileSource, pieceMidi, writeMidi } = await import('@yggi/cells');
    const text = [
      '&bar meter("4/4") step=110bpm',
      '&tune over=scale(minor, A) step=8n 0 2 4 7 4 2 0 ~',
      '&open ramp loop=cycle(&bar)/2 .2 .9',
      '&lead s=saw loop=A2 program=12 bank=1 cc74=&open cc71=.4',
      '&synth map=midi [&tune * &lead]',
    ].join('\n');
    const r = compileSource(text);
    const file = join(mkdtempSync(join(tmpdir(), 'knobs-')), 'midi-knobs.mid');
    writeFileSync(file, writeMidi(pieceMidi(r, codeShifts(r), r.off, 'midi knobs', { seconds: 8 }).smf));
    await page.goto(`http://localhost:${port}/#/import`);
    await page.locator('input[type=file][accept^=".mid"]').setInputFiles(file);
    await page
      .getByText(/^Imported/)
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => fail.push('the score was not imported'));
    await page.goto(`http://localhost:${port}/#/scores/scores/imported/midi-knobs`);
    const perform = page.locator('section[aria-label="Perform"]');
    await perform.waitFor({ timeout: 10000 }).catch(() => fail.push('the imported score has no Perform'));
    await unfold(perform);
    await chooseIn(perform, voiceOf(perform, 0), 'Synth 2');
    const started = await page.evaluate(() => window.__sent.length);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForTimeout(3000);
    const sent = (await page.evaluate((n) => window.__sent.slice(n), started)).filter((b) => (b[0] & 0xf0) === 0xb0 || (b[0] & 0xf0) === 0xc0);
    await page.locator('header.bar [aria-label="Playing"]').getByRole('button', { name: 'Stop' }).click();
    const program = sent.find((b) => (b[0] & 0xf0) === 0xc0);
    const cutoff = sent.filter((b) => b[0] === 0xb1 && b[1] === 74).map((b) => b[2]);
    console.log(`  (its own controls sent: program ${JSON.stringify(program)}, cc74 ${cutoff.length} times from ${Math.min(...cutoff)} to ${Math.max(...cutoff)})`);
    if (JSON.stringify(program) !== '[193,12]') fail.push(`the score's program sent as ${JSON.stringify(program)}, not [193,12]`);
    if (cutoff.length < 4 || new Set(cutoff).size < 5 || Math.max(...cutoff) < 100) fail.push(`the score's cc74 sent as ${JSON.stringify(cutoff)}`);
    if (!sent.some((b) => b[0] === 0xb1 && b[1] === 71 && b[2] === 51)) fail.push(`the score's cc71=.4 not sent as 51: ${JSON.stringify(sent.slice(0, 8))}`);
    if (sent.some((b) => (b[0] & 0x0f) !== 1 && (b[1] ?? 0) < 120))
      fail.push(`a score's control went out off channel 2: ${JSON.stringify(sent.filter((b) => (b[0] & 0x0f) !== 1).slice(0, 3))}`);
  }

  step('the same score played from halfway, picked on its roll: its program chased before its first note, half its notes sent (decision 143)');
  {
    const perform = page.locator('section[aria-label="Perform"]');
    await page
      .getByRole('button', { name: /its notes/ })
      .first()
      .click();
    const roll = page.locator('dialog .roll canvas').first();
    await roll.waitFor({ timeout: 5000 });
    const box = await roll.boundingBox();
    // (a tap away from a note: a row tried after another till one is empty there)
    for (let y = 0.02; y < 1 && !(await page.getByText(/^Plays from/).count()); y += 0.07) {
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * y);
      await page.waitForTimeout(150);
    }
    await page.keyboard.press('Escape');
    const said = await page
      .getByText(/^Plays from/)
      .first()
      .innerText()
      .catch(() => '');
    if (!/0:0[34]/.test(said)) fail.push(`the start picked halfway through its 8 s: "${said}"`);
    const started = await page.evaluate(() => window.__sent.length);
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForTimeout(5500);
    const sent = await page.evaluate((n) => window.__sent.slice(n), started);
    await page
      .locator('header.bar [aria-label="Playing"]')
      .getByRole('button', { name: 'Stop' })
      .click()
      .catch(() => {});
    const ons = sent.filter((b) => (b[0] & 0xf0) === 0x90 && b[2] > 0);
    const firstOn = sent.findIndex((b) => (b[0] & 0xf0) === 0x90 && b[2] > 0);
    const program = sent.findIndex((b) => b[0] === 0xc1 && b[1] === 12);
    console.log(`  (from ${said.replace(/\s+/g, ' ')}: ${ons.length} notes, its program at ${program}, its first note at ${firstOn})`);
    if (program < 0 || program > firstOn) fail.push(`the program not chased before the first note: at ${program}, the note at ${firstOn}`);
    if (ons.length < 8 || ons.length > 20) fail.push(`about half of its ~29 notes sent from halfway: ${ons.length}`);
  }

  step('a setup’s part, the Circuit Tracks through the seed’s arpeggio of the keys held into the saw bass: its notes heard through it, its chain checked (decisions 133 and 184)');
  {
    await page.evaluate(async () => {
      let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      dir = await dir.getDirectoryHandle('setups', { create: true });
      const w = await (await dir.getFileHandle('chain.md', { create: true })).createWritable();
      await w.write(
        [
          '---',
          'kind: setup',
          'title: Chain',
          'devices:',
          '  - "[[devices/circuit-tracks]]"',
          'parts:',
          '  - from: "[[devices/circuit-tracks]]"',
          '    chain:',
          '      events:',
          '        - "[[processors/seed/arpeggiator]]"',
          '      instrument:',
          '        to: "[[instruments/seed/saw-bass]]"',
          '---',
          '',
        ].join('\n'),
      );
      await w.close();
    });
    await page.goto(`http://localhost:${port}/#/setups/setups/chain`);
    await page.reload();
    await page
      .getByRole('button', { name: 'Run the app on it' })
      .first()
      .click({ timeout: 15000 })
      .catch(() => fail.push('the chain’s setup offers no run'));
    // the chains are its patch's, on Edit › Patch (decision 152)
    await page.evaluate(() => (location.hash = '#/setups/setups/chain/~cables/patch'));
    const into = page.locator('[data-chains]');
    await into.waitFor({ timeout: 10000 }).catch(() => fail.push('no chain into cells runs'));
    const words = (await into.textContent().catch(() => '')) ?? '';
    if (!/Circuit Tracks → Arpeggiator → Saw bass/.test(words)) fail.push(`the chain reads ${JSON.stringify(words)}`);
    // the computer's stage (decision 189, setups and stages step 3): the chain drawn as the stage's graph, source to
    // strip, each stage clear
    const computer = page.locator('[data-computer-stage] [data-stage-graph]');
    await computer
      .locator('[data-node]')
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push('the computer’s stage draws no graph'));
    const features = await computer
      .locator('[data-node][data-role]')
      .evaluateAll((all) =>
        all.map(
          (x) => `${x.getAttribute('data-role')} ${x.querySelector('strong')?.textContent?.trim()}${x.getAttribute('data-verdict') ? ` ${x.getAttribute('data-verdict')}` : ''}`,
        ),
      )
      .catch(() => []);
    if (features.join('|') !== 'controller Circuit Tracks|processor Arpeggiator|instrument Saw bass|mixer Mixer') fail.push(`the computer's stage: ${JSON.stringify(features)}`);
    // (and read across, a line for the part from its keys to its strip: the same graph, decision 207)
    const drawn = page.locator('[data-computer-stage]').getByRole('group', { name: 'How it is drawn' });
    await drawn.getByRole('button', { name: 'Grid' }).click();
    const across = await page
      .locator('[data-computer-stage] [data-stage-grid] [data-line="Circuit Tracks"] [data-node]')
      .evaluateAll((all) => all.map((x) => x.getAttribute('data-node')));
    if (across.length !== 4) fail.push(`the part's line on the grid goes through ${JSON.stringify(across)}`);
    await shot(page, '9a-chain-grid');
    await drawn.getByRole('button', { name: 'Net' }).click();
    await page.evaluate(() => window.__fakes.emit('circuit-tracks', [0x90, 60, 100]));
    await page.evaluate(() => window.__fakes.emit('circuit-tracks', [0x90, 64, 100]));
    const waited = await page
      .locator('[data-chain-waited]')
      .getAttribute('data-chain-waited', { timeout: 20000 })
      .catch(() => null);
    await page.evaluate(() => window.__fakes.emit('circuit-tracks', [0x80, 60, 0]));
    await page.evaluate(() => window.__fakes.emit('circuit-tracks', [0x80, 64, 0]));
    if (waited === null) fail.push(`the Circuit Tracks' keys were not heard through the chain: ${await page.locator('.warn').allTextContents()}`);
    else console.log(`  (the keys held through the arpeggio into the saw bass: heard ${Math.round(Number(waited) * 1000)} ms after a key is struck)`);
    await page.goto(`http://localhost:${port}/#/checks/setups/chain`);
    await page
      .getByText(/Circuit Tracks → Arpeggiator → Saw bass\./)
      .filter({ visible: true })
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push('the wire tier doesn’t follow the chain'));
    await shot(page, '9-chain');
    // the computer's Play page opens on the same row (decisions 196 and 214)
    await page.goto(`http://localhost:${port}/#/devices/computer/~control`);
    await page
      .locator('[data-computer-stage] [data-node="events-live:Circuit Tracks-0"]')
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push('the computer’s page does not open into its stage'));
    await shot(page, '9b-computer-chains');
  }

  step('this computer’s keys through cells’ arpeggiator into the Circuit Tracks: a processor of cells played out on a device, its notes planned by cells (decision 188)');
  {
    await page.evaluate(async () => {
      let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      dir = await dir.getDirectoryHandle('setups', { create: true });
      const w = await (await dir.getFileHandle('arpeggio-out.md', { create: true })).createWritable();
      await w.write(
        [
          '---',
          'kind: setup',
          'title: Arpeggio out',
          'devices:',
          '  - "[[devices/circuit-tracks]]"',
          'parts:',
          '  - from: computer',
          '    chain:',
          '      events:',
          '        - "[[processors/seed/arpeggiator]]"',
          '      instrument:',
          '        to: "[[devices/circuit-tracks]]"',
          '---',
          '',
        ].join('\n'),
      );
      await w.close();
    });
    await page.goto(`http://localhost:${port}/#/setups/setups/arpeggio-out`);
    await page.reload();
    await page
      .getByRole('button', { name: 'Run the app on it' })
      .first()
      .click({ timeout: 15000 })
      .catch(() => fail.push('the arpeggio’s setup offers no run'));
    await page.evaluate(() => (location.hash = '#/setups/setups/arpeggio-out/~cables/patch'));
    const running = page.locator('[data-chains]');
    await running.waitFor({ timeout: 10000 }).catch(() => fail.push('no chain through the arpeggiator runs'));
    const words = (await running.textContent().catch(() => '')) ?? '';
    if (!/keys → Arpeggiator → Circuit Tracks/.test(words)) fail.push(`the arpeggiator's chain reads ${JSON.stringify(words)}`);
    // the computer's stage meets the setup there (decision 189, setups and stages step 4): the Circuit Tracks' node links
    // to its place in the setup, and the wire into it is lit while the keys' notes pass to it
    const ctNode = page.locator('[data-computer-stage] [data-node="device-devices%2Fcircuit-tracks"]');
    const seam = await ctNode
      .locator('[data-seam]')
      .getAttribute('href', { timeout: 10000 })
      .catch(() => null);
    if (seam !== '#/setups/setups/arpeggio-out') fail.push(`the Circuit Tracks' node links into the setup at ${seam}`);
    const midiTab = page.getByRole('button', { name: /^MIDI/ }).first();
    if ((await midiTab.getAttribute('aria-pressed')) !== 'true') await midiTab.click();
    // (its piece read before a key: the plan made at the first)
    await page.waitForTimeout(1000);
    const before = await page.evaluate(() => window.__sent.length);
    const d = page.locator('#side-pane').getByRole('group', { name: "This computer's keys" }).getByRole('button', { name: 'D4', exact: true });
    await d.hover({ force: true });
    await page.mouse.down();
    await page.waitForTimeout(800);
    if (!(await page.locator('[data-computer-stage] g.wire[data-lit]').count())) fail.push('the wire into the Circuit Tracks is not lit as notes pass to it');
    await page.mouse.up();
    await page.waitForTimeout(400);
    const sent = await page.evaluate((n) => window.__fakes.log.slice(n).map(({ bytes, at }) => ({ b: [...bytes], at })), before);
    const ons = sent.filter(({ b }) => (b[0] & 0xf0) === 0x90 && b[2] > 0);
    const offs = sent.filter(({ b }) => (b[0] & 0xf0) === 0x80 || ((b[0] & 0xf0) === 0x90 && b[2] === 0)).length;
    // (D held: up over two octaves, D and the D above, an eighth of a second each at 120 bpm, each let go; nothing once let
    // go. Each is held to the step its time falls on: a page that stands still past the 80 ms sent ahead leaves out the
    // steps it slept through (keys-out.ts reads on from now), as a busy machine's may: two at most, the rest in time)
    const steps = ons.map(({ at }) => (at - ons[0].at) / 125);
    const inTurn = steps.every((k, i) => Math.abs(k - Math.round(k)) < 0.02 && (!i || Math.round(k) > Math.round(steps[i - 1])) && ons[i].b[1] === (Math.round(k) % 2 ? 74 : 62));
    const skipped = ons.length ? Math.round(steps.at(-1)) + 1 - ons.length : 0;
    if (ons.length < 4 || !inTurn || skipped > 2 || offs < ons.length)
      fail.push(`D4 through cells’ arpeggiator sent ${JSON.stringify(sent.map(({ b, at }) => [...b, Math.round(at - sent[0].at)]))}, not D and the D above in turn, each let go`);
    else
      console.log(
        `  (D4 held through cells’ arpeggiator: ${ons.length} notes out on Synth 1, ${ons.map(({ b }) => b[1]).join(' ')}${skipped ? `, ${skipped} left out as the page stood still` : ''})`,
      );
    const after = await page.evaluate(() => window.__sent.length);
    await page.waitForTimeout(400);
    if ((await page.evaluate(() => window.__sent.length)) !== after) fail.push('cells’ arpeggiator plays on into the Circuit Tracks once D4 is let go');
    await shot(page, '10b-arpeggiator-out');
  }

  step('this computer’s keys through an autochord of the person’s into the Circuit Tracks: a chain of processors run here, a key a seventh chord on Synth 1 (decision 183)');
  {
    await page.evaluate(async () => {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      // (the person's own autochord, run here: the seed brings cells' Chords in its place since seed 18)
      const procs = await root.getDirectoryHandle('processors', { create: true });
      const p = await (await procs.getFileHandle('autochord-c-major.md', { create: true })).createWritable();
      await p.write(
        [
          '---',
          'kind: processor',
          'title: Autochord, C major',
          'engine: autochord',
          'stream: events',
          'parameters:',
          '  key: C',
          '  scale: major',
          '  chord: seventh',
          '  voicing: close',
          '---',
          '',
        ].join('\n'),
      );
      await p.close();
      const dir = await root.getDirectoryHandle('setups', { create: true });
      const w = await (await dir.getFileHandle('chords.md', { create: true })).createWritable();
      await w.write(
        [
          '---',
          'kind: setup',
          'title: Chords',
          'devices:',
          '  - "[[devices/circuit-tracks]]"',
          'parts:',
          '  - from: computer',
          '    chain:',
          '      events:',
          '        - "[[processors/autochord-c-major]]"',
          '      instrument:',
          '        to: "[[devices/circuit-tracks]]"',
          '---',
          '',
        ].join('\n'),
      );
      await w.close();
    });
    await page.goto(`http://localhost:${port}/#/setups/setups/chords`);
    await page.reload();
    await page
      .getByRole('button', { name: 'Run the app on it' })
      .first()
      .click({ timeout: 15000 })
      .catch(() => fail.push('the chords’ setup offers no run'));
    await page.evaluate(() => (location.hash = '#/setups/setups/chords/~cables/patch'));
    const running = page.locator('[data-chains]');
    await running.waitFor({ timeout: 10000 }).catch(() => fail.push('no chain through the autochord runs'));
    const words = (await running.textContent().catch(() => '')) ?? '';
    if (!/keys → Autochord, C major → Circuit Tracks/.test(words)) fail.push(`the autochord's chain reads ${JSON.stringify(words)}`);
    const midiTab = page.getByRole('button', { name: /^MIDI/ }).first();
    if ((await midiTab.getAttribute('aria-pressed')) !== 'true') await midiTab.click();
    const before = await page.evaluate(() => window.__sent.length);
    const d = page.locator('#side-pane').getByRole('group', { name: "This computer's keys" }).getByRole('button', { name: 'D4', exact: true });
    await d.click({ force: true });
    await page.waitForTimeout(300);
    const sent = await page.evaluate((n) => window.__sent.slice(n), before);
    const ons = sent.filter((b) => b[0] === 0x90 && b[2] > 0).map((b) => b[1]);
    const offs = sent.filter((b) => b[0] === 0x80 || (b[0] === 0x90 && b[2] === 0)).map((b) => b[1]);
    // D in C major, a seventh: D F A C
    if (JSON.stringify(ons) !== '[62,65,69,72]' || JSON.stringify([...offs].sort()) !== '[62,65,69,72]')
      fail.push(`D4 through the autochord sent ${JSON.stringify(sent)}, not Dm7 on Synth 1 struck and let go`);
    else console.log('  (D4 through the autochord: D F A C on Synth 1, struck and let go)');
    await shot(page, '10-autochord');
  }

  step('an audition kept (decision 184, #350 step 8): Synth 2 over the bassline with drums kept in Chords, a play of its own and the keys among the setup’s parts');
  {
    await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks/~control/play`);
    const play = page.locator('section[aria-label="Play it"]');
    await play.waitFor({ timeout: 10000 });
    await play.getByRole('group', { name: 'Voice' }).getByRole('button', { name: 'Synth 2', exact: true }).click();
    await pickIn(play.getByRole('group', { name: 'Auto-play' }).getByLabel('Auto-play over'), 'Bassline');
    await play.getByRole('button', { name: 'Add drums' }).click();
    await play.getByRole('group', { name: 'Accompaniment' }).getByLabel('Accompaniment plays').waitFor({ timeout: 5000 });
    // its patch picked and a macro turned on its face, kept with it; the patch asked before it goes (decision 153)
    const knobs = page.locator('[data-node-face="synths/synth2"]');
    await knobs.getByLabel(/plays$/).selectOption({ label: '7' });
    await page.getByRole('dialog').getByText('Load without keeping').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Load', exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await knobs.getByRole('slider').first().focus();
    await page.keyboard.press('ArrowUp');
    await play.getByRole('group', { name: 'Keep this audition' }).getByRole('button', { name: 'Keep in Chords' }).click();
    await page.waitForURL(/#\/processors\/processors\/performances\//, { timeout: 15000 }).catch(() => fail.push(`the kept audition not opened: ${page.url()}`));
    const name = decodeURIComponent(new URL(page.url()).hash.replace(/^#\/processors\//, '').split('/~')[0]);
    const read = (path) =>
      page.evaluate(async (path) => {
        let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
        const at = path.split('/');
        for (const d of at.slice(0, -1)) dir = await dir.getDirectoryHandle(d);
        return (await (await dir.getFileHandle(`${at.at(-1)}.md`)).getFile()).text();
      }, path);
    const kept = await read(name).catch(() => '');
    for (const want of ['kind: layer', 'setup: "[[setups/chords]]"', 'from: computer', 'name: Keys', 'score: "[[scores/seed/', 'with-setup', 'chosen:', 'knobs:'])
      if (!kept.includes(want)) fail.push(`the kept audition lacks ${want}:\n${kept}`);
    let chords = '';
    for (let t = Date.now(); Date.now() - t < 10000 && !(chords = await read('setups/chords')).includes('name: Keys');) await page.waitForTimeout(200);
    if (!chords.includes('name: Keys') || !chords.includes('autochord-c-major')) fail.push(`Chords keeps its parts as ${chords}`);
    await shot(page, '11-audition-kept');
    // run on another setup, then on Chords again: the play kept in it starts
    await page.goto(`http://localhost:${port}/#/setups/setups/chain`);
    await page.getByRole('button', { name: 'Run the app on it' }).first().click({ timeout: 15000 });
    await page.goto(`http://localhost:${port}/#/setups/setups/chords`);
    await page.getByRole('button', { name: 'Run the app on it' }).first().click({ timeout: 15000 });
    const keptTitle = (await page.evaluate((n) => n, name)).split('/').at(-1);
    await page
      .locator('header.bar [aria-label="Playing"]')
      .waitFor({ timeout: 30000 })
      .catch(async () => fail.push(`running Chords started no play (${keptTitle}): ${await page.locator('.warn, .toast').allTextContents()}`));
    await shot(page, '11b-setup-plays');
    await page
      .locator('header.bar [aria-label="Playing"]')
      .getByRole('button', { name: 'Stop' })
      .click()
      .catch(() => {});
  }

  step('a setup’s live stage (decision 185 step 8): Chords’ keys a lane, another processor put on it and kept on the setup, an event part added and taken off');
  {
    await page.goto(`http://localhost:${port}/#/setups/setups/chords/~cables/patch`);
    const read = (path) =>
      page.evaluate(async (path) => {
        let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
        const at = path.split('/');
        for (const d of at.slice(0, -1)) dir = await dir.getDirectoryHandle(d);
        return (await (await dir.getFileHandle(`${at.at(-1)}.md`)).getFile()).text();
      }, path);
    const stage = page.locator('section[aria-label="What it plays live"]');
    const keys = stage.locator('[data-live-part="Keys"]');
    await keys.waitFor({ timeout: 15000 }).catch(() => fail.push('Chords’ keys are no lane on its live stage'));
    if (!(await stage.locator('[data-live-part] [data-event]').count())) fail.push('no live lane shows the autochord the patch goes through');
    if (await stage.getByRole('group', { name: 'Transport' }).count()) fail.push('a setup’s live stage has a transport');
    await pickIn(keys.getByLabel('Keys: through a processor'), 'Arpeggiator');
    let chords = '';
    for (let t = Date.now(); Date.now() - t < 10000 && !(chords = await read('setups/chords')).includes('processors/seed/arpeggiator');) await page.waitForTimeout(200);
    if (!chords.includes('processors/seed/arpeggiator')) fail.push(`the arpeggio put on the keys’ lane not kept on Chords:\n${chords}`);
    const lanes = await stage.locator('[data-live-part]').count();
    await pickIn(stage.getByLabel('Add a part'), 'This computer’s keys');
    const added = stage.locator('[data-live-part]').nth(lanes);
    await added.waitFor({ timeout: 5000 }).catch(() => fail.push('an event part added has no lane'));
    await shot(page, '12-setup-stage');
    const named = await added.getAttribute('data-live-part');
    await stage.getByRole('button', { name: `Take ${named} off`, exact: true }).click();
    if ((await stage.locator('[data-live-part]').count()) !== lanes) fail.push('the event part still there after it was taken off');
  }

  step('the Arpeggiator used in a play that exists (decision 190 step 5): a slot it fits chosen, the play kept with it there and opened');
  {
    await page.goto(`http://localhost:${port}/#/processors/processors/seed/arpeggiator`);
    const use = page.getByRole('group', { name: 'Use in play' });
    await use.waitFor({ timeout: 15000 }).catch(() => fail.push('the Arpeggiator’s page offers no Use in play'));
    const plays = await rowsOf(use.getByLabel('Use in play'));
    if (plays.length < 1) fail.push('no play to use the Arpeggiator in');
    else await pickKey(use.getByLabel('Use in play'), plays[0].key);
    const where = use.getByLabel(/^Where in /);
    await where.waitFor({ timeout: 10000 }).catch(() => fail.push('a play chosen offers no slot'));
    const slots = await where.locator('option').allTextContents();
    if (!slots.some((x) => /^Every part/.test(x))) fail.push(`a processor of events is not offered every part: ${slots.join(', ')}`);
    await where.selectOption({ index: slots.findIndex((x) => /’s events$/.test(x)) });
    await use.getByRole('button', { name: 'Put it there and open the play' }).click();
    await page.waitForURL((u) => !String(u).includes('arpeggiator'), { timeout: 10000 }).catch(() => fail.push(`the play is not opened: ${page.url()}`));
    await page
      .locator('section[aria-label="Perform"] .card[data-event="processors/seed/arpeggiator"]')
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => fail.push('the play opened has no Arpeggiator on its stage'));
    await shot(page, '13-used-in-play');
  }

  step('a processor’s controls put on the front panel (decision 190 step 6): drawn there and not on its card, numbered as slots, kept with the play');
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/band-a-minor`);
    const perform = page.locator('section[aria-label="Perform"]');
    await pickIn(perform.getByLabel('Channel 1: through a processor'), 'Arpeggiator');
    const toggle = perform.getByRole('button', { name: 'Arpeggiator on the front panel' });
    await toggle.click();
    const panel = perform.locator('section[aria-label="Front panel"]');
    const module = panel.getByRole('group', { name: 'Arpeggiator', exact: true });
    await module.waitFor({ timeout: 10000 }).catch(() => fail.push('the Arpeggiator toggled is not on the front panel'));
    const slots = async () => panel.locator('[data-slot-number]').evaluateAll((all) => all.map((e) => `${e.getAttribute('data-slot-number')} ${e.getAttribute('aria-label')}`));
    let numbered = [];
    for (let t = Date.now(); Date.now() - t < 10000 && !(numbered = await slots()).length;) await page.waitForTimeout(200);
    if (!numbered[0]?.startsWith('1 Arpeggiator on Channel 1: ')) fail.push(`the front panel's slots: ${numbered.join(' | ')}`);
    await shot(page, '14-front-panel');
    // its light (cell-ui's PanelModule `lit`): lit while Channel 1's notes pass through it, dark once stopped
    await perform.getByRole('button', { name: 'Play', exact: true }).first().click();
    await module
      .locator('[data-lit]')
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push('the Arpeggiator on the front panel never lights as the band plays'));
    await perform.getByRole('button', { name: 'Stop', exact: true }).first().click();
    await module
      .locator('[data-lit]')
      .waitFor({ state: 'detached', timeout: 5000 })
      .catch(() => fail.push('the front panel’s light stays lit once stopped'));
    // kept as a play, the toggle written on its stage (`panel: true`, format 11) and read back as the play opens
    await perform.getByLabel('The performance’s title').or(perform.getByLabel("The performance's title")).fill('Band on the panel');
    await perform.getByRole('button', { name: 'Keep this performance' }).click();
    await page.waitForURL(/#\/processors\/processors\/performances\/band-on-the-panel/, { timeout: 10000 }).catch(() => fail.push(`the play not opened: ${page.url()}`));
    const text = await page.evaluate(async () => {
      let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      for (const d of ['processors', 'performances']) dir = await dir.getDirectoryHandle(d);
      return (await (await dir.getFileHandle('band-on-the-panel.md')).getFile()).text();
    });
    if (!/page: "\[\[processors\/seed\/arpeggiator\]\]"\n(\s+values:[^]*?)?\s+panel: true/.test(text)) fail.push(`the play keeps no panel toggle:\n${text}`);
    await module.waitFor({ timeout: 15000 }).catch(() => fail.push('the play opened has no Arpeggiator on its front panel'));
    if ((await perform.getByRole('button', { name: 'Arpeggiator on the front panel' }).getAttribute('aria-pressed')) !== 'true')
      fail.push('its toggle is not on in the play opened');
    await module.getByRole('button', { name: 'Take Arpeggiator off the panel' }).click();
    await module.waitFor({ state: 'detached', timeout: 10000 }).catch(() => fail.push('the Arpeggiator taken off stays on the front panel'));
  }

  step(
    'the play’s one "+" (decision 191): beside the lens, scoped to the play, a word finding every kind, each row saying where it goes, a query as chips, a place chosen by Tab, what was picked ranked first next time',
  );
  {
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/band-a-minor`);
    const perform = page.locator('section[aria-label="Perform"]');
    const plus = perform.getByRole('button', { name: 'Add to the play' });
    await plus.waitFor({ timeout: 15000 }).catch(() => fail.push('the play has no "+" beside its lens'));
    await plus.click();
    const dialog = pickWindow(plus);
    if ((await dialog.locator('[data-scope]').getAttribute('data-scope')) !== 'play') fail.push('the play’s "+" is not scoped to the play');
    const field = dialog.getByRole('combobox');
    await field.fill('echo');
    const echo = dialog.locator('li[role="option"][data-key="audio:processors/seed/tape-echo"]');
    await echo.waitFor({ timeout: 5000 }).catch(() => fail.push('the tape echo not found for "echo"'));
    const goes =
      (await echo
        .locator('.to')
        .textContent()
        .catch(() => '')) ?? '';
    if (!/→ .*Audio/.test(goes)) fail.push(`the tape echo's row says no place it goes: ${goes}`);
    // a query after the words: its condition a chip, the library's own syntax (decision 035)
    await field.fill('where tags has "arpeggiator"');
    await dialog
      .locator('.chip.query')
      .first()
      .waitFor({ timeout: 5000 })
      .catch(() => fail.push('a query typed shows no chip'));
    await field.fill('arpeggiator');
    const arp = dialog.locator('li[role="option"][data-key="events:processors/seed/arpeggiator"]');
    await arp.waitFor({ timeout: 5000 }).catch(() => fail.push('the Arpeggiator not found in the play’s "+"'));
    await shot(page, '15-pick-play');
    // Tab chooses its place: the second, then Enter puts it there
    const places = await dialog.getByRole('radiogroup', { name: 'Where it goes' }).getByRole('radio').count();
    if (places < 2) fail.push(`the Arpeggiator may go to ${places} place(s) only`);
    await field.press('ArrowDown');
    await field.press('ArrowUp');
    await field.press('Tab');
    const second = await dialog.getByRole('radiogroup', { name: 'Where it goes' }).locator('label').nth(1).textContent();
    await field.press('Enter');
    await dialog.waitFor({ state: 'detached', timeout: 5000 }).catch(() => fail.push('the window stays open after Enter'));
    const part = (second ?? '').split(' › ')[0]?.trim() ?? '';
    const chain =
      part === 'Every part' ? perform.getByRole('group', { name: 'The play’s own processors of events' }) : perform.getByRole('group', { name: `${part}’s processors of events` });
    await chain
      .locator('[data-event="processors/seed/arpeggiator"]')
      .first()
      .waitFor({ timeout: 5000 })
      .catch(() => fail.push(`the Arpeggiator not put in ${second}`));
    const uses = await page.evaluate(() => localStorage.getItem('cell-universe.pick.uses') ?? '');
    if (!uses.includes('events:processors/seed/arpeggiator')) fail.push(`the pick not remembered: ${uses}`);
    // next time it is suggested first for a part's events
    await perform.getByLabel(part === 'Every part' ? 'Channel 2: through a processor' : 'Every part: through a processor').click();
    const field2 = pickWindow(plus).getByRole('combobox');
    const first = await pickWindow(plus).locator('li[role="option"]').first().getAttribute('data-key');
    if (first !== 'events:processors/seed/arpeggiator') fail.push(`what was picked last is not first next time: ${first}`);
    await field2.press('Escape');
  }

  step('Ctrl K on the pick window (decision 191 step 5): going to a page first, its places in the play open after it, Tab to one');
  {
    const perform = page.locator('section[aria-label="Perform"]');
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog', { name: 'Go to, or add to the play' });
    await dialog.waitFor({ timeout: 5000 }).catch(() => fail.push('Ctrl K on a score does not open the window to go to or add to the play'));
    const field = dialog.getByRole('combobox');
    await field.fill('tape echo');
    const echo = dialog.locator('li[role="option"][data-key="audio:processors/seed/tape-echo"]');
    await echo.waitFor({ timeout: 5000 }).catch(() => fail.push('Ctrl K finds no tape echo'));
    const places = dialog.getByRole('radiogroup', { name: 'Where it goes' }).locator('label');
    const first = ((await places.first().textContent()) ?? '').trim();
    if (!/Go to it/.test(first)) fail.push(`Ctrl K's first place is not going to it: ${first}`);
    if ((await places.count()) < 2) fail.push('Ctrl K offers the tape echo no place in the play open');
    await field.press('Tab');
    await field.press('Enter');
    await dialog.waitFor({ state: 'detached', timeout: 5000 }).catch(() => fail.push('Ctrl K stays open after Enter'));
    await perform
      .locator('[data-audio="processors/seed/tape-echo"]')
      .first()
      .waitFor({ timeout: 5000 })
      .catch(() => fail.push('the tape echo not added to the play by Ctrl K'));
    // and going to a page, its first place
    await page.keyboard.press('Control+k');
    await field.fill('Bassline');
    const bassline = dialog.locator('li[role="option"][data-key="score:scores/seed/bassline-octaves"]');
    await bassline.waitFor({ timeout: 5000 }).catch(() => fail.push('Ctrl K finds no bassline'));
    await bassline.click();
    await page.waitForURL(/#\/scores\/scores\/seed\/bassline-octaves/, { timeout: 5000 }).catch(() => fail.push('Ctrl K does not go to the bassline'));
  }

  step('open changes (decision 201): every page’s in one list from the bar, one reverted alone, a page closed listed as it was after a reload');
  {
    const at = 'scores/seed/chords-am-f-c-g';
    await page.goto(`http://localhost:${port}/#/scores/${at}`);
    const perform = page.locator('section[aria-label="Perform"]');
    const tempo = perform
      .getByRole('slider', { name: 'Tempo' })
      .or(perform.locator('label.slide', { hasText: 'Tempo' }).getByRole('slider'))
      .first();
    await tempo.fill('1.2');
    await perform
      .getByRole('slider', { name: 'Swing' })
      .or(perform.locator('label.slide', { hasText: 'Swing' }).getByRole('slider'))
      .first()
      .fill('0.6');
    const chip = page.locator('header.bar button.open-changes');
    await chip.waitFor({ timeout: 5000 }).catch(() => fail.push('no open changes in the bar after a tempo moved'));
    await chip.click();
    const pane = page.getByRole('complementary', { name: 'Open changes pane' });
    const group = pane.locator(`[data-group="${at}#its stage"]`);
    await group.waitFor({ timeout: 5000 }).catch(() => fail.push('the open changes list no group for the chords’ stage'));
    const said = await group.locator('li').allInnerTexts();
    if (!said.some((t) => /Its tempo/.test(t)) || !said.some((t) => /Its swing/.test(t))) fail.push(`the chords’ open changes: ${said.join(' | ')}`);
    // (a change left open on a page closed since is listed too, not picked)
    for (const box = pane.locator('li input[type=checkbox]:checked').first(); await box.count();) await box.uncheck();
    await group.getByRole('checkbox', { name: 'Its tempo' }).check();
    await pane.getByRole('button', { name: /^Revert/ }).click();
    await page.waitForTimeout(300);
    if ((await tempo.inputValue()) !== '1') fail.push(`the tempo reverted alone reads ${await tempo.inputValue()}`);
    const left = await group.locator('li').allInnerTexts();
    if (left.some((t) => /Its tempo/.test(t)) || !left.some((t) => /Its swing/.test(t))) fail.push(`after the tempo reverted alone: ${left.join(' | ')}`);
    await shot(page, '15-open-changes');
    await pane.getByRole('button', { name: 'Close the open changes' }).click();
    // (another page, the app opened anew: the swing still open, listed from this browser till its page opens)
    await page.goto(`http://localhost:${port}/#/scores/scores/seed/bassline-octaves`);
    await page.reload();
    await chip.click();
    const closed = pane.locator(`[data-group="${at}#its stage"]`);
    await closed.waitFor({ timeout: 10000 }).catch(() => fail.push('the chords’ open swing is not listed after a reload'));
    if (!(await closed.getByRole('button', { name: 'Open it' }).count())) fail.push('a closed page’s changes are not offered to be opened');
    await closed.getByRole('button', { name: 'Open it' }).click();
    await page.waitForURL(new RegExp(at), { timeout: 5000 }).catch(() => fail.push('Open it goes nowhere'));
    await page.keyboard.press('Escape');
    // (the tree's ▶ plays it as saved, step 3: on its own voices, its swing left open on its page left out)
    const row = page.locator('.pane.tree').getByRole('button', { name: 'Play Chords', exact: true }).first();
    if (!/Play as saved: what is open/.test((await row.getAttribute('title').catch(() => '')) ?? ''))
      fail.push(`the tree's ▶ says: ${await row.getAttribute('title').catch(() => '')}`);
    await row.click();
    await page
      .locator('header.bar')
      .getByText(/Chords, as saved/)
      .first()
      .waitFor({ timeout: 30000 })
      .catch(() => fail.push('the tree’s ▶ does not play the chords as saved'));
    // (and said on the current setup's stage while it plays, a tree of its own, no stage of it open: #466 item 1)
    await page.evaluate(() => (location.hash = '#/setups/now/~cables/patch'));
    const saved = page.locator(`[data-computer-stage] [data-stage-now="${at}#saved"]`);
    await saved.waitFor({ timeout: 10000 }).catch(() => fail.push('the tree’s ▶ is not said on the current setup’s stage'));
    if (!(await page.locator('[data-computer-stage] [data-stage-graph] [data-node="score"]').count())) fail.push('the current setup’s stage draws no tree for the chords as saved');
    await shot(page, '15b-tree-play-now');
    await page.locator('header.bar [aria-label="Playing"]').getByRole('button', { name: 'Stop' }).click();
    // (the current setup's stage, step 4: what plays now beside its live parts, a tree of its own, its page closed)
    await page.goto(`http://localhost:${port}/#/scores/${at}`);
    await page.locator('section[aria-label="Perform"]').getByRole('button', { name: 'Play', exact: true }).click();
    await page
      .locator('header.bar [aria-label="Playing"]')
      .waitFor({ timeout: 30000 })
      .catch(() => fail.push('the chords not played from their stage'));
    await page.evaluate(() => (location.hash = '#/setups/now/~cables/patch'));
    const now = page.locator('[data-computer-stage]');
    await now
      .locator('[data-stage-now]')
      .waitFor({ timeout: 10000 })
      .catch(async () =>
        fail.push(
          `the current setup’s stage does not say what plays now: ${await page.evaluate(async () => {
            const m = await import('/src/app/stage-now.svelte.ts');
            const p = await import('/src/app/playback.svelte.ts');
            const s = await import('/src/app/setups.svelte.ts');
            return JSON.stringify({ now: p.playback.now?.key, said: m.stagesNow.playing?.key, loaded: s.setups.loaded });
          })}`,
        ),
      );
    if (!(await now.locator('[data-stage-graph] [data-node="score"]').count())) fail.push('the current setup’s stage draws no tree for the chords playing');
    await shot(page, '16-stage-now');
    await page
      .locator('header.bar [aria-label="Playing"] button[aria-label="Stop"]')
      .click({ timeout: 5000 })
      .catch(() => {});
  }

  step('open changes kept as a layer (decision 201 step 5): a setup of them, loaded, the stage heard under it, its page left as saved');
  {
    const at = 'scores/seed/chords-am-f-c-g';
    await page.goto(`http://localhost:${port}/#/scores/${at}`);
    const perform = page.locator('section[aria-label="Perform"]');
    const swing = perform
      .getByRole('slider', { name: 'Swing' })
      .or(perform.locator('label.slide', { hasText: 'Swing' }).getByRole('slider'))
      .first();
    await swing.fill('0.6');
    const chip = page.locator('header.bar button.open-changes');
    await chip.click();
    const pane = page.getByRole('complementary', { name: 'Open changes pane' });
    await pane
      .locator(`[data-group="${at}#its stage"]`)
      .waitFor({ timeout: 5000 })
      .catch(() => fail.push('the chords’ swing is not open'));
    await pane.getByRole('combobox', { name: 'Save to' }).selectOption('#setup');
    await pane.getByRole('textbox', { name: 'Its title' }).fill('Swung');
    await pane.getByRole('button', { name: /^Save/ }).click();
    await perform
      .locator('[data-layered]')
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push('the chords’ stage does not say it is heard under the layer'));
    if ((await swing.inputValue()) !== '0.6') fail.push(`under the layer the swing reads ${await swing.inputValue()}`);
    if (await pane.locator(`[data-group="${at}#its stage"]`).count()) fail.push('the swing kept as a layer is still open');
    await pane
      .getByRole('button', { name: 'Close the open changes' })
      .click()
      .catch(() => {});
    const kept = await page.evaluate(async (at) => {
      const s = await import('/src/app/setups.svelte.ts');
      const l = await import('/src/app/session.svelte.ts');
      const p = l.session.library?.pages.get(at);
      return { loaded: s.setups.loaded, changes: s.setups.layered(), swing: p?.meta?.swing };
    }, at);
    if (kept.loaded !== 'setups/swung' || !kept.changes.some((c) => c.page === at && c.path === 'swing' && c.value === 0.6))
      fail.push(`the layer as loaded: ${JSON.stringify(kept)}`);
    await page.evaluate(() => (location.hash = '#/setups/setups/swung'));
    const block = page.locator('section[aria-label="What it changes"]');
    await block
      .locator('[data-layer-change]', { hasText: 'swing' })
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push('the layer’s page does not list its change'));
    if (!(await block.getByRole('button', { name: /^Play .* under Swung$/ }).count())) fail.push('the layer’s page offers no Play of the chords under it');
    // (read from its pages, no stage of it opened: after a reload too, #466 item 3)
    for (const after of ['', ' after a reload']) {
      if (after) await page.reload();
      await block
        .locator('[data-need]')
        .first()
        .waitFor({ timeout: 10000 })
        .catch(() => {});
      const needs = await block.locator('[data-need]').allInnerTexts();
      if (!needs.some((t) => /Circuit Tracks plugged in/.test(t))) fail.push(`what the chords under the layer need${after}: ${needs.join(' | ') || 'nothing said'}`);
    }
    await shot(page, '17-layer');
  }
} finally {
  await browser.close();
  process.kill(-vite.pid);
  // (what failed before a step threw, said too: a throw hides the rest)
  if (fail.length) console.error(fail.join('\n'));
}
if (fail.length) process.exit(1);
console.log('ok');
