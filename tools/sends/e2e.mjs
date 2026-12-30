// Effects a play's parts share by sends, end to end (decision 197), run by hand, not by verify: it needs Chromium and
// takes about 75 s. The seed's band with a Tape echo its parts share: added from the Effects row with its dry at 0, the
// drums sent to it, its amount moved as it plays with nothing played again, muted, renamed, kept over a reload, drawn on
// the graph and kept as a play; taken away. What an effect plays is heard with what was sent to it: the drums through a
// Filter that is open, added to themselves, are louder by what two of the same sound together are.
// SHOTS=<dir> keeps pictures.
//   node tools/sends/e2e.mjs            (starts Vite on a free port, and stops it)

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
  /** The notes heard for some seconds, each with its piece's start. */
  const heard = async (seconds) => {
    await page.evaluate(() => ((window.__onsets = []), (window.__probeLive = true)));
    await play();
    await page.waitForFunction(() => window.__onsets.length > 0, null, { timeout: 45000 }).catch(() => fail.push('nothing played'));
    await page.waitForTimeout(seconds * 1000);
    const got = await page.evaluate(() => window.__onsets.filter((o) => !o.pressed));
    return got.map((o) => ({ key: Math.round(69 + 12 * Math.log2(o.freq / 440)), start: o.start, at: o.time - o.start }));
  };

  step('the seed added from the palette');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForURL(/#\/devices\/computer\/~manage\/engines/, { timeout: 30000 }).catch(() => fail.push('the seed does not land on this computer’s Manage › Engines'));

  step('a Tape echo the parts share, the drums sent to it');
  await go('scores/scores/seed/band-a-minor');
  const effects = perform.getByRole('group', { name: 'Shared effects' });
  await pickIn(perform.getByLabel('A new effect the parts share'), 'Tape echo');
  let echo = effects.locator('[data-effect="Tape echo"]');
  await echo.waitFor({ timeout: 10000 }).catch(() => fail.push('no effect'));
  if (!/nothing sent to it yet/.test(await echo.innerText())) fail.push('it does not say nothing is sent to it');
  const knob = perform.getByRole('slider', { name: 'Drums: to Tape echo' });
  const turn = async (k, key, n) => {
    await k.focus();
    for (let i = 0; i < n; i++) await k.press(key);
  };
  await turn(knob, 'PageUp', 5);
  const sent = await knob.getAttribute('aria-valuetext');
  if (!/[1-9]/.test(sent ?? '')) fail.push(`its knob turned says ${sent}`);

  step('played: its level read, the amount moved with nothing played again, muted');
  const starts = async () => new Set((await page.evaluate(() => window.__onsets.map((o) => o.start))).map((x) => x.toFixed(4)));
  await heard(2.5);
  const began = await starts();
  const db = async () => {
    let most = -Infinity;
    for (let i = 0; i < 12; i++) {
      const said = await echo
        .getByRole('meter', { name: /’s level/ })
        .getAttribute('aria-valuetext', { timeout: 1000 })
        .catch(() => null);
      const m = /(-?\d+(?:\.\d+)?) dB/.exec(said ?? '');
      if (m) most = Math.max(most, Number(m[1]));
      await page.waitForTimeout(120);
    }
    return most;
  };
  const loud = await db();
  await echo.scrollIntoViewIfNeeded();
  await shot(page, 'sends-rack');
  await turn(knob, 'PageDown', 4);
  await page.waitForTimeout(3500);
  const soft = await db();
  console.log(`  (the echo's loudest ${loud} dB with the drums at ${sent}, ${soft} dB at ${await knob.getAttribute('aria-valuetext')})`);
  if (!(loud > -60) || !(soft < loud - 3)) fail.push(`the echo reads ${loud} dB, then ${soft} dB with less sent`);
  await echo.getByRole('button', { name: 'Mute Tape echo' }).click();
  await page.waitForTimeout(600);
  const quiet = await db();
  if (quiet > -60) fail.push(`muted, the echo still reads ${quiet} dB`);
  const after = await starts();
  if (after.size !== began.size) fail.push(`moved, it was played again: ${began.size} pieces began, then ${after.size}`);
  await stop();
  await echo.getByRole('button', { name: 'Mute Tape echo' }).click();

  step('renamed, kept over a reload, on the graph; kept as a play; taken away');
  const name = echo.getByRole('textbox', { name: /its name/ });
  await name.fill('Space');
  await name.press('Enter');
  await page.reload();
  echo = perform.locator('[data-effect="Space"]');
  await echo.waitFor({ timeout: 20000 }).catch(() => fail.push('the effect is gone after a reload'));
  await page.setViewportSize({ width: 2400, height: 1100 });
  await perform.getByRole('button', { name: 'Net', exact: true }).click();
  const node = perform.locator('[data-node="send-0-0"]');
  await node.waitFor({ timeout: 10000 }).catch(() => fail.push('no effect on the graph'));
  if (!/Space/.test(await node.innerText()) || !(await perform.locator('[data-node="mix"] [data-row] [data-cell="send-0"] .bar').count()))
    fail.push('the graph’s effect has not its name, or the mixer no column of what is sent to it');
  await shot(page, 'sends-graph');
  // (played, it is what this computer plays: the same play as a net and as a grid, what its effect gives back into the mixer, decision 207)
  await page.setViewportSize({ width: 1800, height: 1100 });
  await play();
  await page
    .locator('header.bar [aria-label="Playing"]')
    .waitFor({ timeout: 30000 })
    .catch(() => fail.push('the band is not played'));
  await page.evaluate(() => (location.hash = '#/setups/now/~cables/patch'));
  const now = page.locator('[data-computer-stage]');
  await now
    .locator('[data-node="send-0-0"]')
    .waitFor({ timeout: 30000 })
    .catch(() => fail.push('what this computer plays has not the band’s effect'));
  const wires = await now.locator('g[data-wire]').evaluateAll((all) => all.map((x) => x.getAttribute('data-wire')));
  if (!wires.includes('mix/send-0>send-0-0/send-0') || !wires.includes('send-0-0/send-0>mix/send-0-return'))
    fail.push(`the effect is not between the mixer’s send and its return: ${wires}`);
  if (!(await now.locator('[data-node="mix"] [data-row] [data-cell="send-0"] .bar').count())) fail.push('the mixer has no column of what each part sends');
  if (process.env.SHOTS) await now.screenshot({ path: `${process.env.SHOTS}/now-net.png` });
  await now.getByRole('button', { name: 'Grid', exact: true }).click();
  const drums = await now.locator('[data-line="Drums"] [data-node]').evaluateAll((all) => all.map((x) => x.getAttribute('data-node')));
  if (drums[0] !== 'arrange' || drums.at(-1) !== 'mix') fail.push(`the drums’ line on the grid goes through ${drums}`);
  if (process.env.SHOTS) await now.screenshot({ path: `${process.env.SHOTS}/now-grid.png` });
  await now.getByRole('button', { name: 'Net', exact: true }).click();
  await page.locator('header.bar [aria-label="Playing"] button[aria-label="Stop"]').click();
  await go('scores/scores/seed/band-a-minor');
  await perform.getByRole('button', { name: 'Grid', exact: true }).click();
  await page.setViewportSize({ width: 420, height: 900 });
  await page.waitForTimeout(500);
  await shot(page, 'sends-narrow');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await perform.getByLabel(/^The performance.s title$/).fill('Band in space');
  await perform.getByRole('button', { name: 'Keep this performance' }).click();
  await page.waitForTimeout(1500);
  const kept = await page.evaluate(async () => {
    const out = [];
    const walk = async (dir) => {
      for await (const [n, h] of dir.entries()) {
        if (h.kind === 'directory') await walk(h);
        else if (n.endsWith('.md')) out.push(await (await h.getFile()).text());
      }
    };
    await walk(await navigator.storage.getDirectory());
    return out.find((t) => t.includes('title: Band in space')) ?? '';
  });
  for (const word of ['effects:', 'name: Space', 'processors/seed/tape-echo', 'dry: 0', 'sends:']) if (!kept.includes(word)) fail.push(`the play kept has no ${word}:\n${kept}`);
  await go('scores/scores/seed/band-a-minor');
  await echo.waitFor({ timeout: 20000 });
  await echo.getByRole('button', { name: 'Take Space away' }).click();
  if (await perform.locator('[data-effect]').count()) fail.push('the effect is still there, taken away');
  if (await perform.getByRole('slider', { name: /^Drums: to / }).count()) fail.push('the drums’ knob is still there');

  step('what an effect plays is heard with what was sent to it');
  // the drums alone, then sent whole to a Filter that is open: two of the same sound, 6 dB louder where they are together,
  // some 3 dB where one comes later
  const loudness = async () => {
    await page.evaluate(() => ((window.__rec = []), 0));
    await play();
    await page.waitForFunction(() => window.__rec.some((x) => Math.abs(x) > 0.002), null, { timeout: 45000 });
    await page.waitForTimeout(4500);
    await stop();
    return page.evaluate(() => {
      const r = window.__rec;
      window.__rec = undefined;
      const i = r.findIndex((x) => Math.abs(x) > 0.002);
      return 10 * Math.log10(r.slice(i, i + 48000 * 4).reduce((s, x) => s + x * x, 0) / (48000 * 4));
    });
  };
  await perform.getByRole('button', { name: 'Solo Drums' }).click();
  const alone = await loudness();
  await pickIn(perform.getByLabel('A new effect the parts share'), 'Filter');
  const whole = perform.getByRole('slider', { name: 'Drums: to Filter' });
  await whole.focus();
  await whole.press('End');
  const both = await loudness();
  console.log(`  (the drums ${alone.toFixed(1)} dB, with themselves through the Filter ${both.toFixed(1)} dB)`);
  if (!(both - alone > 4.3 && both - alone < 6.5)) fail.push(`with the effect they are ${(both - alone).toFixed(1)} dB louder, not some 5 to 6`);

  step('a recording and this computer’s input sent to an effect');
  // the Filter's page plays either through a lane of its own: a riser, noise all through, sent whole to a second Filter is
  // louder by two of the same sound at once only where the two come together (twice at two times would be 3 dB)
  await page.goto(`http://localhost:${port}/#/processors/processors/seed/filter`);
  const through = page.locator('section[aria-label="Play through it"]');
  await through.locator('[data-audio-part="Through"]').waitFor({ timeout: 15000 });
  const go2 = async (title) => {
    // (a recording is picked in the pick window; the input's own list has the recordings too)
    const input = through.getByLabel('Through: this computer’s input');
    if (await input.count()) await input.selectOption({ label: title });
    else await pickIn(through.getByLabel('Through: what it plays'), title);
    await page.evaluate(() => ((window.__rec = []), 0));
    await through.getByRole('group', { name: 'Transport' }).getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction(() => window.__rec.some((x) => Math.abs(x) > 0.002), null, { timeout: 30000 });
    await page.waitForTimeout(4500);
    await through.getByRole('group', { name: 'Transport' }).getByRole('button', { name: 'Stop', exact: true }).click();
    const db = await page.evaluate(() => {
      const r = window.__rec;
      window.__rec = undefined;
      const i = r.findIndex((x) => Math.abs(x) > 0.002);
      return 10 * Math.log10(r.slice(i, i + 48000 * 4).reduce((s, x) => s + x * x, 0) / (48000 * 4));
    });
    return { db };
  };
  const riser = await go2('Riser');
  const mic = await go2('This computer’s input');
  await pickIn(through.getByLabel('A new effect the parts share'), 'Filter');
  const lane = through.getByRole('slider', { name: 'Through: to Filter' });
  await lane.focus();
  await lane.press('End');
  const riser2 = await go2('Riser');
  const mic2 = await go2('This computer’s input');
  console.log(`  (a riser ${riser.db.toFixed(1)} dB, sent as well ${riser2.db.toFixed(1)}; the fake microphone ${mic.db.toFixed(1)} dB, sent as well ${mic2.db.toFixed(1)})`);
  if (!(riser2.db - riser.db > 4.3 && riser2.db - riser.db < 6.5)) fail.push(`a recording sent is ${(riser2.db - riser.db).toFixed(1)} dB louder, not some 5 to 6`);
  // (an input isn't held back for its effect, so the two needn't meet: louder, by any amount)
  if (!(mic2.db - mic.db > 1)) fail.push(`an input sent is ${(mic2.db - mic.db).toFixed(1)} dB louder: its effect isn't heard`);
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
