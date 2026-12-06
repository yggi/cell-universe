// The seed and its tools end to end (decision 049), run by hand, not by verify: it needs Chromium and takes about 30 s.
// The seed is added from the palette and its crate opened; a recording and a score of it open; the arpeggiator's page
// runs it over the chords, and its result is saved as a score; the arpeggio written in cells runs over them in cells' worker (decision 058); then a fake Circuit Tracks (tools/circuit-tracks/
// fake-device.mjs) is added, and its Synth 2 auditioned over the bassline and the arpeggio: notes on Synth 2's channel.
// Before that, the bassline's page heard through cells' bass with no synth offered, and cells' bass and kit (decision 052): the bassline and a drum score rendered through each in cells' worker,
// and a buffer of sound started.
// SHOTS=<dir> keeps pictures.
//   node tools/seed/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeCircuit } from '../circuit-tracks/fake-device.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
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
  await page.addInitScript(() => {
    window.__buffers = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      if (this.buffer && this.buffer.duration > 1) window.__buffers++;
      return start.apply(this, a);
    };
  });

  step('the seed added from the palette');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page
    .getByText('Kick', { exact: true })
    .first()
    .waitFor({ timeout: 30000 })
    .catch(() => fail.push('the seed’s crate does not list the kick'));
  await shot(page, '1-crate');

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
    // a score's own page heard through cells' instruments, and no synth offered with no Circuit Tracks connected (decision 052)
    const section = page.locator('section.audition');
    await section.waitFor({ timeout: 10000 }).catch(() => fail.push('the bassline’s page has no audition'));
    const through = await section.getByRole('radio').allTextContents();
    if (!through.includes('Bass (cells)') || through.some((t) => /Synth/.test(t))) fail.push(`the bassline is offered through ${JSON.stringify(through)}`);
    await section.getByRole('radio', { name: 'Bass (cells)' }).click();
    const before = await page.evaluate(() => window.__buffers);
    await section.getByRole('button', { name: 'Bassline', exact: true }).click();
    await page.waitForFunction((n) => window.__buffers > n, before, { timeout: 30000 }).catch(() => fail.push('the bassline’s page: not heard through cells’ bass'));
    await section.getByRole('button', { name: 'Bassline', exact: true }).click(); // stop
  }

  step('the arpeggiator over the chords, saved as a score');
  await page.goto(`http://localhost:${port}/#/processors/processors/seed/arpeggiator-up`);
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
  await page.getByRole('button', { name: 'Save as a score' }).click();
  await page.waitForURL(/#\/scores\/scores\/arpeggio-over-chords/, { timeout: 10000 }).catch(() => fail.push(`the result not opened as a score: ${page.url()}`));
  await shot(page, '5-saved');

  step('the arpeggio written in cells over the chords, run in cells’ worker');
  await page.goto(`http://localhost:${port}/#/processors/processors/seed/arpeggio-in-cells`);
  await page
    .locator('section.processor .roll')
    .first()
    .waitFor({ timeout: 15000 })
    .catch(() => fail.push('the cells arpeggio’s result draws no roll'));
  const warned = await page
    .locator('section.processor .warn')
    .textContent({ timeout: 500 })
    .catch(() => '');
  if (warned) fail.push(`the cells arpeggio said: ${warned}`);
  const inCells = await page
    .locator('section.processor')
    .getByText(/\d+ notes/)
    .first()
    .textContent()
    .catch(() => '');
  if (!/\b(1[0-9]{2}|[4-9][0-9]) notes/.test(inCells ?? '')) fail.push(`the cells arpeggio gave few notes: ${inCells}`);
  await shot(page, '5b-arpeggio-in-cells');

  step('cells’ bass and kit auditioned');
  for (const [name, play] of [
    ['bass', 'Bassline'],
    ['gm-kit', 'Drums, a breakbeat'],
  ]) {
    await page.goto(`http://localhost:${port}/#/instruments/instruments/seed/${name}`);
    const section = page.locator('section.audition');
    await section.waitFor({ timeout: 10000 }).catch(() => fail.push(`${name}: no audition`));
    const before = await page.evaluate(() => window.__buffers);
    await section.getByRole('button', { name: play, exact: true }).click();
    await page
      .waitForFunction((n) => window.__buffers > n, before, { timeout: 30000 })
      .catch(async () =>
        fail.push(
          `${name}: ${play} not heard through cells ${await section
            .locator('.warn')
            .textContent()
            .catch(() => '')}`,
        ),
      );
    await shot(page, `6-cells-${name}`);
    await section.getByRole('button', { name: play, exact: true }).click(); // stop
  }

  step('a Circuit Tracks added, Synth 2 auditioned');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/Circuit Tracks/)
    .first()
    .waitFor({ timeout: 30000 });
  const add = page.getByRole('button', { name: /^Add/ }).first();
  if (await add.isVisible().catch(() => false)) await add.click();
  await page.waitForTimeout(1500);
  await page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks`);
  const audition = page.locator('section.audition');
  await audition.waitFor({ timeout: 10000 });
  const through = await audition.getByRole('radio').allTextContents();
  if (!through.includes('Synth 1') || !through.includes('Pad (cells)')) fail.push(`the Circuit Tracks’ audition is offered through ${JSON.stringify(through)}`);
  await audition.getByRole('radio', { name: 'Synth 2', exact: true }).click();
  for (const name of ['Bassline', 'Arpeggio']) {
    const before = await page.evaluate(() => window.__sent.length);
    await audition.getByRole('button', { name, exact: true }).click();
    await page.waitForTimeout(700);
    const sent = await page.evaluate((n) => window.__sent.slice(n), before);
    const ons = sent.filter((b) => (b[0] & 0xf0) === 0x90);
    if (!ons.length || !ons.every((b) => (b[0] & 0x0f) === 1)) fail.push(`${name}: expected notes on channel 2, saw ${JSON.stringify(sent.slice(0, 6))}`);
    await shot(page, `7-audition-${name.toLowerCase()}`);
    await audition.getByRole('button', { name, exact: true }).click(); // stop
  }
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
