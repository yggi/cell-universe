// protocell's bare pins on one page end to end (decision 195), run by hand, not by verify: it needs Chromium and takes
// about 20 s. A fake protocell (its model, two of its pins pressed) is added; its pins are shown as they stand, asked for
// only while the page is seen; one is given another note, its pressure a knob (a route set and kept), another channel (its
// route with it), one is learned and one learning stopped, the pins sent to USB, and a channel given an instrument of its
// own, whose knobs are then the ones offered; all of it on a phone. SHOTS=<dir> keeps pictures.
//   node tools/microcell/pins-e2e.mjs      (starts Vite on a free port, and stops it)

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
const sysex = (page, cmd) => page.evaluate((c) => window.__sent.filter((m) => m[0] === 0xf0 && m[1] === 0x7d && m[4] === c), cmd);
/** The control changes sent since the `from`th message, as [port, status, number, value]. */
const changes = (page, from) => page.evaluate((n) => window.__fakes.log.slice(n).flatMap((l) => ((l.bytes[0] & 0xf0) === 0xb0 ? [[l.to, ...l.bytes]] : [])), from);
const sentSoFar = (page) => page.evaluate(() => window.__fakes.log.length);

try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [{ driver: 'microcell-protocell', options: { pressed: { 0: 0.25, 2: 0.7 }, near: { 5: 0.4 }, patience: 12 } }]);
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/protocell/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 30000 });
  await page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click();
  await page.waitForTimeout(1000);
  expect((await sysex(page, 0x36)).length === 0, 'its pins not asked for before their page is shown');

  step('its pins as they stand');
  await page.goto(`http://localhost:${port}/#/devices/devices/protocell/~edit/controls/microcell-pins`);
  const pins = page.getByRole('region', { name: 'Pins', exact: true });
  await pins.waitFor({ timeout: 10000 });
  const row = (n) => pins.getByRole('row').filter({ hasText: new RegExp(`^\\s*${n}\\b`) });
  await row(9).getByText('touch', { exact: true }).waitFor({ timeout: 10000 });
  await row(8).getByText('not yet').waitFor();
  expect((await row(9).getByRole('meter').getAttribute('aria-valuenow')) === '70', 'pin 9 as far as it is pressed');
  expect((await row(9).getByRole('meter').getAttribute('aria-valuetext')) === 'pressed', 'said to be pressed');
  expect((await row(12).getByRole('meter').getAttribute('aria-valuetext')) === 'near', 'a hand near pin 12');
  const asked = (await sysex(page, 0x36)).length;
  await page.waitForTimeout(1000);
  const more = (await sysex(page, 0x36)).length - asked;
  expect(more >= 5 && more <= 20, `asked for some ten times a second: ${more}`);

  step('followed on when the library is read again, as a sync does');
  await page.evaluate(async () => (await import('/src/app/session.svelte.ts')).session.reload());
  await page.waitForTimeout(500);
  const before = (await sysex(page, 0x36)).length;
  await page.waitForTimeout(1000);
  const since = (await sysex(page, 0x36)).length - before;
  expect(since >= 5, `still asked for some ten times a second: ${since}`);
  expect((await pins.getByText(/^Not read/).count()) === 0, 'and nothing said to be unread');

  step('one given another note, and its pressure a knob: a route set and kept');
  await row(9).click();
  const side = pins.getByRole('complementary', { name: 'Pin 9' });
  await side
    .getByLabel('What pressure moves')
    .getByRole('option', { name: /bright, of/ })
    .waitFor({ state: 'attached', timeout: 10000 });
  let from = await sentSoFar(page);
  await side.getByLabel('Its note').selectOption('64');
  await row(9).getByText('E4').waitFor();
  const note = await changes(page, from);
  expect(note.length === 4 && note.every(([to]) => to === 'protocell Config'), `its note by one NRPN on the configuration port: ${JSON.stringify(note)}`);
  await side.getByLabel('What pressure moves').selectOption({ label: 'bright, of ensemble_keys' });
  await row(9).getByText('bright').waitFor({ timeout: 5000 });
  let routes = await sysex(page, 0x32);
  expect(routes.length === 1 && routes[0][5] === 0 && routes[0][6] === 2 && routes[0][9] === 70, `pin 9's pressure to CC 70: ${JSON.stringify(routes)}`);
  expect((await sysex(page, 0x34)).length === 1, 'and kept');
  await shot(page, '1-pins');

  step('moved to another channel, its route with it');
  await side.getByLabel('Its channel').selectOption('3');
  await page.waitForTimeout(600);
  routes = await sysex(page, 0x32);
  expect(routes.length === 2 && routes[1][5] === 0 && routes[1][10] === 3, `its route on channel 3: ${JSON.stringify(routes.at(-1))}`);

  step('a channel given an instrument of its own, whose knobs are then the ones offered');
  await page.goto(`http://localhost:${port}/#/devices/devices/protocell/~control/play/voices`);
  await page.getByRole('group', { name: 'How it is drawn' }).getByRole('button', { name: 'Net' }).click();
  const inside = page.locator('[data-stage-graph]');
  await inside.getByRole('button', { name: /more, as Channel 1$/ }).click();
  await inside.locator('[data-node="channels"] [data-row="ch3"] .row').click();
  const plays = page.locator('[data-node-face="channels/ch3"]').locator('select').first();
  await plays.waitFor({ timeout: 5000 });
  await plays.selectOption({ label: 'synthlead' });
  await page.waitForTimeout(500);
  await page.goto(`http://localhost:${port}/#/devices/devices/protocell/~edit/controls/microcell-pins`);
  await row(9).click();
  await side.getByLabel('What pressure moves').getByRole('option', { name: 'bright, of synthlead' }).waitFor({ state: 'attached', timeout: 6000 });

  step('one learned, and a learning stopped');
  await row(12).click();
  const other = pins.getByRole('complementary');
  await other.getByRole('button', { name: 'Learn it' }).click();
  await other.getByText('Learning pin 12').waitFor({ timeout: 5000 });
  await other.getByText('felt', { exact: true }).waitFor({ timeout: 10000 });
  await shot(page, '2-learning');
  await other.getByText('Found: let go of it.').waitFor({ timeout: 10000 });
  await row(12).getByText('touch', { exact: true }).waitFor();
  await row(13).click();
  await other.getByRole('button', { name: 'Learn it' }).click();
  await other.getByText('Learning pin 13').waitFor({ timeout: 5000 });
  await other.getByRole('button', { name: 'Stop' }).click();
  await other.getByText('Stopped: it stays as it was.').waitFor({ timeout: 5000 });

  step('all of them learned, untouched: one is held, so they stay; stopped');
  await pins.getByRole('button', { name: 'Learn all, untouched' }).click();
  await pins.getByText('Hands off every pin').waitFor({ timeout: 5000 });
  await shot(page, '2-learn-all');
  await pins.getByText(/^Something moved meanwhile/).waitFor({ timeout: 10000 });
  await pins.getByRole('button', { name: 'Learn all, untouched' }).click();
  await pins.getByText('Hands off every pin').waitFor({ timeout: 5000 });
  await pins.getByRole('button', { name: 'Stop' }).click();
  await pins.getByText('Stopped: they stay as they were.').waitFor({ timeout: 5000 });

  step('a pin on the drums’ channel plays the kit’s; sent to USB, notes');
  await other.getByLabel('Its channel').selectOption('10');
  await other.getByLabel('Its drum').waitFor({ timeout: 6000 });
  await other.getByLabel('Its drum').selectOption('2');
  await shot(page, '3-drums');
  await pins.getByRole('button', { name: 'USB MIDI' }).click();
  await other.getByLabel('Its note').waitFor({ timeout: 5000 });

  step('its pressure off the knob again');
  await row(9).click();
  await side.getByLabel('What pressure moves').selectOption('');
  await page.waitForTimeout(500);
  routes = await sysex(page, 0x32);
  expect(routes.at(-1)[6] === 0x7f, `its route taken off: ${JSON.stringify(routes.at(-1))}`);

  step('its Stage (decision 196): the channels with an instrument of their own, as it holds them');
  await page.goto(`http://localhost:${port}/#/devices/devices/protocell/~control`);
  await page.getByRole('group', { name: 'How it is drawn' }).getByRole('button', { name: 'Net' }).click();
  const flow = page.locator('[data-stage-graph]');
  await flow.locator('[data-node="voices"] [data-row="ch3"]').waitFor({ timeout: 10000 });
  const parts = await flow.locator('[data-node="voices"] [data-row]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-row')));
  expect(parts.join() === 'ch1,ch3,ch10', `channels 1, 3 and 10 its parts, as set above: ${parts.join()}`);
  expect(!(await flow.locator('.unread').count()) && !/by CC 7/.test(await flow.innerText()), 'each level read from its own control (decision 199)');
  expect(!(await flow.locator('.ships[title*="ships"]').count()), 'read from it, not assumed');
  await shot(page, '3-flow');

  step('its levels in its remote control, a tab of their own, one turned down');
  await page.goto(`http://localhost:${port}/#/devices/devices/protocell/~control/remote`);
  await page.getByText('protocell · every control').click();
  await page.getByRole('tab', { name: 'Levels' }).click({ timeout: 5000 });
  const level = page.getByRole('slider', { name: 'Channel 3', exact: true });
  await level.focus();
  from = await sentSoFar(page);
  await page.keyboard.press('Home');
  await page.waitForTimeout(300);
  const turned = await changes(page, from);
  expect(turned.some(([, , n, v]) => n === 98 && v === 2) && turned.some(([, , n, v]) => n === 99 && v === 1), `channel 3's level by its NRPN, 130: ${JSON.stringify(turned)}`);
  await shot(page, '3-levels');

  step('no longer asked for once left');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.waitForTimeout(500);
  const left = (await sysex(page, 0x36)).length;
  await page.waitForTimeout(700);
  expect((await sysex(page, 0x36)).length === left, 'its pins not asked for off their page');

  step('on a phone');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`http://localhost:${port}/#/devices/devices/protocell/~edit/controls/microcell-pins`);
  await row(9).waitFor({ timeout: 10000 });
  await page.waitForTimeout(1000);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(wide <= 0, `no wider than the phone: ${wide} px over`);
  await shot(page, '4-phone');
} catch (e) {
  fail.push(e instanceof Error ? e.message : String(e));
  for (const c of browser.contexts()) for (const p of c.pages()) await shot(p, 'failed');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.map((f) => `✗ ${f}`).join('\n'));
  process.exit(1);
}
console.log('✓ protocell’s pins shown as they stand, set, learned, routed and given channels');
