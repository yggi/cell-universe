// Crossover end to end (decision 193 step 6), run by hand, not by verify: it needs Chromium and takes about 60 s. Its split
// measured on its own: a click through it comes out as flat as it went in at 2, 3 and 4 bands, middle and sides, left and
// right. Each of the seed's effects at rest as loud as what goes in. Then on the seed's band: put on a part's sound from the pick window, its bands' strips and edges moved as it plays
// with nothing played again, a processor on one band with the others held back to it, a band more, a reload; on the master.
// SHOTS=<dir> keeps pictures.
//   node tools/crossover/e2e.mjs            (starts Vite on a free port, and stops it)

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
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const shot = async (target, name) => process.env.SHOTS && (await target.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  // (what reaches the output, kept from the frame it is asked, left and right)
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode && to.context instanceof AudioContext && !this.__tap) {
        const s = to.context.createScriptProcessor(4096, 1, 1);
        this.__tap = s;
        s.onaudioprocess = (e) => window.__rec?.push(...e.inputBuffer.getChannelData(0));
        connect.call(this, s);
        connect.call(s, to);
      }
      return connect.call(this, to, ...rest);
    };
  });

  step('its split alone: the parts sum back to what came in');
  await page.goto(`http://localhost:${port}/#/overview`);
  const flat = await page.evaluate(async () => {
    const { splitSound } = await import('/src/web/crossover.ts');
    const N = 16384;
    const out = [];
    for (const [by, at, parts] of [
      ['frequency', [200], 2],
      ['frequency', [200, 2500], 3],
      ['frequency', [120, 800, 5000], 4],
      ['sides', [], 2],
      ['channels', [], 2],
    ]) {
      const c = new OfflineAudioContext(2, N, 48000);
      const click = c.createBuffer(2, N, 48000);
      // (louder on the left, so a side that leaks is seen)
      click.getChannelData(0)[0] = 1;
      click.getChannelData(1)[0] = 0.5;
      const s = c.createBufferSource();
      s.buffer = click;
      const split = splitSound(c, by, at, parts);
      s.connect(split.head);
      split.outs.forEach((o) => o.connect(c.destination));
      s.start();
      const got = await c.startRendering();
      let [lo, hi] = [Infinity, -Infinity];
      for (const [ch, full] of [
        [0, 1],
        [1, 0.5],
      ]) {
        const x = got.getChannelData(ch);
        for (let hz = 30; hz < 18000; hz *= 1.06) {
          let [re, im] = [0, 0];
          for (let i = 0; i < N; i++) {
            const a = (2 * Math.PI * hz * i) / 48000;
            re += x[i] * Math.cos(a);
            im -= x[i] * Math.sin(a);
          }
          const db = 20 * Math.log10(Math.hypot(re, im) / full);
          lo = Math.min(lo, db);
          hi = Math.max(hi, db);
        }
      }
      out.push({ what: `${by} into ${parts}`, lo, hi });
    }
    return out;
  });
  for (const f of flat) {
    console.log(`  (${f.what}: ${f.lo.toFixed(4)} to ${f.hi.toFixed(4)} dB)`);
    if (Math.max(Math.abs(f.lo), Math.abs(f.hi)) > 0.01) fail.push(`${f.what} does not sum flat`);
  }

  step('a processor at rest: as loud as what goes in, on each side (#418)');
  const rest = await page.evaluate(async () => {
    const { playChain } = await import('/src/app/audio-chain.ts');
    const { SEED_AUDIO_PROCESSORS } = await import('/src/core/seed/index.ts');
    // (at rest: the echo not mixed in, no room, the compressor compressing nothing, so giving nothing back)
    const still = {
      'tape-echo': ['&back * free(.5, 0..1)', '&back * 0'],
      reverb: ['room=free(.5, 0..1)', 'room=0'],
      compressor: ['compressorRatio=free(4, 1..20)', 'compressorRatio=1'],
    };
    const texts = [
      ['nothing done', '&in s=input(in)\n&out map=sample [&in]'],
      ...SEED_AUDIO_PROCESSORS.map(({ slug, text }) => {
        const [was, now] = still[slug] ?? ['', ''];
        if (!text.includes(was)) throw new Error(`${slug} no longer says ${was}`);
        return [slug, text.replace(was, now)];
      }),
    ];
    const out = [];
    for (const [what, text] of texts) {
      const c = new AudioContext({ sampleRate: 48000 });
      const ear = c.createScriptProcessor(4096, 2, 2);
      const got = [[], []];
      ear.onaudioprocess = (e) => got.forEach((g, k) => g.push(...e.inputBuffer.getChannelData(k)));
      ear.connect(c.destination);
      const chain = await playChain(c, [text], ear);
      // (its sound starting after its chain has run a while, and 12 dB quieter on the right)
      const sides = [0.05, 0.0125];
      const tone = c.createBuffer(2, 48000 * 1.5, 48000);
      sides.forEach((a, k) => tone.getChannelData(k).forEach((_, i, x) => (x[i] = a * Math.sin((2 * Math.PI * 1000 * i) / 48000))));
      const s = c.createBufferSource();
      s.buffer = tone;
      s.connect(chain.head);
      s.start(c.currentTime + 0.3);
      await new Promise((r) => setTimeout(r, 1500));
      out.push({ what, db: got.map((g, k) => 20 * Math.log10(Math.sqrt((g.slice(-24000).reduce((a, v) => a + v * v, 0) / 24000) * 2) / sides[k])) });
      chain.close();
      await c.close();
    }
    return out;
  });
  for (const r of rest) {
    console.log(`  (${r.what}: ${r.db.map((x) => x.toFixed(2)).join(' and ')} dB, left and right)`);
    if (!r.db.every((x) => Math.abs(x) < 0.2)) fail.push(`${r.what} at rest changes the level`);
  }

  const perform = page.locator('section[aria-label="Perform"]').first();
  const playButton = () => perform.getByRole('button', { name: 'Play', exact: true });
  const stop = () =>
    perform
      .getByRole('button', { name: /^(Stop|Pause)$/ })
      .first()
      .click();
  const starts = async () => new Set((await page.evaluate(() => window.__onsets.map((o) => o.start))).map((x) => x.toFixed(4))).size;
  const play = async () => {
    await page.evaluate(() => ((window.__onsets = []), (window.__probeLive = true), (window.__rec = [])));
    await playButton().click();
    await page
      .waitForFunction(() => window.__onsets.length > 0 && window.__rec.some((x) => Math.abs(x) > 0.002), null, { timeout: 45000 })
      .catch(() => fail.push('nothing played'));
  };
  /** How much there is below and above 300 Hz in what plays for some seconds, dB. */
  const heard = async (seconds = 1.2) => {
    await page.waitForTimeout(300);
    await page.evaluate(() => (window.__rec = []));
    await page.waitForTimeout(seconds * 1000);
    return page.evaluate(() => {
      const x = window.__rec;
      window.__rec = [];
      const k = 1 - Math.exp((-2 * Math.PI * 300) / 48000);
      let [a, b, low, high] = [0, 0, 0, 0];
      for (const v of x) {
        a += k * (v - a);
        b += k * (a - b);
        low += b * b;
        high += (v - b) * (v - b);
      }
      return { low: 10 * Math.log10(low / x.length + 1e-12), high: 10 * Math.log10(high / x.length + 1e-12) };
    });
  };
  const words = (h) => `${h.low.toFixed(1)} dB low, ${h.high.toFixed(1)} dB high`;

  step('the seed added; a Crossover on the master from the pick window');
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForURL(/#\/devices\/computer\/~manage\/engines/, { timeout: 30000 }).catch(() => fail.push('the seed does not land'));
  await page.goto(`http://localhost:${port}/#/scores/scores/seed/band-a-minor`);
  await perform.waitFor({ timeout: 20000 });
  // (each round is 8 s: what is listened to is kept within one, played anew for the next)
  await play();
  const plain = await heard(4);
  await stop();
  await pickIn(perform.getByLabel('The main chain: through a processor'), 'Crossover');
  const face = perform.getByRole('group', { name: 'the main chain, split' });
  await face.waitFor({ timeout: 5000 });
  await play();
  const split = await heard(4);
  console.log(`  (plain ${words(plain)}; split ${words(split)})`);
  if (Math.abs(plain.low - split.low) > 1.5 || Math.abs(plain.high - split.high) > 1.5) fail.push('split and mixed again, it does not sound as it did');

  step('its bands’ strips and its edge moved as it plays, nothing played again');
  await stop();
  await play();
  const began = await starts();
  await face.getByRole('button', { name: 'Mute the main chain, low' }).click();
  const high = await heard();
  await face.getByRole('button', { name: 'Mute the main chain, low' }).click();
  await face.getByRole('button', { name: 'Solo the main chain, low' }).click();
  const low = await heard();
  const drawn = await face.locator('.cell-ui-plot canvas').evaluate((c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
    return n / (d.length / 4);
  });
  const edge = face.getByRole('slider', { name: /bands: low to high/ });
  const at = await edge.getAttribute('aria-valuetext');
  await edge.focus();
  await edge.press('Home');
  const lowest = await heard();
  console.log(`  (low muted ${words(high)}; low alone ${words(low)}; its edge from ${at} to ${await edge.getAttribute('aria-valuetext')} ${words(lowest)})`);
  if (!(high.low < split.low - 6)) fail.push('the low band muted is still heard');
  if (!(low.high < split.high - 3)) fail.push('the low band alone still has its highs');
  if (!(lowest.low < low.low - 3)) fail.push('its edge moved down is not heard');
  if ((await starts()) !== began) fail.push('its strips and its edge moved played it again');
  console.log(`  (${(drawn * 100).toFixed(0)} % of its spectrum drawn on)`);
  if (drawn < 0.02) fail.push('its spectrum shows nothing');

  step('a processor on one band, its control moved as it plays; a band more');
  await stop();
  await face.getByRole('button', { name: 'Solo the main chain, low' }).click();
  await pickIn(face.getByLabel('the main chain: high through a processor'), 'Filter');
  await face.getByRole('button', { name: /Filter’s controls on high/ }).click();
  await play();
  const filtered = await starts();
  const open = await heard();
  const cutoff = face.locator('[data-part-audio="processors/seed/filter"]').getByRole('slider', { name: /lpf/ });
  await cutoff.focus();
  for (let i = 0; i < 9; i++) await cutoff.press('PageDown');
  const shut = await heard();
  console.log(`  (its high band filtered: ${words(open)}, then ${words(shut)} at ${await cutoff.getAttribute('aria-valuetext')})`);
  if (!(shut.high < open.high - 3)) fail.push('the high band’s filter turned down is not heard');
  if ((await starts()) !== filtered) fail.push('a part’s processor’s control moved played it again');
  await shot(face, 'crossover-playing');
  await stop();
  await face.getByRole('button', { name: 'One more part of the main chain' }).click();
  if ((await face.locator('[data-sound-part]').count()) !== 3) fail.push('no third band');

  step('kept over a reload; on a part’s sound; on the graph');
  await page.reload();
  await face.waitFor({ timeout: 20000 }).catch(() => fail.push('it is gone after a reload'));
  if ((await face.locator('[data-sound-part]').count()) !== 3) fail.push('its bands are gone after a reload');
  if (!(await face.locator('[data-part-audio="processors/seed/filter"]').count())) fail.push('its Filter is gone after a reload');
  await pickIn(perform.getByLabel('Channel 2: its sound through a processor'), 'Crossover');
  const part = perform.getByRole('group', { name: 'Channel 2’s sound, split' });
  await part.waitFor({ timeout: 5000 });
  await shot(part, 'crossover-part');
  await part.getByLabel(/sound split by$/).selectOption('sides');
  await shot(part, 'crossover-sides');
  await play();
  const all = await heard();
  if (!(all.low > -60)) fail.push('with a Crossover on a part, nothing is heard');
  await stop();
  await page.setViewportSize({ width: 2400, height: 1100 });
  await perform.getByRole('button', { name: 'Graph', exact: true }).click();
  const node = perform.locator('[data-node]').filter({ hasText: 'middle · sides' });
  await node.waitFor({ timeout: 10000 }).catch(() => fail.push('no Crossover on the graph'));
  await shot(page, 'crossover-graph');
  await perform.getByRole('button', { name: 'Table', exact: true }).click();
  await page.setViewportSize({ width: 420, height: 900 });
  await part.waitFor();
  await page.waitForTimeout(500);
  const over = await part.evaluate((x) => x.scrollWidth - x.clientWidth);
  if (over > 1) fail.push(`its face is ${over} px wider than its card on a phone`);
  await shot(part, 'crossover-narrow');
  await page.setViewportSize({ width: 1440, height: 1100 });

  step('a page of its own: the seed’s Crossover played, its edge moved as it plays and kept, undone');
  const at2 = (path) => page.goto(`http://localhost:${port}/#/processors/${path}`);
  await at2('processors/seed/echo-on-the-highs');
  const own = page.getByRole('group', { name: 'Through’s sound, split' });
  await own.waitFor({ timeout: 20000 });
  const lane = page.locator('section[aria-label="Play through it"]');
  const ownPlay = lane.getByRole('button', { name: 'Play', exact: true });
  await page.evaluate(() => (window.__rec = []));
  await ownPlay.click();
  await page.waitForFunction(() => window.__rec.some((x) => Math.abs(x) > 0.002), null, { timeout: 45000 }).catch(() => fail.push('the Crossover’s page plays nothing'));
  await shot(page, 'crossover-page');
  const ownEdge = own.getByRole('slider', { name: /bands: low to high/ });
  const before = await ownEdge.getAttribute('aria-valuetext');
  await ownEdge.focus();
  await ownEdge.press('ArrowRight');
  const after = await ownEdge.getAttribute('aria-valuetext');
  await page.waitForTimeout(2000);
  if (after === before) fail.push('the page’s edge did not move');
  if ((await ownEdge.getAttribute('aria-valuetext')) !== after) fail.push('the page’s edge went back once kept');
  if (!(await lane.getByRole('button', { name: /^(Stop|Pause)$/ }).count())) fail.push('keeping its edge stopped it');
  await lane
    .getByRole('button', { name: /^(Stop|Pause)$/ })
    .first()
    .click();
  await page.reload();
  await ownEdge.waitFor({ timeout: 20000 });
  if ((await ownEdge.getAttribute('aria-valuetext')) !== after) fail.push(`its edge kept reads ${await ownEdge.getAttribute('aria-valuetext')}, not ${after}`);
  await ownEdge.focus();
  await ownEdge.press('ArrowRight');
  await page.waitForTimeout(1500);
  await page.locator('h1, h2').first().click();
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(1500);
  if ((await ownEdge.getAttribute('aria-valuetext')) !== after) fail.push(`undone, its edge reads ${await ownEdge.getAttribute('aria-valuetext')}, not ${after}`);

  step('the seed’s Mixer: its copy’s level moved and kept; put in the band as a group of its own');
  await at2('processors/seed/parallel-compression');
  await page.getByText('A Mixer: the sound beside copies').waitFor({ timeout: 20000 });
  const copy = own.getByRole('slider', { name: /copy 2: level/ });
  await copy.focus();
  await copy.press('ArrowUp');
  await page.waitForTimeout(1500);
  const level = await copy.getAttribute('aria-valuetext');
  await shot(page, 'mixer-page');
  await page.reload();
  await copy.waitFor({ timeout: 20000 });
  if ((await copy.getAttribute('aria-valuetext')) !== level || level === '33 %')
    fail.push(`the Mixer’s level kept reads ${await copy.getAttribute('aria-valuetext')}, not ${level}`);
  await page.goto(`http://localhost:${port}/#/scores/scores/seed/band-a-minor`);
  await perform.waitFor({ timeout: 20000 });
  await pickIn(perform.getByLabel('Channel 1: its sound through a processor'), 'Parallel compression');
  const mixed = perform.getByRole('group', { name: 'Channel 1’s sound, split' });
  await mixed.waitFor({ timeout: 5000 });
  if ((await mixed.getByRole('slider', { name: /copy 2: level/ }).getAttribute('aria-valuetext')) !== level) fail.push('the Mixer put in a play has not its page’s level');
  if (!(await perform.locator('[data-audio="engine:crossover"]').filter({ hasText: 'Mixer' }).count())) fail.push('its card does not say Mixer');
  await shot(mixed, 'mixer-in-play');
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
