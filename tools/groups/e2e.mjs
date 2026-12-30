// Groups of parts and a part split over its voices end to end (decision 193 step 5), run by hand, not by verify: it needs
// Chromium and takes about 60 s. The seed's band with its drums and its bass mixed in a group: through a Compressor of the
// group's, its strip moved as it plays with nothing played again, muted, renamed, kept by this browser over a reload and
// drawn on the graph; kept as a play; taken away. What the group's processors add is measured on the output: its parts are
// heard with the rest, no later. The seed's chords on two instruments, split by key: each plays its own notes alone.
// SHOTS=<dir> keeps pictures.
//   node tools/groups/e2e.mjs            (starts Vite on a free port, and stops it)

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
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  // (what reaches the output, kept from the frame it is asked: read by a worklet beside it, on the audio's own thread. A
  // ScriptProcessor drops or repeats 128 frames when the page is busy, which put two plain takes up to 53 ms apart, #474)
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode && !this.__tap) {
        this.__tap = true;
        const code = `registerProcessor('e2e-tap', class extends AudioWorkletProcessor {
          process([input]) { this.port.postMessage(input[0] ? input[0].slice() : new Float32Array(128)); return true; }
        })`;
        void to.context.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))).then(() => {
          const s = new AudioWorkletNode(to.context, 'e2e-tap');
          s.port.onmessage = (e) => window.__rec?.push(...e.data);
          connect.call(this, s);
          connect.call(s, to);
        });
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

  step('two parts of the band in a group, side by side, the group through a Compressor');
  await go('scores/scores/seed/band-a-minor');
  const route = (label) => perform.getByLabel(`${label}: mixed into`);
  await route('Drums').selectOption({ label: 'Channel 2' });
  let group = perform.locator('[data-group]');
  await group.waitFor({ timeout: 5000 }).catch(() => fail.push('no group'));
  const heads = await perform.locator('.strip-name').evaluateAll((all) =>
    all
      .map((x) => ({ x: x.getBoundingClientRect().x, t: x.textContent }))
      .sort((a, b) => a.x - b.x)
      .map((x) => x.t),
  );
  if (Math.abs(heads.indexOf('Drums') - heads.indexOf('Channel 2')) !== 1) fail.push(`its parts do not stand side by side: ${heads.join(', ')}`);
  await pickIn(perform.getByLabel('Group: through a processor'), 'Compressor');
  await group.locator('[data-audio="processors/seed/compressor"]').waitFor({ timeout: 5000 });
  await shot(page, 'group-rack');

  step('played: its level read, its strip moved with nothing played again, muted');
  const starts = async () => new Set((await page.evaluate(() => window.__onsets.map((o) => o.start))).map((x) => x.toFixed(4)));
  await heard(2.5);
  const began = await starts();
  const level = () =>
    group
      .getByRole('meter', { name: /’s level/ })
      .getAttribute('aria-valuetext')
      .catch(() => null);
  const db = async () => {
    let most = -Infinity;
    for (let i = 0; i < 12; i++) {
      const m = /(-?\d+(?:\.\d+)?) dB/.exec((await level()) ?? '');
      if (m) most = Math.max(most, Number(m[1]));
      await page.waitForTimeout(120);
    }
    return most;
  };
  const loud = await db();
  const fader = group.getByRole('slider', { name: 'Group: level' });
  await fader.focus();
  for (let i = 0; i < 6; i++) await fader.press('PageDown');
  await page.waitForTimeout(400);
  const soft = await db();
  console.log(`  (its loudest ${loud} dB, ${soft} dB with its fader at ${await fader.getAttribute('aria-valuetext')})`);
  if (!(loud > -60) || !(soft < loud - 3)) fail.push(`the group's meter reads ${loud} dB, then ${soft} dB with its fader down`);
  await group.getByRole('button', { name: 'Mute Group' }).click();
  await page.waitForTimeout(3500);
  const quiet = await db();
  if (quiet > -60) fail.push(`muted, the group's meter still reads ${quiet} dB`);
  await group.getByRole('button', { name: 'Mute Group' }).click();
  await page.waitForTimeout(500);
  const after = await starts();
  if (after.size !== began.size) fail.push(`its strip moved played it again: ${began.size} pieces began, then ${after.size}`);
  await stop();
  await perform.getByRole('button', { name: 'Revert' }).click();

  step('its parts heard with the rest, however late its processors are');
  // the drums alone, straight and then in a group with a part that is muted: where the sound begins against the clock is
  // read from the output beside a part left out of the group, by how far the two takes are apart at their best match
  const take = async () => {
    await page.evaluate(() => ((window.__rec = []), 0));
    await play();
    await page.waitForFunction(() => window.__rec.length > 48000 * 7 || window.__rec.some((x) => Math.abs(x) > 0.01), null, { timeout: 45000 });
    await page.waitForTimeout(3500);
    await stop();
    return page.evaluate(() => {
      const r = window.__rec;
      window.__rec = undefined;
      const i = r.findIndex((x) => Math.abs(x) > 0.002);
      // (its loudness in steps of 1 ms, 3 s of it)
      const n = 48;
      return Array.from({ length: 3000 }, (_, k) => Math.hypot(...r.slice(i + k * n, i + (k + 1) * n)));
    });
  };
  const plain = await take();
  await route('Drums').selectOption({ label: 'Channel 2' });
  await pickIn(perform.getByLabel('Group: through a processor'), 'Filter');
  const grouped = await take();
  const rise = (a) => a.map((x, i) => Math.max(0, x - (a[i - 1] ?? 0)));
  const [p, q] = [rise(plain), rise(grouped)];
  const match = (by) => p.reduce((s, x, i) => s + x * (q[i + by] ?? 0), 0);
  let best = 0;
  for (let by = -100; by <= 100; by++) if (match(by) > match(best)) best = by;
  console.log(`  (grouped, the band is ${best} ms from itself ungrouped)`);
  if (Math.abs(best) > 5) fail.push(`the group is heard ${best} ms from the rest`);

  step('renamed, kept over a reload, on the graph; kept as a play; taken away');
  const name = group.getByRole('textbox', { name: /its name/ });
  await name.fill('Low end');
  await name.press('Enter');
  await page.reload();
  group = perform.locator('[data-group="Low end"]');
  await group.waitFor({ timeout: 20000 }).catch(() => fail.push('the group is gone after a reload'));
  if (!(await group.locator('[data-audio="processors/seed/filter"]').count())) fail.push('its Filter is gone after a reload');
  await page.setViewportSize({ width: 2400, height: 1100 });
  await perform.getByRole('button', { name: 'Net', exact: true }).click();
  const node = perform.locator('[data-node="bus-group:Low end"]');
  await node.waitFor({ timeout: 10000 }).catch(() => fail.push('no group on the graph'));
  // (a row a part, and one of what they are together)
  if ((await node.locator('[data-row]').count()) !== 3) fail.push('the graph’s group has not its two parts and their mix');
  await shot(page, 'group-graph');
  await perform.getByRole('button', { name: 'Grid', exact: true }).click();
  await page.setViewportSize({ width: 420, height: 900 });
  await page.waitForTimeout(500);
  await shot(page, 'group-narrow');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await perform.getByLabel(/^The performance.s title$/).fill('Band grouped');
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
    return out.find((t) => t.includes('title: Band grouped')) ?? '';
  });
  for (const word of ['groups:', 'name: Low end', 'processors/seed/filter']) if (!kept.includes(word)) fail.push(`the play kept has no ${word}:\n${kept}`);
  await go('scores/scores/seed/band-a-minor');
  await group.waitFor({ timeout: 20000 });
  await group.getByRole('button', { name: 'Take Low end away' }).click();
  if (await perform.locator('[data-group]').count()) fail.push('the group is still there, taken away');

  step('the chords on two instruments, split by key: each its own notes');
  await go('scores/scores/seed/chords-am-f-c-g');
  await perform
    .getByRole('button', { name: /^Add a voice to/ })
    .first()
    .click();
  const both = await heard(2.5);
  await stop();
  const split = perform.getByRole('group', { name: /, split over its voices$/ });
  await split.getByLabel(/: split by$/).selectOption('range');
  const takes = await perform.locator('[data-takes]').allTextContents();
  if (takes.join('|') !== 'below C4|C4 and up') fail.push(`its voices say they take ${takes.join(', ')}`);
  await shot(page, 'voices-split');
  const each = await heard(2.5);
  await stop();
  const n = (xs, f) => xs.filter(f).length;
  console.log(
    `  (in 2.5 s: ${n(both, (x) => x.key < 60)} below C4 and ${n(both, (x) => x.key >= 60)} above on both; split, ${n(each, (x) => x.key < 60)} and ${n(each, (x) => x.key >= 60)})`,
  );
  // (a voice in this browser is not in cells' probe: then only the first's own notes are seen)
  const browsers = (await perform.locator('[data-voice="browser"]').count()) > 0;
  if (browsers ? n(each, (x) => x.key >= 60) || !n(each, (x) => x.key < 60) : each.length > both.length * 0.6 || !each.length)
    fail.push('split by key, the notes are not each played once');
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
