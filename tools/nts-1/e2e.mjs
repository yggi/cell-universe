// The NTS-1 mkII's Stage end to end (cell-universe#442), run by hand, not by verify: it needs Chromium and takes about
// 15 s. Its driver's model on Web MIDI, a user unit as its delay; added as a page, its Stage draws its voice and its audio
// in into its effects in turn, each saying the type its program's dump tells; a type chosen on it takes the user unit's
// place; a knob turned under a step is sent as its CC, and nothing but the inquiry, the dump's request and that is sent.
// SHOTS=<dir> keeps pictures.
//   node tools/nts-1/e2e.mjs            (starts Vite on a free port, and stops it)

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
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [{ driver: 'nts-1-mk2', options: { units: { delay: 'Shimmer' } } }]);

  step('found and added');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.getByText(/NTS-1/).first().waitFor({ timeout: 30000 });
  const add = page.getByRole('button', { name: 'Add to the library' }).first();
  await add.waitFor({ timeout: 15000 });
  for (let i = 0; i < 100 && (await add.isDisabled().catch(() => false)); i++) await page.waitForTimeout(100);
  await add.click();
  await add.waitFor({ state: 'detached', timeout: 15000 });
  const name = await page.evaluate(() => [...document.querySelectorAll('a[href*="#/devices/"]')].map((a) => a.getAttribute('href')).find((h) => /nts-1/.test(h)));
  if (!name) throw new Error('no page for the NTS-1');
  await page.goto(`http://localhost:${port}/${name}`);

  step('its Play page: its voice and its audio in, then its effects in turn, each by the type it is on');
  await page.evaluate(() => (location.hash = `${location.hash.split('/~')[0]}/~control/play`));
  const graph = page.getByRole('region', { name: 'Its inside' });
  await graph.waitFor({ timeout: 15000 });
  await graph.getByRole('group', { name: 'How it is drawn' }).getByRole('button', { name: 'Net' }).click();
  const flow = graph.locator('[data-stage-graph]');
  const said = async (id) => (await flow.locator(`[data-node="${id}"]`).innerText()).replace(/\s+/g, ' ');
  const until = async (id, re) => {
    for (let i = 0; i < 40 && !re.test(await said(id)); i++) await page.waitForTimeout(150);
    return said(id);
  };
  await flow.locator('[data-node="chain-mod"]').waitFor({ timeout: 10000 });
  const chain = await until('chain-mod', /Shimmer/);
  expect(/Mod FX CHORUS.*Delay Shimmer.*Reverb HALL.*Master volume/.test(chain), `its effects in turn: ${chain}`);
  const voice = await until('voices', /SAW/);
  expect(/Voice SAW/.test(voice), `its voice: ${voice}`);
  const route = await until('mixer', /Input route.*Voice.*Audio In/);
  expect(/Input route.*Voice.*Audio In/.test(route), `where its audio in joins: ${route}`);
  await shot(page, 'nts-1-flow');

  step('a type chosen on it said in the user unit’s place');
  await page.evaluate(() => window.__fakes.emit('nts-1-mk2', [0xb0, 89, 45]));
  const taped = await until('chain-mod', /TAPE/);
  expect(/Delay TAPE/.test(taped), `its delay once TAPE is chosen on it: ${taped}`);

  step('a knob turned under a step, sent as its CC and nothing else');
  await flow.locator('[data-row="delay"] button').click();
  const face = page.locator('[data-node-face="delay"]');
  const mix = face.getByRole('slider', { name: /mix/i });
  await mix.waitFor({ timeout: 5000 });
  await mix.focus();
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(300);
  const sent = await page.evaluate(() => window.__sent.map((m) => [...m]));
  expect(
    sent.some((m) => m[0] === 0xb0 && m[1] === 33),
    `DELAY MIX is CC 33: ${JSON.stringify(sent)}`,
  );
  const reads = (m) => m[0] === 0xf0 && (m[1] === 0x7e || (m[1] === 0x42 && m[6] === 0x10));
  const other = sent.filter((m) => !reads(m) && !(m[0] === 0xb0 && m[1] === 33));
  expect(!other.length, `nothing else sent: ${JSON.stringify(other)}`);
  await shot(page, 'nts-1-delay');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.map((f) => `✗ ${f}`).join('\n'));
  process.exit(1);
}
console.log('✓ the NTS-1 end to end');
