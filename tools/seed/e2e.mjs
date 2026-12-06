// The seed and its tools end to end (decision 048), run by hand, not by verify: it needs Chromium and takes about 30 s.
// The seed is added from the palette and its crate opened; a recording and a score of it open; the arpeggiator's page
// runs it over the chords, and its result is saved as a score; then a fake Circuit Tracks (tools/circuit-tracks/
// fake-device.mjs) is added, and its Synth 2 auditioned over the bassline and the arpeggio: notes on Synth 2's channel.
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
    .getByRole('img', { name: 'Piano roll' })
    .waitFor({ timeout: 10000 })
    .catch(() => fail.push('the bassline draws no roll'));
  await shot(page, '3-bassline');

  step('the arpeggiator over the chords, saved as a score');
  await page.goto(`http://localhost:${port}/#/processors/processors/seed/arpeggiator-up`);
  await page
    .getByRole('img', { name: 'Piano roll' })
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
  await audition.getByRole('radio', { name: 'Synth 2' }).click();
  for (const name of ['Bassline', 'Arpeggio']) {
    const before = await page.evaluate(() => window.__sent.length);
    await audition.getByRole('button', { name, exact: true }).click();
    await page.waitForTimeout(700);
    const sent = await page.evaluate((n) => window.__sent.slice(n), before);
    const ons = sent.filter((b) => (b[0] & 0xf0) === 0x90);
    if (!ons.length || !ons.every((b) => (b[0] & 0x0f) === 1)) fail.push(`${name}: expected notes on channel 2, saw ${JSON.stringify(sent.slice(0, 6))}`);
    await shot(page, `6-audition-${name.toLowerCase()}`);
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
