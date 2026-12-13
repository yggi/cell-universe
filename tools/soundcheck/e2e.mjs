// A soundcheck end to end (decision 097), run by hand, not by verify: it needs Chromium and takes about 30 s. The fakes
// are the setups e2e's (tools/fakes/devices.mjs): the Circuit Tracks' model on Web MIDI and a "Scarlett 2i2 USB" whose
// input sounds each note the Circuit Tracks sounds, here at its pitch 20 cents sharp and at −26 dBFS, while it is held.
// Both added, a setup saved with a route from the Circuit Tracks to the Scarlett; its Soundcheck plays Synth 1 over four
// notes, finds them quiet and sharp, and keeps them as recordings and a crate. SHOTS=<dir> keeps pictures.
//   node tools/soundcheck/e2e.mjs        (starts Vite on a free port, and stops it)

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
const shot = async (page, name) => {
  if (!process.env.SHOTS) return;
  await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true });
  const graph = page.locator('.graph').first();
  if (await graph.count()) await graph.screenshot({ path: `${process.env.SHOTS}/${name}-graph.png` });
};
const expect = (ok, what) => ok || fail.push(what);
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  // the Circuit Tracks' model and a Scarlett hearing it while their cable is in, each note at its pitch 20 cents sharp at −26 dBFS (decision 112)
  await page.addInitScript(fakeDevices, [{ driver: 'circuit-tracks' }, { ...SCARLETT, tone: { pitch: true, cents: 20, level: 0.05 } }]);

  step('the devices view: the Circuit Tracks on MIDI and the Scarlett on audio, both added');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.locator('article.cell-ui-fold.fresh').filter({ hasText: 'Circuit Tracks' }).first().waitFor({ timeout: 30000 });
  await page.locator('article.cell-ui-fold.fresh').filter({ hasText: 'Circuit Tracks' }).getByRole('button', { name: /^Add/ }).click();
  await page.waitForTimeout(800);
  // the Scarlett, which no driver of its own claims, is this computer's: kept from its Edit › Audio (decision 167)
  await page.goto(`http://localhost:${port}/#/devices/computer/~edit/audio`);
  await page.getByRole('list', { name: 'Its interfaces' }).getByRole('listitem').filter({ hasText: 'Scarlett 2i2 USB' }).getByRole('button', { name: 'Keep a page' }).click();
  await page.waitForTimeout(800);

  step('a setup saved, a route from the Circuit Tracks to the Scarlett declared');
  await page.goto(`http://localhost:${port}/#/setups`);
  await page.locator('form.save input').waitFor({ timeout: 10000 });
  await page.locator('form.save input').fill('Studio');
  await page.getByRole('button', { name: 'Save as a setup' }).click();
  await page.waitForURL(/#\/setups\/setups\/studio/, { timeout: 10000 });
  // on the page's Edit › Routes (decision 152), its input one of the Scarlett's free jacks
  await page.evaluate(() => (location.hash = '#/setups/setups/studio/~routes'));
  await page.locator('form.add select[aria-label="Route from"]').selectOption({ label: 'Circuit Tracks' });
  await page.locator('form.add select[aria-label="Route to"]').selectOption({ label: 'Scarlett 2i2 USB' });
  await page.getByRole('button', { name: 'Add a route' }).click();
  await page.locator('[data-wire="audio:cable:devices/circuit-tracks>computer:outputs.audio.out>devices/scarlett-2i2-usb#inputs.audio.in"]').waitFor({ timeout: 10000 });

  step("the setup's Soundcheck: Synth 1, heard on the Scarlett as routed");
  await page.getByRole('button', { name: 'Soundcheck…' }).first().click();
  await page.waitForURL(/#\/soundcheck\/setups\/studio/, { timeout: 10000 });
  const voice = page.getByLabel('Voice');
  await voice.waitFor({ timeout: 10000 });
  const voices = await voice.locator('option').allInnerTexts();
  expect(
    voices.some((v) => v.includes('Synth 1')),
    `the Circuit Tracks' voices offered: ${voices.join(' | ')}`,
  );
  await voice.selectOption({ label: voices.find((v) => v.includes('Synth 1')) });
  await page.getByLabel('From').fill('C3');
  await page.getByLabel('to', { exact: true }).fill('C4');
  await page.getByLabel('every').fill('4');
  await page.getByLabel('Held').fill('400');
  await page.getByLabel('Ring').fill('100');
  const heard = await page.getByLabel('Heard on').locator('option').first().innerText();
  expect(heard.includes('as routed: Scarlett 2i2 USB'), `heard as routed: ${heard}`);
  await shot(page, '1-plan');

  step('four notes played and measured');
  // Play and Keep its steps (decision 158), the plan a line above them
  const steps = page.getByRole('group', { name: 'Its steps' });
  expect(/4 notes/.test(await steps.innerText()), `four notes to play: ${await steps.innerText()}`);
  await steps.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByText('What it found').waitFor({ timeout: 20000 });
  const rows = await page.locator('tbody tr').allInnerTexts();
  expect(!rows.some((r) => r.includes('Nothing heard')), `every note heard, none taking the last one's ring for its silence:\n${rows.join('\n')}`);
  expect(rows.length === 4, `four rows: ${rows.length}`);
  expect(rows[0].startsWith('C3'), `the first C3: ${rows[0]}`);
  const sent = await page.evaluate(() => window.__sent.filter((b) => (b[0] & 0xf0) === 0x90 && b[2] > 0).map((b) => b[1]));
  expect(JSON.stringify(sent.slice(-4)) === '[48,52,56,60]', `the notes sent: ${sent.join(',')}`);
  const says = await page.locator('ul.says li').allInnerTexts();
  expect(
    says.some((s) => s.includes('turn up about')),
    `quiet, turn up: ${says.join(' | ')}`,
  );
  expect(
    says.some((s) => s.includes('sharp on average')),
    `20 cents sharp on average: ${says.join(' | ')}`,
  );
  const cents = await page.locator('tbody tr td:nth-child(4)').allInnerTexts();
  expect(
    cents.every((c) => Math.abs(Number(c) - 20) <= 3),
    `each about +20 cents: ${cents.join(', ')}`,
  );
  await shot(page, '2-found');

  step('kept as recordings and a crate');
  await steps.getByRole('button', { name: 'Keep', exact: true }).click();
  await page.waitForFunction(() => /Kept \d+ notes?/.test(document.body.innerText), null, { timeout: 10000 });
  const kept = /Kept (\d+) notes?/.exec(await page.locator('body').innerText())[1];
  expect(kept === '4', `four notes kept: ${kept}, of\n${rows.join('\n')}`);
  const files = await page.evaluate(async () => {
    const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const list = async (dir, at) => {
      const out = [];
      for await (const [name, h] of dir.entries()) out.push(...(h.kind === 'directory' ? await list(h, `${at}${name}/`) : [`${at}${name}`]));
      return out;
    };
    return list(lib, '');
  });
  const sampled = files.filter((f) => f.startsWith('recordings/sampled/'));
  expect(sampled.filter((f) => f.endsWith('.wav')).length === 4 && sampled.filter((f) => f.endsWith('.md')).length === 4, `four recordings: ${sampled.join(', ')}`);
  expect(
    files.some((f) => f.startsWith('crates/') && f.includes('synth-1')),
    `a crate of them: ${files.filter((f) => f.startsWith('crates/')).join(', ')}`,
  );
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`✗ ${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('✓ soundcheck end to end');
