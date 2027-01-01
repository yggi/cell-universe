// A piece of cells of the person's own performed from its page, end to end, run by hand, not by verify: it needs Chromium
// and takes about 25 s. A piece with no MIDI beside it, its tune a fragment of the person's, opens on the stage, each of
// its parts a lane on the instrument its text takes; played live from its text, one part moved to another instrument and
// heard there; its text edited so its tune has another note, its stage following; kept as a performance and opened; and a
// piece that writes its own voice plays its notes and says why (#520, decision 154).
//   node tools/piece/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pickStarting } from '../pick.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const files = {
  // (another fragment of the person's, which the piece takes its tune from)
  'my-tune.md': '---\nid: my_tune\nsource: me\n---\n\n```cells\n&tune from style=(&pop)\n&tune step=8n 0 7 3 ~\n```\n',
  'my-piece.md': `---
title: My piece
---

Two bars that come round.

\`\`\`cells
&bar meter("4/4") step=&tempo
&tempo step=free(100bpm, 80..120)
&tune from my_tune
&line step=4n 0 0 3 5
&beat step=4n &kick &snare
\`\`\`

Its voices, in a block of their own.

\`\`\`cells
&low loop=C2 from seed_saw_bass
&high loop=C4 from ensemble_lead
&kick, &snare from ensemble_kit
&out map=sample [&line * &low * .5, &tune * &high * .3, &beat]
\`\`\`
`,
  'own-voice.cells': '&bar meter("4/4") step=120bpm\n&v s=sine loop=A4\n&n step=4n 0 3 7 3\n&out map=sample [&n * &v * .3]\n',
};

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
let page;
try {
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  const perform = page.locator('section[aria-label="Perform"]').first();
  const go = (hash) => page.evaluate((h) => (location.hash = h), `#/${hash}`);
  const on = async () => (await perform.locator('.ons .voice-pick').allTextContents()).map((t) => t.trim().split('\n')[0]);
  const lanes = async () =>
    (await perform.getByRole('button', { name: /^Choose / }).evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')))).map((t) => t.replace('Choose ', ''));
  const notes = () =>
    page
      .getByText(/ notes ·/)
      .first()
      .textContent({ timeout: 10000 })
      .then((t) => Number(/(\d+) notes/.exec(t ?? '')?.[1]));
  /** Played, and each voice's onsets kept until so many are heard. */
  const played = async (many) => {
    await page.evaluate(() => ((window.__onsets = []), (window.__probeLive = true)));
    await perform.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction((n) => window.__onsets.length >= n, many, { timeout: 30000 }).catch(() => fail.push('nothing heard'));
    return page.evaluate(() => window.__onsets);
  };
  const stop = () => perform.getByRole('button', { name: 'Stop', exact: true }).click();
  const fromText = () => perform.locator('[data-from-text]').getAttribute('data-from-text', { timeout: 5000 });

  step('the seed added, the piece and its fragment imported');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForURL(/#\/devices\/computer\/~manage\/engines/, { timeout: 15000 });
  await go('import');
  await page
    .locator('input[type=file][accept^=".md,.cells"]')
    .setInputFiles(Object.entries(files).map(([name, text]) => ({ name, mimeType: 'text/markdown', buffer: Buffer.from(text) })));
  await page
    .getByText(/^Imported 1 fragment and 2 pieces/)
    .first()
    .waitFor({ timeout: 5000 });

  step('its page opens on the stage: each part a lane, on the instrument its text takes');
  await go('scores/cells/my-piece');
  await perform.waitFor({ timeout: 20000 });
  const [names, first] = [await lanes(), await on()];
  console.log(`  (${names.join(' | ')} on ${first.join(' | ')}, ${await notes()} notes)`);
  if (names.join('|') !== 'low|high|kick(A1) snare') fail.push(`its lanes are ${JSON.stringify(names)}`);
  // (the seed's own where the text takes one, the seed's for cells' ensemble_lead and ensemble_kit)
  if (first.join('|') !== 'Saw bass|Square lead|Drum kit') fail.push(`its parts start on ${JSON.stringify(first)}`);
  // (a bar of it: four of the line, four of the beat, three of the tune's four eighths twice)
  const before = await notes();
  if (before !== 14) fail.push(`its roll holds ${before} notes, not a bar's 14`);
  await shot(page, 'piece-stage');

  step('a part moved to another instrument, and played live from its text');
  await pickStarting(perform.locator('.ons .voice-pick').nth(1), 'FM piano');
  const moved = await on();
  if (moved.join('|') !== 'Saw bass|FM piano|Drum kit') fail.push(`moved, its parts are on ${JSON.stringify(moved)}`);
  const heard = await played(30);
  if ((await fromText()) !== 'yes') fail.push(`it does not play its own text: ${await perform.locator('[data-from-text]').textContent()}`);
  const voices = [...new Set(heard.map((o) => o.voice ?? o.name))];
  console.log(`  (heard ${heard.length} notes on ${voices.join(', ')}, to ${Math.max(...heard.map((o) => o.time - o.start)).toFixed(1)} s)`);
  for (const v of ['low', 'high']) if (!voices.some((x) => String(x).includes(v))) fail.push(`${v} is not heard`);
  // (past its bar of 2.4 s: round and round)
  await page.waitForFunction(() => window.__onsets.some((o) => o.time - o.start > 3), null, { timeout: 10000 }).catch(() => fail.push('it does not come round'));
  await shot(page, 'piece-playing');
  await stop();

  step('kept as a performance, which plays its text too');
  await perform.getByLabel('The performance’s title').fill('My piece, on the piano');
  await perform.getByRole('button', { name: 'Keep this performance' }).click();
  await page.waitForURL(/#\/processors\/processors\/performances\/my-piece-on-the-piano/, { timeout: 10000 });
  await page
    .getByText(/^Performs/)
    .first()
    .waitFor({ timeout: 10000 });
  await perform.waitFor({ timeout: 20000 });
  if ((await on()).join('|') !== 'Saw bass|FM piano|Drum kit') fail.push(`kept, its parts are on ${JSON.stringify(await on())}`);
  await played(6);
  if ((await fromText()) !== 'yes') fail.push('kept, it does not play its own text');
  await stop();

  step('its fragment edited: the piece’s notes follow');
  await go('scores/cells/my-tune');
  const text = page.getByLabel('Its cells text', { exact: true });
  await page.getByLabel('Its cells text, folded').click();
  await text.fill('&tune from style=(&pop)\n&tune step=8n 0 7 3 5');
  await text.press('Control+s');
  await page
    .getByText(/my.tune saved/i)
    .first()
    .waitFor({ timeout: 10000 });
  await go('scores/cells/my-piece');
  await perform.waitFor({ timeout: 20000 });
  const after = await notes();
  if (after !== 16) fail.push(`its tune's rest filled, its roll holds ${after} notes, not 16`);
  if ((await on())[1] !== 'FM piano') fail.push('its part is no longer on the instrument it was moved to');

  step('a piece that writes its own voice plays its notes, and says why');
  await go('scores/cells/own-voice');
  await perform.locator('.part .name').first().waitFor({ timeout: 20000 });
  await played(3);
  const why = (await perform.locator('[data-from-text]').textContent({ timeout: 5000 }))?.replace(/\s+/g, ' ').trim();
  console.log(`  (${why})`);
  if ((await fromText()) !== 'no' || !/its text doesn't take each part from an instrument/.test(why ?? '')) fail.push(`it says "${why}"`);
  await stop();
} catch (e) {
  fail.push(String(e));
  if (page) await shot(page, 'piece-failed');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
