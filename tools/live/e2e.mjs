// A score as it plays, end to end, run by hand, not by verify: it needs Chromium and takes about 100 s. Looped it plays
// on past its last bar, not looped it ends, and Loop turned on as it plays keeps it going, with nothing played again;
// Stop pressed as a change plays it again holds (#417); a part's fader is past its processors of audio, so a
// compressed part turned down is as much quieter as its fader says, moved as it plays (#416).
//   node tools/live/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pickIn } from '../pick.mjs';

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
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  // (what reaches the output, kept from the frame it is asked: read by a worklet beside it)
  await page.addInitScript(() => {
    // (every worklet made, counted: what is played again makes its own anew)
    window.__made = 0;
    window.AudioWorkletNode = class extends window.AudioWorkletNode {
      constructor(...a) {
        super(...a);
        window.__made++;
      }
    };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode && !this.__tap) {
        const s = to.context.createScriptProcessor(4096, 1, 1);
        this.__tap = s;
        s.onaudioprocess = (e) => window.__rec?.push(...e.inputBuffer.getChannelData(0));
        connect.call(this, s);
        connect.call(s, to);
      }
      return connect.call(this, to, ...rest);
    };
  });
  const perform = page.locator('section[aria-label="Perform"]').first();
  const go = async (hash) => {
    await page.goto(`http://localhost:${port}/#/${hash}`);
    await perform.waitFor({ timeout: 20000 }).catch(() => fail.push(`${hash} has no stage`));
  };
  const play = () => perform.getByRole('button', { name: 'Play', exact: true }).click();
  const stop = () =>
    perform
      .getByRole('button', { name: /^(Stop|Pause)$/ })
      .first()
      .click();
  /** Played until it is heard, its onsets kept from here. */
  const begun = async () => {
    await page.evaluate(() => ((window.__onsets = []), (window.__probeLive = true), (window.__rec = [])));
    await play();
    // (begun, what rang out before it over)
    await page
      .waitForFunction(() => !document.querySelector('section[aria-label="Perform"] button[aria-label="Pause"]')?.disabled, null, { timeout: 45000 })
      .catch(() => fail.push('it did not begin'));
    await page.evaluate(() => (window.__rec = []));
    // (heard, not only begun: a part with processors of audio is on a piece of its own, its onsets not probed)
    await page.waitForFunction(() => window.__rec.some((x) => Math.abs(x) > 1e-3), null, { timeout: 45000 }).catch(() => fail.push('nothing played'));
  };
  /** The pieces begun, and each onset's second after its piece began. */
  const got = () => page.evaluate(() => ({ starts: new Set(window.__onsets.map((o) => o.start.toFixed(4))).size, at: window.__onsets.map((o) => o.time - o.start) }));
  /** What reaches the output for some seconds, its RMS in dB. */
  const rms = async (seconds) => {
    await page.evaluate(() => (window.__rec = []));
    await page.waitForTimeout(seconds * 1000);
    return page.evaluate(() => {
      const x = window.__rec;
      window.__rec = undefined;
      return 10 * Math.log10(x.reduce((a, b) => a + b * b, 0) / Math.max(1, x.length) + 1e-12);
    });
  };

  step('the seed added from the palette');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForURL(/#\/devices\/computer\/~manage\/engines/, { timeout: 30000 }).catch(() => fail.push('the seed does not land on this computer’s Manage › Engines'));

  const loop = perform.getByRole('button', { name: 'Loop', exact: true });
  const looped = async (on) => {
    if (((await loop.getAttribute('aria-pressed')) === 'true') !== on) await loop.click();
  };

  step('looped, it plays on past its last bar');
  await go('scores/scores/seed/band-a-minor');
  await looped(true);
  await begun();
  await page.waitForTimeout(13000);
  let now = await got();
  console.log(`  (${now.at.length} notes, the last ${Math.max(...now.at).toFixed(1)} s in, ${now.starts} start)`);
  if (!(Math.max(...now.at) > 10)) fail.push('looped, nothing is heard past its 8 s');
  if (now.starts !== 1) fail.push(`looped, it began ${now.starts} times`);
  await stop();

  step('not looped, it ends; Loop turned on as it plays, it goes on');
  await looped(false);
  await begun();
  await page.waitForTimeout(10500);
  now = await got();
  if (Math.max(...now.at) > 8.05) fail.push(`not looped, a note ${Math.max(...now.at).toFixed(2)} s in`);
  if (!(await perform.getByRole('button', { name: 'Play', exact: true }).count())) fail.push('not looped, it still plays past its end');
  await begun();
  await page.waitForTimeout(2000);
  await looped(true);
  await page.waitForTimeout(11000);
  now = await got();
  console.log(`  (turned on: the last ${Math.max(...now.at).toFixed(1)} s in, ${now.starts} start)`);
  if (!(Math.max(...now.at) > 10)) fail.push('Loop turned on as it plays, it is silent past its 8 s');
  if (now.starts !== 1) fail.push(`Loop turned on, it was played again: ${now.starts} starts`);

  step('Stop pressed as it is played again: it stays stopped');
  // (a processor added: the change settles for 0.2 s, then it finds its voices; Stop at moments across both)
  await stop();
  const places = perform.getByLabel(/: its sound through a processor$/);
  for (const [i, wait] of [150, 200, 215, 230, 260, 320].entries()) {
    await begun();
    await pickIn(places.nth(i % (await places.count())), i < (await places.count()) ? 'Filter' : 'Compressor');
    await page.waitForTimeout(wait);
    // (one button, Stop or Starting…; clicked as the page is, with nothing waited for)
    await page.evaluate(() => document.querySelector('section[aria-label="Perform"] button.cell-ui-play[aria-pressed="true"]')?.click());
    await page.waitForTimeout(2500);
    if (!(await perform.getByRole('button', { name: 'Play', exact: true }).count())) {
      fail.push(`Stop pressed ${wait} ms after a change (${i + 1}) is lost: it plays`);
      await stop();
    }
  }

  step('a part through a Compressor alone: its fader lowers what comes out by what it says, as it plays');
  await go('scores/scores/seed/chords-am-f-c-g');
  await looped(true);
  await pickIn(perform.getByLabel(/: its sound through a processor$/).first(), 'Compressor');
  await begun();
  await page.waitForTimeout(1500);
  const full = await rms(8);
  const made = await page.evaluate(() => window.__made);
  const fader = perform.getByRole('slider', { name: /: level$/ }).first();
  await fader.focus();
  for (let i = 0; i < 40 && Number.parseFloat(await fader.getAttribute('aria-valuetext')) > 25; i++) await fader.press('PageDown');
  const says = await fader.getAttribute('aria-valuetext');
  await page.waitForTimeout(1000);
  const low = await rms(8);
  const by = 20 * Math.log10(Number.parseFloat(says) / 100);
  const again = (await page.evaluate(() => window.__made)) - made;
  console.log(`  (${full.toFixed(1)} dB, ${low.toFixed(1)} dB at ${says}: ${(low - full).toFixed(1)} dB, the fader says ${by.toFixed(1)})`);
  if (Math.abs(low - full - by) > 1) fail.push(`its fader at ${says} lowers it by ${(low - full).toFixed(1)} dB, not ${by.toFixed(1)}`);
  if (!made) fail.push('no worklet was counted');
  if (again) fail.push(`its fader moved, it was played again: ${again} worklets made`);
  await shot(page, 'live-fader');
  await stop();
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
