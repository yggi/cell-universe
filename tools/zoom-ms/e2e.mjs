// The MS-70CDR end to end (decision 126, cell-universe#207), run by hand, not by verify: it needs Chromium and takes
// about 20 s. Its model answers on a port whose name no driver knows, so the generic driver finds it; added, it is read
// as it is added (decision 173), its identity answers as the MS-70CDR's and its page is handed over to that driver; Read
// there reads its release as 2.10 and its patch as 12; the devices view then shows it by its own driver, and nothing but
// the community's requests was sent.
// SHOTS=<dir> keeps pictures.
//   node tools/zoom-ms/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fakeDevices } from '../fakes/devices.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [{ driver: 'zoom-ms-70cdr', options: { program: 12 } }]);
  // the view's lines, not the Drivers pane's beside it, which are Folds too
  const card = (what) => page.locator('article.cell-ui-fold:not(.drivers article)', { hasText: what });
  const pageText = (name) =>
    page.evaluate(async (n) => {
      const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
      return (await (await dir.getFileHandle(`${n}.md`)).getFile()).text();
    }, name);

  step('found by no name: the generic driver offers it as a MIDI device');
  await page.goto(`http://localhost:${port}/#/devices`);
  await card('a MIDI device no driver knows yet').first().waitFor({ timeout: 30000 });
  await card('a MIDI device no driver knows yet').getByRole('button', { name: 'Add to the library' }).click();
  let name;
  for (let i = 0; i < 40 && !name; i++)
    name = await page.waitForTimeout(250).then(() =>
      page.evaluate(async () => {
        const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
        for await (const [n] of dir.entries()) if (n.endsWith('.md')) return n.slice(0, -3);
      }),
    );
  await shot(page, '1-found');

  step('read as it is added (decision 173): it answers as the MS-70CDR, and its page is handed over to that driver');
  let text = '';
  for (let i = 0; i < 40 && !/\ndriver: zoom-ms-70cdr\n/.test(text); i++) text = await page.waitForTimeout(250).then(() => pageText(name));
  expect(/\ndriver: zoom-ms-70cdr\n/.test(text), `its page handed over: ${(/driver: .*/.exec(text) ?? ['none'])[0]}`);
  expect(/\ntags: \[zoom-ms-70cdr\]\n/.test(text) && !/midi-device/.test(text), `its driver's tag with it: ${text}`);
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}`);
  await shot(page, '2-handed-over');

  step('Read again by its own driver: its release and its patch read, only the community’s requests sent');
  await page.getByRole('button', { name: /^Read/ }).first().waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: /^Read/ }).first().click();
  for (let i = 0; i < 40 && !/\nfirmware: zoom-ms-70cdr@2\.10\n/.test(text); i++) text = await page.waitForTimeout(250).then(() => pageText(name));
  expect(/\nfirmware: zoom-ms-70cdr@2\.10\n/.test(text), `its release read: ${(/firmware: .*/.exec(text) ?? ['none'])[0]}`);
  const sent = await page.evaluate(() => window.__sent.map((m) => m.join(',')));
  // the inquiry, the current program's request, and the edit buffer's in editor mode (50, 29, 51)
  const allowed = new Set(['240,126,127,6,1,247', '240,126,0,6,1,247', ...[0x33, 0x50, 0x29, 0x51].map((c) => `240,82,0,97,${c},247`)]);
  expect(
    sent.every((m) => allowed.has(m)),
    `only the inquiry and the community's reads sent, got ${JSON.stringify(sent)}`,
  );
  expect(sent.includes('240,82,0,97,51,247'), 'its current program asked');
  // (its facts on its Manage › Device, decision 214)
  await page.evaluate(() => (location.hash = `${location.hash.split('/~')[0]}/~manage`));
  await page.getByText('Patch', { exact: true }).first().waitFor({ timeout: 5000 });
  expect((await page.getByText(/no program change in answer/).count()) === 0, 'its current program heard');
  await shot(page, '3-read');

  step('its inside (cell-universe#442): its input through the effects of the patch it plays, to its output, no mixer');
  {
    await page.evaluate(() => (location.hash = `${location.hash.split('/~')[0]}/~control/play`));
    const graph = page.getByRole('region', { name: 'Its inside' });
    const flow = graph.locator('[data-stage-graph]');
    const titles = async () => (await flow.locator('[data-node]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    const until = async (re) => {
      for (let i = 0; i < 40; i++) {
        const t = (await titles()).join(' | ');
        if (re.test(t)) return t;
        await page.waitForTimeout(250);
      }
      return (await titles()).join(' | ');
    };
    const first = await until(/Ba PEQ/);
    expect(/Ba PEQ.*Delay.*WarpPhase/.test(first) && /INPUT/i.test(first) && /OUTPUT/i.test(first) && !/Mixer|Effect \d/.test(first), `its three effects in order: ${first}`);
    await shot(page, '4-flow');
    await flow.locator('[data-row="effect2"]').getByText('Delay', { exact: true }).click();
    const values = page.getByLabel('Delay’s values');
    await values.waitFor({ timeout: 5000 });
    expect(/Time\s*31 ms/.test(await values.innerText()), `its values read: ${await values.innerText()}`);
    await shot(page, '5-effect');
    await page.evaluate(() => window.__fakes.emit('zoom-ms-70cdr', [0xc0, 3]));
    await page.waitForTimeout(800);
    const after = await page.evaluate(() => window.__sent.map((m) => m.join(',')));
    expect(after.filter((m) => m === '240,82,0,97,41,247').length >= 3, 'read again as another patch is recalled on it');
    expect(after.filter((m) => m === '240,82,0,97,80,247').length === after.filter((m) => m === '240,82,0,97,81,247').length, 'editor mode left each time');
    expect(
      after.every((m) => allowed.has(m)),
      `nothing else sent: ${JSON.stringify(after.filter((m) => !allowed.has(m)))}`,
    );
  }

  step('the devices view shows it by its own driver');
  await page.goto(`http://localhost:${port}/#/devices`);
  await card('Zoom MS-70CDR').first().waitFor({ timeout: 30000 });
  expect((await card('a MIDI device no driver knows yet').count()) === 0, 'no stranger left');
  await shot(page, '6-devices');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.map((f) => `✗ ${f}`).join('\n'));
  process.exit(1);
}
console.log('✓ the MS-70CDR end to end');
