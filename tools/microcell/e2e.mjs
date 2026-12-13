// A microcell device's firmware installed from here end to end (decision 161, cell-universe#180), run by hand, not by
// verify: it needs Chromium and takes about 30 s. A fake ChipCell (its model, which takes an update as its receiver
// does, losing every ninth chunk as a wire might) is added; microcell's Pages are served as its CI publishes them, a
// release signed with microcell's development key for two boards, the second's signature broken. Looked up, the
// broken one is refused before a byte goes to the device; the good one is asked for, fetched, checked, kept under
// firmware/, the device read, sent over its configuration port a window at a time and resent from where it stood, and,
// booted, confirmed: its page then says it runs 0.2.0.
// SHOTS=<dir> keeps pictures.
//   node tools/microcell/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fakeDevices } from '../fakes/devices.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const PAGES = 'https://yggi.github.io/microcell/firmware/';
const key = createPrivateKey(readFileSync(new URL('./dev-signing-key.pem', import.meta.url), 'utf8').replace(/^#.*\n/gm, ''));

/** An app image as far as its app description: its version and project where an ESP32's are. */
function image(version, size = 5000) {
  const b = Buffer.alloc(size, 0).map((_, i) => (i * 37 + 11) & 0xff);
  b[0] = 0xe9;
  b.writeUInt32LE(0xabcd5432, 32);
  b.fill(0, 48, 112);
  b.write(version, 48, 'ascii');
  b.write('chipcell', 80, 'ascii');
  return b;
}
const app = image('0.2.0');
const sha = createHash('sha256').update(app).digest('hex');
const signature = sign('sha256', app, { key, dsaEncoding: 'ieee-p1363' }).toString('hex');
const broken = signature.slice(0, -2) + (signature.endsWith('00') ? '01' : '00');
const target = (board, sig) => ({
  device: 'chipcell',
  name: 'ChipCell',
  model: 2,
  board,
  chip: 'esp32s3',
  files: [
    {
      role: 'app',
      path: `chipcell/${board}/app.bin`,
      asset: `chipcell-${board}-app.bin`,
      offset: 65536,
      size: app.length,
      sha256: sha,
      signature: { key: 'dev', ecdsa_p256: sig },
    },
  ],
});
const served = {
  'index.json': {
    schema: 1,
    family: 'microcell',
    latest: null,
    releases: [],
    next: { version: '0.2.0', date: '2026-12-13T12:00:00Z', commit: 'ec1680f0', path: 'next/release.json' },
  },
  'next/release.json': {
    schema: 1,
    family: 'microcell',
    version: '0.2.0',
    channel: 'next',
    commit: 'ec1680f0',
    date: '2026-12-13T12:00:00Z',
    targets: [target('s3-devkitc', signature), target('s3-supermini', broken)],
  },
};

const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const cors = { 'access-control-allow-origin': '*' };
  await context.route(`${PAGES}**`, (r) => {
    const path = r.request().url().slice(PAGES.length);
    if (path in served) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(served[path]) });
    if (/^next\/chipcell\/s3-(devkitc|supermini)\/app\.bin$/.test(path)) return r.fulfill({ status: 200, contentType: 'application/octet-stream', headers: cors, body: app });
    return r.fulfill({ status: 404, headers: cors, body: '' });
  });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [{ driver: 'microcell-chipcell', options: { version: '0.1.0', drop: 9 } }]);
  const pageText = (name) =>
    page.evaluate(async (n) => {
      const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
      return (await (await dir.getFileHandle(`${n}.md`)).getFile()).text();
    }, name);
  const updatesSent = () => page.evaluate(() => window.__sent.filter((m) => m[0] === 0xf0 && m[1] === 0x7d && m[4] >= 0x40 && m[4] <= 0x48).map((m) => m[4]));

  step('ChipCell found and added');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/ChipCell/)
    .first()
    .waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: /^Add/ }).first().click();
  await page.waitForTimeout(1500);
  const name = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
    for await (const [n] of dir.entries()) if (n.endsWith('.md')) return n.slice(0, -3);
  });

  step('read: it runs 0.1.0');
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~manage`);
  await page.getByRole('button', { name: /^Read/ }).first().click();
  const firmware = page.locator('section.firmware');
  await firmware.getByText('microcell-chipcell@0.1.0').first().waitFor({ timeout: 10000 });

  step('its releases looked up: main’s latest build, for two boards');
  await firmware.getByText('from here, once you say so').waitFor({ timeout: 10000 });
  await firmware.getByLabel('main’s latest build too').check();
  await firmware.getByRole('button', { name: 'Look for releases' }).click();
  const offers = firmware.locator('ul.offers li');
  await offers.first().waitFor({ timeout: 10000 });
  expect((await offers.count()) === 2, `two builds offered, got ${await offers.count()}`);
  await shot(page, '1-offers');

  step('the broken signature refused before anything is sent');
  await offers.filter({ hasText: 's3-supermini' }).getByRole('button', { name: 'Install…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Install' }).click();
  await page
    .getByText(/its signature does not verify/)
    .first()
    .waitFor({ timeout: 10000 });
  expect((await updatesSent()).length === 0, 'nothing of an update sent for the broken one');

  step('the good one asked for, kept, sent, booted and confirmed');
  await offers.filter({ hasText: 's3-devkitc' }).getByRole('button', { name: 'Install…' }).click();
  const dialog = page.getByRole('dialog');
  expect(await dialog.getByText(/Only for the s3-devkitc board/).isVisible(), 'the board said');
  expect(await dialog.getByText(/goes back to what it runs now \(0\.1\.0\)/).isVisible(), 'the way back said');
  await shot(page, '2-asked');
  await dialog.getByRole('button', { name: 'Install' }).click();
  let text = '';
  for (let i = 0; i < 120 && !/\nfirmware: microcell-chipcell@0\.2\.0\n/.test(text); i++) text = await page.waitForTimeout(250).then(() => pageText(name));
  expect(/\nfirmware: microcell-chipcell@0\.2\.0\n/.test(text), `it runs 0.2.0, read: ${(/firmware: .*/.exec(text) ?? ['none'])[0]}`);
  const said = await page
    .getByText(/runs 0\.2\.0, kept/)
    .first()
    .waitFor({ timeout: 10000 })
    .then(
      () => true,
      () => false,
    );
  expect(
    said,
    `said it runs 0.2.0, kept: ${await page
      .locator('body')
      .innerText()
      .then((t) => t.slice(0, 600))}`,
  );
  const sent = await updatesSent();
  const count = (c) => sent.filter((x) => x === c).length;
  const chunks = Math.ceil(app.length / 98);
  expect(count(0x40) === 1 && count(0x43) === 1 && count(0x45) === 1, `begin, end and confirm once each: ${JSON.stringify([count(0x40), count(0x43), count(0x45)])}`);
  expect(count(0x41) > chunks, `chunks lost sent again: ${count(0x41)} sent for ${chunks}`);
  expect(count(0x46) >= 2, 'its status asked before and after');
  const kept = await page
    .evaluate(async () => {
      let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      for (const p of ['firmware', 'microcell-chipcell', 'microcell-chipcell']) d = await d.getDirectoryHandle(p);
      const names = [];
      for await (const [n] of d.entries()) names.push(n);
      return names;
    })
    .catch(() => []);
  expect(kept.includes('0-2-0.md'), `the build kept under firmware/: ${JSON.stringify(kept)}`);
  await shot(page, '3-installed');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.map((f) => `✗ ${f}`).join('\n'));
  process.exit(1);
}
console.log('✓ a microcell update end to end');
