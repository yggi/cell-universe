// An instrument of cells sent to protocell end to end (decision 192, cell-universe#334), run by hand, not by verify: it
// needs Chromium and takes about 30 s. A fake protocell (its model, held to microcell's own receiver by the transcript its
// tests share, losing every seventh part as a wire might) is added; a seed instrument is sent from its page: asked for,
// cored, encoded, sent to the first empty slot, chosen as its program, and its own knobs drawn on the device's page and
// turned by NRPN on its configuration port. Another put in its place from the device's page, what the slot held kept in
// the library first, undone from the toast; erased; and a protocell that reads another version of cells refused with the reason,
// nothing sent. SHOTS=<dir> keeps pictures.
//   node tools/microcell/slots-e2e.mjs      (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
const INSTRUMENT = 'instruments/seed/saw-bass';
/** The first program protocell keeps an instrument in, past its firmware's own: from its manifest as kept, which grows with it. */
const FIRST = JSON.parse(JSON.parse(readFileSync('src/core/devices/microcell/manifests.json', 'utf8')).manifests.protocell.text).cells.first;

/** A page with a fake protocell added, as `options` make it. */
async function withProtocell(options) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  page.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [{ driver: 'microcell-protocell', options }]);
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/protocell/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 30000 });
  await page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click();
  await page.waitForTimeout(1500);
  // the seed's instruments, from the palette
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.keyboard.press('Enter');
  await page
    .getByText(/seed.* added|Added/i)
    .first()
    .waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  return page;
}
/** The commands of the slots' protocol sent so far (74 begin, 75 data, 77 end, 7B erase). */
const sent = (page, cmd) => page.evaluate((c) => window.__sent.filter((m) => m[0] === 0xf0 && m[1] === 0x7d && m[4] === c).length, cmd);
const send = async (page) => {
  await page.goto(`http://localhost:${port}/#/instruments/${INSTRUMENT}`);
  await page.getByText('Saw bass').first().waitFor({ timeout: 10000 });
  await page
    .getByRole('button', { name: /Send to a device/ })
    .first()
    .click();
};

try {
  const page = await withProtocell({ dropPiece: 7, building: 3 });
  const panel = page.getByRole('region', { name: 'Instruments' });

  step('sent from its page: asked, its slot said, kept as its first free program and playing');
  await send(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByText(`kept there as program ${FIRST}, an empty slot`).waitFor({ timeout: 10000 });
  await shot(page, '1-asked');
  expect((await sent(page, 0x74)) === 0, 'nothing written before the person says so');
  const at = Date.now();
  await dialog.getByRole('button', { name: 'Send' }).click();
  await page.getByText(`Saw bass is program ${FIRST} of protocell, and plays now`).first().waitFor({ timeout: 15000 });
  console.log(`  ${Date.now() - at} ms`);
  const chosen = await page.evaluate(() => window.__fakes.log.filter((l) => (l.bytes[0] & 0xf0) === 0xc0).map((l) => [l.to, l.bytes]));
  expect(JSON.stringify(chosen) === JSON.stringify([['protocell Config', [0xc0, FIRST]]]), `chosen as program ${FIRST} on its configuration port: ${JSON.stringify(chosen)}`);

  step('its own knobs on the device’s page, turned by NRPN on its configuration port');
  await page.goto(`http://localhost:${port}/#/devices/devices/protocell/~control`);
  const face = page.locator('[data-node-face="voices/ch1"]');
  const knob = face.getByRole('slider').first();
  await knob.waitFor({ timeout: 5000 });
  await page.waitForTimeout(500);
  await shot(page, '2-play');
  const plays = face.locator('select').first();
  expect((await plays.inputValue()) === 'Saw bass', `its first channel’s instrument the one chosen: ${await plays.inputValue()}`);
  const from = await page.evaluate(() => window.__fakes.log.length);
  await knob.focus();
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(200);
  const turned = await page.evaluate(
    (n) =>
      window.__fakes.log
        .slice(n)
        .filter((l) => (l.bytes[0] & 0xf0) === 0xb0)
        .map((l) => [l.to, l.bytes]),
    from,
  );
  expect(
    turned.length === 4 && turned.every(([to]) => to === 'protocell Config') && turned[0][1][2] === 2 && turned[1][1][2] === 16,
    `the first knob set by NRPN 0x110: ${JSON.stringify(turned)}`,
  );

  step('what it holds beside what the library has for it: another in its place, what it held kept first; undone');
  await page.goto(`http://localhost:${port}/#/devices/devices/protocell/~edit/voices/microcell-slots`);
  const row = (name) => panel.getByRole('row').filter({ has: page.getByRole('button', { name, exact: true }) });
  await row('Saw bass').getByText('channel 1', { exact: true }).waitFor({ timeout: 10000 });
  const library = page.getByRole('region', { name: 'To load' });
  await library.getByRole('row').filter({ hasText: 'Saw bass' }).getByText(`on it, slot ${FIRST}`).waitFor({ timeout: 10000 });
  // (said once cells has encoded it, and every button is off for a moment while the device is read)
  const kit = library.getByRole('row').filter({ hasText: 'Sample kit' });
  await kit
    .getByText(/^\s*no: /)
    .waitFor({ timeout: 15000 })
    .catch(() => {});
  expect(await kit.getByText(/^\s*no: /).isVisible(), 'why it can’t play one said');
  expect(await library.getByRole('button', { name: 'Load Sample kit' }).isDisabled(), 'one it can’t play not offered');
  await shot(page, '2-voices');
  await panel.getByRole('button', { name: 'Replace Saw bass' }).click();
  await dialog.getByText('Soft pad', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Next' }).click();
  await dialog.getByText(/in place of “Saw bass”, which is read back and kept/).waitFor({ timeout: 10000 });
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await page.getByText(`Soft pad is program ${FIRST} of protocell`).first().waitFor({ timeout: 15000 });
  await shot(page, '3-replaced');
  const kept = await page.evaluate(async () => {
    const names = [];
    const walk = async (dir, at) => {
      for await (const [n, h] of dir.entries()) h.kind === 'directory' ? await walk(h, `${at}${n}/`) : names.push(at + n);
    };
    await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('library'), '');
    return names.filter((n) => /\.celb$/.test(n));
  });
  expect(kept.length === 1, `the bytecode it held kept in the library: ${kept}`);
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await row('Saw bass').waitFor({ timeout: 10000 });

  step('loaded from the library’s side, to an empty slot; undone');
  await library.getByRole('button', { name: 'Load Soft pad' }).click();
  await dialog.getByText(/an empty slot/).waitFor({ timeout: 10000 });
  await dialog.getByRole('button', { name: 'Send' }).click();
  await row('Soft pad').getByText('channel 1', { exact: true }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await row('Soft pad').waitFor({ state: 'detached', timeout: 15000 });

  step('a built-in one chosen, then the slot erased');
  await panel.getByRole('button', { name: 'clarinet' }).click();
  await row('clarinet').getByText('channel 1', { exact: true }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(300);
  await panel.getByRole('button', { name: 'Erase Saw bass' }).click();
  await dialog.getByRole('button', { name: 'Erase' }).click();
  await panel.getByText(/Its slots are empty/).waitFor({ timeout: 10000 });

  step('a protocell on another version of cells: refused with the reason, nothing sent');
  {
    const text = JSON.parse(readFileSync(new URL('../../src/core/devices/microcell/manifests.json', import.meta.url), 'utf8')).manifests.protocell.text;
    const other = await withProtocell({ manifest: text.replace(/"dictionary":"[0-9a-f]+"/, '"dictionary":"12345678"') });
    await send(other);
    await other
      .getByText(/its firmware reads another version of cells/)
      .first()
      .waitFor({ timeout: 10000 });
    expect((await sent(other, 0x74)) === 0, 'nothing sent to it');
  }
  step('on a phone');
  {
    const phone = await withProtocell({});
    await phone.setViewportSize({ width: 390, height: 800 });
    await phone.goto(`http://localhost:${port}/#/devices/devices/protocell/~edit/voices/microcell-slots`);
    await phone.getByRole('region', { name: 'Instruments' }).getByText('clarinet').waitFor({ timeout: 10000 });
    const wide = await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(wide <= 0, `no wider than the phone: ${wide} px over`);
    await shot(phone, '4-phone');
  }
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
console.log('✓ an instrument of cells sent to protocell, played, its knobs turned, replaced, undone and erased, and one refused');
