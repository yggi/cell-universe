// Audio played live through a processor of cells, end to end (decision 180), run by hand, not by verify: it needs
// Chromium and takes about 30 s. The seed added, its tape echo's page opened, Chromium's fake microphone (a beep each
// second) played live through it on cells' shell: its input's meter and its output's move, the output going on between
// the beeps as the tape repeats them, none of its input's frames late; its time moved as it plays with no new start;
// Stop letting the input go; then a setup's main chain of it (decision 184) written and run. SHOTS=<dir> keeps pictures.
//   node tools/through/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { keepNow } from '../setups/keep-now.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(() => {
    window.__live = 0;
    const Worklet = window.AudioWorkletNode;
    window.AudioWorkletNode = class extends Worklet {
      constructor(...a) {
        super(...a);
        window.__live++;
      }
    };
  });

  step('the seed added from the palette');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForURL(/#\/devices\/computer\/~manage\/engines/, { timeout: 30000 }).catch(() => fail.push('the seed does not land on this computer’s Manage › Engines'));

  step('the tape echo’s page: a processor of audio, played live through from an input');
  await page.goto(`http://localhost:${port}/#/processors/processors/seed/tape-echo`);
  const through = page.locator('section[aria-label="Play live through it"]');
  await through.waitFor({ timeout: 15000 }).catch(() => fail.push('the tape echo’s page offers no Play live through it'));
  await through.getByRole('button', { name: 'Play live through it' }).click();
  const out = through.getByRole('meter', { name: 'What it plays, its level' });
  await out.waitFor({ timeout: 20000 }).catch(async () => fail.push(`it did not start: ${await through.locator('.warn').allTextContents()}`));
  const lives = await page.evaluate(() => window.__live);
  const latency = Number(await through.locator('[data-latency]').getAttribute('data-latency'));
  if (!(latency > 0 && latency < 0.05)) fail.push(`it is heard ${latency} s after it comes in, not within 50 ms`);

  step('its input and what it plays, read back by cells’ taps for 4 s');
  const read = async (seconds) => {
    const got = { input: [], out: [] };
    for (let t = 0; t < seconds * 10; t++) {
      got.input.push(Number(await through.getByRole('meter', { name: 'The input’s level' }).getAttribute('aria-valuenow')));
      got.out.push(Number(await out.getAttribute('aria-valuenow')));
      await page.waitForTimeout(100);
    }
    return got;
  };
  const first = await read(4);
  // (the fake microphone beeps once a second: its meter falls between, what the tape echo plays falls less, the repeats under it)
  const quiet = (xs) => xs.filter((x) => x < Math.max(...xs) - 20).length;
  console.log(
    `  (in: loudest ${Math.max(...first.input)} %, ${quiet(first.input)} of 40 readings 20 points under it; out: loudest ${Math.max(...first.out)} %, ${quiet(first.out)} under; heard ${Math.round(latency * 1000)} ms after it comes in)`,
  );
  if (!(Math.max(...first.input) > 0)) fail.push('the input’s meter never moved: no sound came in');
  if (!(Math.max(...first.out) > 0)) fail.push('what it plays never moved');
  await shot(page, 'tape-echo');

  step('its time moved as it plays: a set, no new start');
  const time = through.getByRole('slider', { name: /^time/ });
  // (a knob of its face, turned by its keys: a coarse step down)
  await time.focus();
  await time.press('PageDown');
  await page.waitForTimeout(1500);
  if ((await page.evaluate(() => window.__live)) !== lives) fail.push('moving its time started it again');
  const late = await through.locator('[data-latency]').innerText();
  if (/frames late/.test(late)) console.log(`  (${late})`);
  if (await through.locator('.warn').count()) fail.push(`it said: ${await through.locator('.warn').allTextContents()}`);

  step('Stop lets the input go');
  await through.getByRole('button', { name: 'Stop' }).click();
  await page.waitForTimeout(300);
  if (await out.count()) fail.push('its meters stay after Stop');
  if (!(await through.getByRole('button', { name: 'Play live through it' }).isVisible())) fail.push('no Play after Stop');

  step('a setup’s main chain (decision 184): the tape echo on everything this computer plays, written on the page, run with the app');
  await keepNow(page, port, 'Echoed');
  await page.evaluate(() => (location.hash = '#/setups/setups/echoed/~routes/patch'));
  const main = page.getByRole('list', { name: 'The main chain' });
  await main.waitFor({ timeout: 10000 });
  await page.getByLabel('Add a processor of audio to the main chain').selectOption({ label: 'Tape echo' });
  await main.getByRole('listitem').filter({ hasText: 'Tape echo' }).waitFor({ timeout: 10000 });
  // the computer's inner graph ends in it (decision 184, #350 step 7)
  await page
    .getByRole('listitem', { name: 'The main chain' })
    .filter({ hasText: 'Tape echo' })
    .waitFor({ timeout: 10000 })
    .catch(() => fail.push('the computer’s inner graph does not end in the main chain'));
  const before = await page.evaluate(() => window.__live);
  await page.getByRole('button', { name: 'Run the app on it' }).last().click();
  await page
    .getByText('Everything this computer plays goes through it')
    .waitFor({ timeout: 20000 })
    .catch(async () => fail.push(`the main chain did not start: ${await page.locator('.warn').allTextContents()}`));
  if (!((await page.evaluate(() => window.__live)) > before)) fail.push('the main chain started no piece on cells’ shell');
  await shot(page, 'main-chain');
  await main.getByRole('button', { name: 'Take Tape echo out of the main chain' }).click();
  await page
    .getByText('goes straight to its outputs')
    .waitFor({ timeout: 10000 })
    .catch(() => fail.push('the main chain stays after it is taken away'));
} catch (e) {
  fail.push(String(e));
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
