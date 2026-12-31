// A device's pages as text end to end (decision 221), run by hand, not by verify: it needs Chromium and takes about 30 s.
// A fake Circuit Tracks is added: its Play page its graph, the face pressed on it and its keys, each a block; its text
// opened, a block added and the page drawn with it before it is kept, kept as a note below the device's page and drawn
// again from it after a reload; one block's `of` that names nothing said; its first text back, the note gone; its Voices
// beside each other, its Manage in cards; and a block on another page naming the device. SHOTS=<dir> keeps pictures.
//   node tools/tier-text/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeDevices } from '../fakes/devices.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const expect = (ok, what) => (ok ? console.log(`ok ${what}`) : fail.push(what));
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [{ driver: 'circuit-tracks' }]);
  const shot = async (name) => {
    if (!process.env.SHOTS) return;
    for (let k = 0; k < 6; k++)
      await page
        .locator('li.toast button')
        .last()
        .click({ timeout: 150 })
        .catch(() => {});
    await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  };
  const to = async (hash) => {
    await page.evaluate((h) => (location.hash = h), hash);
    await page.waitForTimeout(700);
  };
  const file = (path) =>
    page.evaluate(async (p) => {
      let at = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      const parts = p.split('/');
      try {
        for (const d of parts.slice(0, -1)) at = await at.getDirectoryHandle(d);
        return await (await (await at.getFileHandle(parts.at(-1))).getFile()).text();
      } catch {
        return null;
      }
    }, path);

  step('the Circuit Tracks added, its Play page');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click({ timeout: 40000 });
  await page.waitForTimeout(1000);
  const ME = '#/devices/devices/circuit-tracks';
  await to(`${ME}/~control`);
  const inside = page.getByRole('region', { name: 'Its inside' });
  await inside.waitFor({ timeout: 15000 });
  const face = page.locator('[data-node-face]');
  await face.waitFor({ timeout: 5000 });
  expect((await inside.locator('[data-node-face]').count()) === 0, 'the face pressed is a block of its own');
  expect((await face.count()) === 1, 'one face');
  await shot('play');

  step('its text opened, a block added, the page drawn with it');
  await page
    .getByRole('button', { name: /^(More|⋯)/ })
    .first()
    .click();
  await page.getByRole('menuitem', { name: 'Edit this page' }).click();
  const text = page.getByRole('textbox', { name: 'Its blocks' });
  await text.waitFor();
  const first = await text.inputValue();
  expect(/```graph\nof: inside\n```/.test(first) && /```face\nof: chosen\n```/.test(first) && /```keys\n```/.test(first), `its blocks: ${JSON.stringify(first)}`);
  await text.press('Control+End');
  await page.getByRole('combobox', { name: 'Add a block' }).selectOption({ label: 'names of programs' });
  await page
    .getByRole('region', { name: /^Programs/ })
    .or(page.getByRole('heading', { name: /^Programs/ }))
    .first()
    .waitFor({ timeout: 5000 });
  expect((await file('devices/circuit-tracks/play.md')) === null, 'nothing kept yet');
  await text.fill((await text.inputValue()).replace('of: inside', 'of: inside\nas: rack'));
  await page.waitForTimeout(500);
  expect((await inside.getByRole('button', { name: 'Rack', pressed: true }).count()) === 1, 'its graph a rack, as its text says');
  await text.fill((await text.inputValue()).replace('as: rack', 'as: net'));
  await shot('editing');

  step('kept as a note below the device, drawn again after a reload');
  await text.press('Control+s');
  await page.waitForTimeout(900);
  const kept = await file('devices/circuit-tracks/play.md');
  expect(!!kept && /title: Play of Circuit Tracks/.test(kept) && !/^kind:/m.test(kept) && /as: net/.test(kept) && /of: programs/.test(kept), `the note: ${JSON.stringify(kept)}`);
  await page.reload();
  await inside.waitFor({ timeout: 20000 });
  expect((await inside.getByRole('button', { name: 'Net', pressed: true }).count()) === 1, 'its graph a net, as its text says');
  expect(
    await page
      .getByRole('heading', { name: /^Programs/ })
      .first()
      .isVisible(),
    'its programs on its Play page',
  );

  step('a block of nothing said, and its first text back');
  await page
    .getByRole('button', { name: /^(More|⋯)/ })
    .first()
    .click();
  await page.getByRole('menuitem', { name: 'Edit this page' }).click();
  await text.fill('```face\nof: nowhere\n```\n\n```block\nof: nothing\n```\n');
  await page.waitForTimeout(400);
  expect((await page.getByText('has no nowhere inside').count()) === 1, 'a face of no place said');
  expect((await page.getByText('has no block nothing').count()) === 1, 'a block of no thing said');
  await page.getByRole('button', { name: 'Revert', exact: true }).first().click();
  await page.getByRole('button', { name: 'As it was first' }).click();
  await page.waitForTimeout(900);
  expect((await file('devices/circuit-tracks/play.md')) === null, 'the note gone');
  expect((await text.inputValue()).trim() === first.trim(), 'its text as it was first');
  await page.getByRole('button', { name: 'Done' }).click();

  step('its Voices beside each other, its controls, its Manage in cards');
  await to(`${ME}/~edit/voices`);
  expect(await page.getByRole('region', { name: 'For it' }).isVisible(), 'what is for it');
  await shot('voices');
  await to(`${ME}/~edit/controls`);
  expect(await page.getByText('Mapped here').isVisible(), 'what is mapped');
  await shot('controls');
  await to(`${ME}/~manage`);
  expect(await page.getByText('Delete its page').isVisible(), 'its page to delete');
  await shot('manage');

  step('a block of it on a page of the person’s');
  await page.evaluate(async () => {
    const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const dir = await lib.getDirectoryHandle('notes', { create: true });
    const w = await (await dir.getFileHandle('gig.md', { create: true })).createWritable();
    await w.write('---\ntitle: Gig\ntags: []\n---\nThe synths tonight.\n\n```face\ndevice: [[devices/circuit-tracks]]\nof: synth1\n```\n\n```keys\n```\n');
    await w.close();
    const { session } = await import('/src/app/session.svelte.ts');
    await session.reload();
  });
  await to('#/data/notes/gig');
  expect(await face.first().isVisible(), 'Synth 1’s face on the gig’s page');
  expect((await page.getByText('It stands on no device’s page').count()) === 1, 'keys of no device said');
  await shot('gig');
} catch (e) {
  fail.push(e.message);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`FAILED:\n${fail.join('\n')}`);
  process.exit(1);
}
console.log('all well');
