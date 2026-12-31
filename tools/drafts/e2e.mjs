// A page's draft kept in the library, end to end (decision 211), run by hand, not by verify: it needs Chromium and takes
// about 30 s. The seed's chords kept as a play; its tempo and its first voice moved without keeping them: written on the
// play's draft below it, the play as saved, taken up again once this browser remembers nothing, listed while its page is
// closed, reverted one by one, and the draft gone once nothing is open or all of it is kept. The saw bass's cutoff
// turned likewise, on the draft of its page.
// SHOTS=<dir> keeps pictures.
//   node tools/drafts/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && /error|draft/i.test(m.type() + m.text()) && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  /** A page's text as the library keeps it; undefined where it has none. */
  const text = (name) =>
    page.evaluate(async (path) => {
      let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      const parts = path.split('/');
      try {
        for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
        return await (await (await dir.getFileHandle(parts.at(-1))).getFile()).text();
      } catch {
        return undefined;
      }
    }, `${name}.md`);
  /** The page's text once it says so, or as it is after 8 s. */
  const till = async (name, ok) => {
    let t;
    for (let i = 0; i < 80; i++) {
      t = await text(name);
      if (ok(t)) return t;
      await page.waitForTimeout(100);
    }
    fail.push(`${name} reads ${t}`);
    return t;
  };
  const perform = page.locator('section[aria-label="Perform"]').first();
  const slide = (name) =>
    perform
      .getByRole('slider', { name })
      .or(perform.locator('label.slide', { hasText: name }).getByRole('slider'))
      .first();
  /** This browser made to remember nothing of any draft, and the app opened anew on a page. */
  const anew = async (hash) => {
    await page.evaluate(() => {
      for (const k of Object.keys(localStorage)) if (/drafts|held/.test(k)) localStorage.removeItem(k);
    });
    await page.goto(`http://localhost:${port}/#/${hash}`);
    await page.reload();
  };
  const chip = page.locator('header.bar button.open-changes');
  const pane = page.getByRole('complementary', { name: 'Open changes pane' });

  step('the seed added, its chords kept as a play');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForURL(/#\/devices\/computer\/~manage\/engines/, { timeout: 30000 }).catch(() => fail.push('the seed does not land'));
  await page.goto(`http://localhost:${port}/#/scores/scores/seed/chords-am-f-c-g`);
  await slide('Tempo').fill('1.1');
  await perform.getByLabel('The performance’s title').fill('Night');
  await perform.getByRole('button', { name: 'Keep this performance' }).click();
  let play;
  for (let i = 0; i < 100 && !play; i++) {
    await page.waitForTimeout(100);
    play = await page.evaluate(async () => [...((await import('/src/app/session.svelte.ts')).session.library?.pages.values() ?? [])].find((p) => p.title === 'Night')?.name);
  }
  if (!play) throw new Error('the play is not kept');
  const saved = await text(play);
  const at = `processors/${play}`;
  await page.goto(`http://localhost:${port}/#/${at}`);
  await slide('Tempo').waitFor({ timeout: 20000 });

  step('its tempo and swing moved, not kept: on its draft, the play as saved');
  await slide('Tempo').fill('1.3');
  await slide('Swing').fill('0.6');
  const draft = await till(`${play}/draft`, (t) => t?.includes('.tempo": 1.3') && t.includes('.swing": 0.6'));
  console.log(draft);
  if (!/^was:\n(.*\n)*.*tempo": 1\.1$/m.test(draft ?? '')) fail.push('the draft does not say what its tempo was');
  if ((await text(play)) !== saved) fail.push('the play itself was written');
  await shot(page, '1-play-changed');

  step('this browser remembering nothing: listed while its page is closed, taken up as it opens');
  await anew('scores/scores/seed/bassline-octaves');
  await chip.click({ timeout: 20000 });
  const group = pane.locator(`[data-group="${play}#its stage"]`);
  await group.waitFor({ timeout: 10000 }).catch(() => fail.push('the play’s changes are not listed while it is closed'));
  console.log(await group.innerText());
  await shot(page, '2-closed');
  await group.getByRole('button', { name: 'Open it' }).click();
  await slide('Tempo').waitFor({ timeout: 20000 });
  if ((await slide('Tempo').inputValue()) !== '1.3' || (await slide('Swing').inputValue()) !== '0.6')
    fail.push(`the play opens at ${await slide('Tempo').inputValue()} and ${await slide('Swing').inputValue()}`);

  step('one reverted, the other left; reverted too, the draft gone');
  await group.getByRole('checkbox', { name: 'Its tempo' }).check();
  await pane.getByRole('button', { name: /^Revert/ }).click();
  await till(`${play}/draft`, (t) => !!t && !t.includes('tempo') && t.includes('.swing": 0.6'));
  if ((await slide('Tempo').inputValue()) !== '1.1') fail.push(`the tempo reverted reads ${await slide('Tempo').inputValue()}`);
  await group.getByRole('checkbox', { name: 'Its swing' }).check();
  await pane.getByRole('button', { name: /^Revert/ }).click();
  await till(`${play}/draft`, (t) => t === undefined);
  await page.keyboard.press('Escape');

  step('changed again and kept: on the play, no draft left, none after a reload');
  await slide('Tempo').fill('0.9');
  await till(`${play}/draft`, (t) => !!t?.includes('.tempo": 0.9'));
  await perform.getByRole('button', { name: 'Keep as it plays now' }).click();
  await till(play, (t) => /tempo: 0\.9/.test(t ?? ''));
  await till(`${play}/draft`, (t) => t === undefined);
  await page.reload();
  await slide('Tempo').waitFor({ timeout: 20000 });
  if ((await slide('Tempo').inputValue()) !== '0.9') fail.push('the tempo kept is not the play’s after a reload');
  const open = await page.evaluate(async () => (await import('/src/app/drafts.svelte.ts')).drafts.all.map((x) => x.key));
  if (open.some((k) => k.startsWith(play))) fail.push(`still open after it was kept: ${open.join(', ')}`);

  step('an instrument’s cutoff turned: on its draft, turned so as it opens again');
  await page.goto(`http://localhost:${port}/#/instruments/instruments/seed/saw-bass`);
  const cutoff = page.getByRole('slider', { name: /cutoff/i }).first();
  await cutoff.waitFor({ timeout: 20000 });
  const first = await cutoff.getAttribute('aria-valuenow');
  await cutoff.focus();
  for (let i = 0; i < 3; i++) await cutoff.press('PageUp');
  const turned = await cutoff.getAttribute('aria-valuenow');
  if (turned === first) fail.push('the cutoff does not turn');
  const bass = 'instruments/seed/saw-bass';
  console.log(await till(`${bass}/draft`, (t) => /audition\.knobs.*cutoff/.test(t ?? '') || /audition\.knobs"?:/.test(t ?? '')));
  await anew(`instruments/${bass}`);
  await cutoff.waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
  if ((await cutoff.getAttribute('aria-valuenow')) !== turned) fail.push(`the cutoff opens at ${await cutoff.getAttribute('aria-valuenow')}, turned to ${turned}`);
  if (!(await text(`${bass}/draft`))) fail.push('the instrument’s draft went as its page opened');
  const listed = await page.evaluate(async () => {
    const { everyPage, listed } = await import('/src/app/remotes.svelte.ts');
    return everyPage().some((p) => p.name.endsWith('/draft') && listed(p));
  });
  if (listed) fail.push('a draft is in the lists');
  await shot(page, '3-instrument');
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
