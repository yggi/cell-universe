// A device's firmware releases and its kept manuals end to end (cell-universe#81, decision 113), run by hand, not by
// verify: it needs Chromium and takes about 30 s, at a tablet's 1280 × 800. A fake L6max on Web MIDI is added; its
// firmware page says Zoom's 1.10 is announced and what it runs isn't known, then, 1.00 said, that 1.10 is newer. Zoom's
// zip is served with no CORS header, as zoomcorp.com serves it, so Keep opens it to be downloaded by hand, and the file
// chosen is kept under firmware/ with its hash. The update guide is served with one, so Keep fetches it straight in; its
// kept page shows it in the PDF viewer, its three pages drawn as they near the view, page 3 reached by its number.
// Nothing is flashed: nothing is sent to the device but the question who it is, as every read asks it.
// SHOTS=<dir> keeps pictures.
//   node tools/firmware/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

function fakeL6max() {
  const sent = (window.__sent = []);
  const port = (id, name, type) => {
    const p = {
      id,
      name,
      manufacturer: 'ZOOM Corporation',
      type,
      state: 'connected',
      connection: 'open',
      addEventListener() {},
      removeEventListener() {},
      open: async () => p,
      close: async () => p,
      send: (data) => sent.push([id, ...data]),
      clear() {},
    };
    return p;
  };
  const names = ['L6max MIDI I/O Port', 'L6max Mixer Control Port', 'for L6 Editor Port'];
  const inputs = new Map(names.map((n, i) => [`in${i + 1}`, port(`in${i + 1}`, n, 'input')]));
  const outputs = new Map(names.map((n, i) => [`out${i + 1}`, port(`out${i + 1}`, n, 'output')]));
  const access = { inputs, outputs, sysexEnabled: true, onstatechange: null, addEventListener() {}, removeEventListener() {} };
  navigator.requestMIDIAccess = async () => access;
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d.name === 'midi' ? Promise.resolve({ state: 'granted' }) : query(d));
}

/** A PDF of `n` pages, each its number in large type, its offsets counted so any reader takes it. */
function pdfOf(n) {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${Array.from({ length: n }, (_, i) => `${4 + 2 * i} 0 R`).join(' ')}] /Count ${n} >>`];
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  for (let i = 0; i < n; i++) {
    const text = `BT /F1 96 Tf 200 400 Td (${i + 1}) Tj ET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`);
    objects.push(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const offsets = objects.map((o, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const ZIP = 'https://zoomcorp.com/documents/3873/L6max_v1.10_E.zip';
const GUIDE = 'https://zoomcorp.com/media/documents/L6max_Firmware_Update_Guide_EN.pdf';
// a zip's first bytes and a few more: what is kept is checked by its hash, not opened
const zip = Buffer.from([0x50, 0x4b, 0x03, 0x04, ...Array.from({ length: 60 }, (_, i) => i)]);
const dir = mkdtempSync(join(tmpdir(), 'firmware-e2e-'));
writeFileSync(join(dir, 'L6max_v1.10_E.zip'), zip);

const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  // Zoom's servers as seen 2026-12-08: the zip with no CORS header, so the browser refuses it; the guide here with one
  // (a fulfilled answer passes Playwright's route whatever its headers, so the app's fetch is refused here as the browser refuses Zoom's)
  const asked = [];
  await context.route(
    ZIP,
    (r) => (
      asked.push(r.request().resourceType()),
      r.request().resourceType() === 'fetch' ? r.abort('failed') : r.fulfill({ status: 200, contentType: 'application/zip', body: zip })
    ),
  );
  await context.route(GUIDE, (r) => r.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'access-control-allow-origin': '*' }, body: pdfOf(3) }));
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && !/CORS|Failed to fetch|ERR_FAILED/.test(m.text()) && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeL6max);

  step('the L6max found and added');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/LiveTrak L6max/)
    .filter({ visible: true }) // (its icon's <title> says its name too, never visible, and may come first)
    .first()
    .waitFor({ timeout: 30000 });
  await page.locator('article.cell-ui-fold.fresh').getByRole('button', { name: /^Add/ }).first().click();
  await page.waitForTimeout(1500);
  const name = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
    for await (const [n] of dir.entries()) if (n.endsWith('.md')) return n.slice(0, -3);
  });
  const files = (prefix) =>
    page.evaluate(async (prefix) => {
      const walk = async (d, at) => {
        const out = [];
        for await (const [n, h] of d.entries()) out.push(...(h.kind === 'directory' ? await walk(h, `${at}${n}/`) : [`${at}${n}`]));
        return out;
      };
      let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      for (const part of prefix.split('/').filter(Boolean))
        try {
          d = await d.getDirectoryHandle(part);
        } catch {
          return [];
        }
      return walk(d, prefix);
    }, prefix);

  step('its firmware: 1.10 announced, what it runs not known');
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~manage/firmware`);
  const firmware = page.locator('section.firmware');
  await firmware.getByText('1.10 announced; what it runs not known').waitFor({ timeout: 10000 });
  expect(await firmware.getByText(/no CORS header/).isVisible(), 'where the release was read, said');

  step('1.00 said: 1.10 newer');
  await firmware.getByRole('button', { name: 'Say which…' }).click();
  await page.getByRole('dialog').getByLabel('Firmware').fill('zoom-livetrak-l6max@1.00');
  await page.getByRole('dialog').getByRole('button', { name: 'Say' }).click();
  await firmware.getByText('1.00 said; 1.10 announced, newer').waitFor({ timeout: 10000 });
  await shot(page, '1-firmware');

  step('Keep: the zip refused cross-origin, opened to be downloaded, the file chosen and kept');
  const opened = context.waitForEvent('page');
  await firmware.getByRole('button', { name: 'Keep' }).click();
  const tab = await opened;
  // a zip opened in a tab is a download, so the tab keeps no address: its request for the zip is what shows it opened
  await page.waitForTimeout(500);
  expect(asked.includes('document'), `the zip opened in a tab (asked as ${asked.join(', ')})`);
  await tab.close().catch(() => {});
  await firmware.getByRole('button', { name: 'Choose the file' }).waitFor({ timeout: 10000 });
  const chooser = page.waitForEvent('filechooser');
  await firmware.getByRole('button', { name: 'Choose the file' }).click();
  await (await chooser).setFiles(join(dir, 'L6max_v1.10_E.zip'));
  await firmware.getByRole('link', { name: 'kept' }).waitFor({ timeout: 10000 });
  const kept = await files('firmware/');
  expect(kept.includes('firmware/zoom-livetrak-l6max/zoom-livetrak-l6max/1-10.md'), `its page kept (${kept.join(', ')})`);
  expect(kept.includes('firmware/zoom-livetrak-l6max/zoom-livetrak-l6max/l6max-v1-10-e.zip'), 'its file kept beside it');
  const text = await page.evaluate(async () => {
    let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    for (const p of ['firmware', 'zoom-livetrak-l6max', 'zoom-livetrak-l6max']) d = await d.getDirectoryHandle(p);
    return (await (await d.getFileHandle('1-10.md')).getFile()).text();
  });
  expect(/release: zoom-livetrak-l6max@1\.10/.test(text) && /hash: sha256:/.test(text) && /downloaded by hand/.test(text), 'its page says what, whence and its hash');
  // what a read asks as it connects (decision 227), who it is on L6 Editor's port, unanswered here, and nothing else
  const sent = await page.evaluate(() => window.__sent);
  const inquiry = JSON.stringify(['out3', 0xf0, 0x7e, 0x00, 0x06, 0x01, 0xf7]);
  expect(
    sent.every((m) => JSON.stringify(m) === inquiry),
    `nothing sent to the device but who it is, asked: ${JSON.stringify(sent)}`,
  );

  step('the update guide fetched straight in, and read in the PDF viewer');
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~for`);
  const guide = page.locator('li', { hasText: 'Firmware Update Guide' });
  await guide.getByRole('button', { name: 'Keep' }).click();
  await guide.getByText('kept', { exact: true }).waitFor({ timeout: 10000 });
  await guide.getByRole('link', { name: /Firmware Update Guide/ }).click();
  const pdf = page.locator('section.pdf');
  await pdf.getByText('of 3').waitFor({ timeout: 20000 });
  await pdf.locator('canvas').first().waitFor({ timeout: 20000 });
  const drawn = await pdf
    .locator('canvas')
    .first()
    .evaluate((c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let ink = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 100) ink++;
      return { w: c.width, ink };
    });
  expect(drawn.w > 300 && drawn.ink > 500, `page 1 drawn with its number (${JSON.stringify(drawn)})`);
  await shot(page, '2-pdf');
  await pdf.getByRole('spinbutton').fill('3');
  await pdf.getByRole('spinbutton').press('Enter');
  await page.waitForTimeout(800);
  expect(await pdf.locator('[data-page="3"] canvas').count(), 'page 3 drawn once reached by its number');
  await pdf.getByRole('button', { name: 'Larger' }).click();
  await page.waitForTimeout(600);
  expect(await pdf.locator('[data-page="3"] canvas').count(), 'page 3 drawn again larger');
  expect((await page.evaluate(() => document.documentElement.scrollWidth)) <= 1280, 'no sideways scroll at 1280');
  await shot(page, '3-pdf-page-3');
} catch (e) {
  fail.push(`threw: ${e.message}`);
  await browser
    .contexts()[0]
    ?.pages()[0]
    ?.screenshot({ path: `${process.env.SHOTS ?? dir}/fail.png`, timeout: 5000 })
    .catch(() => {});
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`firmware e2e: ${fail.length} failed\n  ${fail.join('\n  ')}`);
  process.exit(1);
}
console.log('firmware e2e: all passed');
