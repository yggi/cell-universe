// The Circuit Tracks' face and working memory end to end (decision 045), run by hand, not by verify: it needs Chromium and
// takes about 20 s. Web MIDI is stubbed with the driver's model on "Circuit Tracks MIDI" (decision 112): a patch per synth,
// the Current Patch Dump Request answered and Replace Current Patch taken (Programmer's Reference Guide v3, pp. 13–14),
// a track chosen on it said as NC Editor's script reads (F0 00 20 29 01 64 04 03 <track> F7), and its loaded pack's
// samples served over the file protocol as Circuit Hacks reads it. The device is added as a page;
// its face, its synths and the patch editor are checked; a track chosen on the device is followed; a patch is loaded.
// SHOTS=<dir> keeps pictures.
//   node tools/circuit-tracks/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { CIRCUIT_TRACKS, fakeDevices } from '../fakes/devices.mjs';
import { keepNow } from '../setups/keep-now.mjs';
import { choose, offeredBy } from '../pick.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, CIRCUIT_TRACKS);

  step('the devices view, the Circuit Tracks found');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/Circuit Tracks/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 30000 });
  await shot(page, '1-devices');
  // (the device added once its button can be pressed, the library open; added once the button is gone)
  const add = page.getByRole('button', { name: 'Add to the library' }).first();
  await add.waitFor({ timeout: 15000 });
  for (let i = 0; i < 100 && (await add.isDisabled().catch(() => false)); i++) await page.waitForTimeout(100);
  await add.click();
  await add.waitFor({ state: 'detached', timeout: 15000 });
  await shot(page, '2-added');

  step('its page: the face, the synths read, the editor');
  // each part of it a page of its own (decisions 091, 134 and 147): what its synths hold on the patch editor's cards, its face under Use
  const at = (part) => page.goto(`http://localhost:${port}/#/devices/devices/circuit-tracks${part ? `/~${part}` : ''}`);
  await at('edit/voices/ct-editor');
  await page.getByText('Wobble Bass').first().waitFor({ timeout: 20000 });
  await page.getByText('Glass Pad').first().waitFor({ timeout: 5000 });
  await at('control/ct-face');
  await page.waitForTimeout(500);
  await shot(page, '3-page');
  const dumps = await page.evaluate(() => window.__sent.filter((b) => b[6] === 64).length);
  if (dumps < 2) fail.push(`expected both synths read, ${dumps} dump requests`);

  step('its MIDI templates on Edit › MIDI › Templates: read with a Read, each knob what it sends, one kept as a page');
  {
    await at('edit/controls/templates');
    // read already as it connected (decision 173), else read here
    const tab8 = page.getByRole('tab', { name: '8' });
    if (
      !(await tab8.waitFor({ timeout: 3000 }).then(
        () => true,
        () => false,
      ))
    )
      await page.getByRole('button', { name: 'Read it' }).click();
    await tab8.waitFor({ timeout: 20000 });
    await page.getByRole('cell', { name: 'CC 74' }).waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'Keep as a page…' }).click();
    await page.getByRole('button', { name: 'Keep', exact: true }).click();
    await page.getByText('Kept as').waitFor({ timeout: 10000 });
    // the page put back on the device as template 3 (decision 225), what it holds kept first
    await page.getByRole('button', { name: /^Put .* on Circuit Tracks/ }).click();
    const d = page.getByRole('dialog');
    await d.getByText('3', { exact: true }).click();
    await d.getByRole('button', { name: 'Next', exact: true }).click();
    await d.getByRole('button', { name: 'Replace', exact: true }).click();
    await page
      .getByText(/ is MIDI template 3 of Circuit Tracks/)
      .first()
      .waitFor({ timeout: 10000 });
    const put = await page.evaluate(() => window.__sent.filter((b) => b[6] === 7 && b[8] === 0x45).map((b) => b[10]));
    if (put.join() !== '2') fail.push(`one template put, as the third: ${put}`);
    await shot(page, '3b-templates');
  }

  step("the MIDI log's Learn naming what it already knows: a driver's control, a template's knob, and nothing for the unknown");
  {
    await page.goto(`http://localhost:${port}/#/midi`);
    await page.getByRole('button', { name: 'Learn controls' }).click();
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      window.__fakes.emit('circuit-tracks', [0xb0, 74, 40]);
      window.__fakes.emit('circuit-tracks', [0xb2, 74, 90]);
      window.__fakes.emit('circuit-tracks', [0xb5, 20, 3]);
    });
    const learn = page.getByRole('region', { name: 'Learn' });
    await learn.getByText('Filter · Frequency').waitFor({ timeout: 5000 });
    await learn.getByText(/Knob 8 \(MIDI templates/).waitFor({ timeout: 5000 });
    if ((await learn.getByRole('button', { name: 'Rename…' }).count()) !== 2) fail.push('the two known controls offered Rename…');
    if ((await learn.getByRole('button', { name: 'Name…', exact: true }).count()) !== 1) fail.push('the unknown control offered Name…');
    await shot(page, '3c-learn');
    await page.getByRole('button', { name: 'Learn controls' }).click();
  }

  step("its samples, shared with every sampler (decision 047): the loaded pack's listed, then pulled, in one file session each, opened and closed");
  {
    await at('edit/voices/samples');
    const files = () => window.__sent.filter((b) => b[6] === 3).map((b) => b[7]);
    await page
      .getByRole('button', { name: 'More' })
      .first()
      .click()
      .catch(() => {});
    await page
      .getByRole('menuitem', { name: /List samples only/ })
      .or(page.getByRole('button', { name: /List samples only/ }))
      .first()
      .click();
    await page.getByText('Hat', { exact: true }).first().waitFor({ timeout: 15000 });
    await page.waitForFunction(() => window.__sent.some((b) => b[6] === 3 && b[7] === 0x41), null, { timeout: 15000 });
    const listed = await page.evaluate(files);
    if (listed.filter((c) => c === 0x40).length !== 1 || listed[listed.length - 1] !== 0x41) fail.push(`listing: one session opened and closed, saw ${JSON.stringify(listed)}`);
    if (listed.includes(0x01)) fail.push('listing read a file');
    await page.getByRole('button', { name: 'Pull samples' }).first().click();
    await page.getByRole('link', { name: 'Kick' }).first().waitFor({ timeout: 15000 });
    await page.waitForFunction((n) => window.__sent.filter((b) => b[6] === 3 && b[7] === 0x41).length > n, 1, { timeout: 15000 });
    const pulled = (await page.evaluate(files)).slice(listed.length);
    if (pulled.filter((c) => c === 0x01).length !== 2) fail.push(`both samples read once, saw ${JSON.stringify(pulled)}`);
    if (pulled.filter((c) => c === 0x40).length !== 1 || pulled[pulled.length - 1] !== 0x41) fail.push(`pulling: one session opened and closed, saw ${JSON.stringify(pulled)}`);
    await shot(page, '3a-samples');
    await at('control/ct-face');
    await page.waitForTimeout(500);
  }

  step('one row of parts, the tiers as icons, the open tier its tools; the face full screen, nothing scrolled; the page not zoomed (decision 134)');
  {
    const row = page.getByRole('navigation', { name: 'Its tiers' });
    // a tier drawn as its icon, named by its label (decision 135)
    const tabs = await row.getByRole('link').evaluateAll((as) => as.map((a) => (a.getAttribute('aria-label') ?? a.textContent ?? '').trim()));
    for (const want of ['Circuit Tracks', 'Play', 'Remote', 'Start · stop', 'Edit', 'Manage'])
      if (!tabs.includes(want)) fail.push(`the parts' row has no ${want}: ${tabs.join(' | ')}`);
    // a tier is a page itself or opens its first (decision 215), Play's its inside with its Remote a tab beside it (decision 214), and what is open says its name
    const open = await row.locator('a[aria-current="page"]').innerText();
    if (open.trim() !== 'Remote') fail.push(`the open tier not named: ${open}`);
    if (tabs.includes('Voices')) fail.push('Edit’s pages laid out while Play is open');
    if (await page.getByRole('tablist', { name: 'Its tools' }).count()) fail.push('a second row of tabs under the parts');
    await page.getByRole('button', { name: 'Full screen' }).click();
    const whole = page.getByRole('dialog', { name: 'Circuit Tracks', exact: true });
    await whole.waitFor({ timeout: 5000 });
    const fits = await whole.evaluate((d) => {
      const r = d.getBoundingClientRect();
      const scrolls = [d, ...d.querySelectorAll('*')].some(
        (e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY !== 'hidden' && getComputedStyle(e).overflowY !== 'visible',
      );
      const face = d.querySelector('.face')?.getBoundingClientRect();
      return { full: r.width >= innerWidth - 1 && r.height >= innerHeight - 1, scrolls, inside: !!face && face.bottom <= innerHeight + 1 && face.right <= innerWidth + 1 };
    });
    if (!fits.full || fits.scrolls || !fits.inside) fail.push(`the face full screen: ${JSON.stringify(fits)}`);
    await shot(page, '3b-full');
    await page.keyboard.press('Escape');
    await whole.waitFor({ state: 'hidden', timeout: 5000 });
    const zoom = await page.evaluate(() => {
      const wheel = (el) => {
        const e = new WheelEvent('wheel', { ctrlKey: true, deltaY: -10, bubbles: true, cancelable: true });
        el.dispatchEvent(e);
        return e.defaultPrevented;
      };
      const zoomable = document.createElement('div');
      zoomable.dataset.zoomable = '';
      document.body.append(zoomable);
      const out = {
        page: wheel(document.querySelector('main') ?? document.body),
        zoomable: wheel(zoomable),
        touch: getComputedStyle(document.querySelector('nav') ?? document.body).touchAction,
      };
      zoomable.remove();
      return out;
    });
    if (!zoom.page || zoom.zoomable || zoom.touch !== 'pan-x pan-y') fail.push(`the page zoomed or what zooms itself refused: ${JSON.stringify(zoom)}`);
  }

  step('a track chosen on the device: Drum 2');
  await page.evaluate(() => window.__fakes.operate('circuit-tracks', { kind: 'track', track: 'drum2' }));
  await page.waitForTimeout(400);
  const checked = await page.getByRole('radio', { checked: true }).allTextContents();
  if (!checked.some((t) => /Drum 2/.test(t))) fail.push(`Drum 2 not chosen after the device said so: ${checked.join(' | ')}`);
  await shot(page, '4-drum2');

  step('Synth 2 chosen on the face, a field edited live');
  await page
    .getByRole('radio', { name: /Synth 2/ })
    .first()
    .click();
  await page.waitForTimeout(300);
  await shot(page, '5-synth2');
  await at('edit/voices/ct-editor');
  const editor = page.locator('section.synth-editor');
  await editor.waitFor({ timeout: 10000 });
  const before = await page.evaluate(() => window.__sent.length);
  const slider = editor.getByRole('slider').first();
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);
  const live = await page.evaluate((n) => window.__sent.slice(n), before);
  if (!live.some((b) => (b[0] & 0xf0) === 0xb0 && (b[0] & 0x0f) === 1)) fail.push(`no CC on channel 2 after a field moved: ${JSON.stringify(live)}`);
  await editor
    .getByText('edited')
    .first()
    .waitFor({ timeout: 2000 })
    .catch(() => fail.push('the synth not marked edited'));
  // (listed with every page's open changes, kept and reverted here alone: the list sends nothing to the device, #466)
  const listed = await page.evaluate(async () => {
    const { drafts } = await import('/src/app/drafts.svelte.ts');
    const x = drafts.all.find((d) => d.key.endsWith('#synth 2'));
    if (!x) return 'not listed';
    const sent = window.__sent.length;
    drafts.revert(new Set(x.changes.map((c) => c.id)));
    await new Promise((r) => setTimeout(r, 300));
    return x.draft?.set ? 'revertable from the list' : window.__sent.length !== sent ? 'the list sent to the device' : `${x.changes.length} listed`;
  });
  if (!/^\d+ listed$/.test(listed) || listed.startsWith('0')) fail.push(`Synth 2's edit in the open changes: ${listed}`);
  await page.setViewportSize({ width: 1440, height: 3000 });
  await page.waitForTimeout(300);
  await shot(page, '7-edited');
  await page.locator('section.synth-editor').getByText('Mod matrix', { exact: true }).click();
  await shot(page, '8-matrix');
  await page.locator('section.synth-editor').getByText('Macros', { exact: true }).click();
  await shot(page, '9-macros');
  await page.setViewportSize({ width: 1440, height: 1000 });

  step('a new patch, its page, loaded into Synth 1 from its play panel at once, then played on its keys, auto-play offered only then (decisions 073, 123 and 125)');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.getByRole('button', { name: /New Circuit Tracks patch/ }).click();
  const play = page.locator('section[aria-label="Play it"]');
  await play.getByText(/^Not loaded on Circuit Tracks/).waitFor({ timeout: 10000 });
  if (await play.getByRole('group', { name: /on Synth/ }).count()) fail.push('keys shown before the patch is loaded');
  if (await play.getByRole('group', { name: 'Auto-play' }).count()) fail.push('auto-play offered before the patch is loaded');
  if (await page.getByRole('toolbar', { name: 'Actions' }).getByRole('button', { name: 'Hear', exact: true }).count()) fail.push('Hear offered before the patch is loaded');
  if (
    await page
      .getByRole('toolbar', { name: 'Actions' })
      .getByRole('button', { name: /^Load into Synth/ })
      .count()
  )
    fail.push('the head offers the load the play panel offers');
  await shot(page, '10-patch-page');
  const sentBefore = await page.evaluate(() => window.__sent.length);
  await play.getByRole('button', { name: 'Load into Synth 1', exact: true }).click();
  await play
    .getByText(/^In Synth 1 of Circuit Tracks, on channel 1/)
    .waitFor({ timeout: 10000 })
    .catch(() => fail.push('the play panel does not say Synth 1 holds it'));
  const loads = await page.evaluate((n) => window.__sent.slice(n).filter((b) => b.length === 350 && b[6] === 0 && b[7] === 0).length, sentBefore);
  if (loads !== 1) fail.push(`expected one Replace Current Patch to synth 1, saw ${loads}`);
  await page
    .getByText(/Synth 1 of Circuit Tracks plays it/)
    .waitFor({ timeout: 5000 })
    .catch(() => fail.push('the page does not say Synth 1 plays it'));
  const newPatch = page.url();
  const keys = play.getByRole('group', { name: /on Synth 1$/ });
  await keys.waitFor({ timeout: 5000 }).catch(() => fail.push('no keys once it is loaded'));
  // (its score chosen in its ministage's Input row, drawn once its audition is staged, decision 190)
  await play
    .getByRole('group', { name: 'Auto-play' })
    .waitFor({ timeout: 10000 })
    .catch(() => fail.push('no auto-play once it is loaded'));
  const beforeKeys = await page.evaluate(() => window.__sent.length);
  const c4 = keys.getByRole('button', { name: 'C4', exact: true });
  // (the keyboard takes the pointer, not its keys: pressed where C4 is, low on it, where no black key reaches)
  const box = await c4.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.9);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(200);
  const struck = await page.evaluate((n) => window.__sent.slice(n), beforeKeys);
  if (struck.length !== 2 || struck[0][0] !== 0x90 || struck[0][1] !== 60 || struck[1][0] !== 0x80 || struck[1][1] !== 60)
    fail.push(`C4 on its keys sent ${JSON.stringify(struck)}, not a note on and off on channel 1`);
  if (!(await page.getByRole('toolbar', { name: 'Actions' }).getByRole('button', { name: 'Load into Synth 1', exact: true }).count()))
    fail.push('once loaded, the head offers no load again');
  await shot(page, '12-loaded');

  step('a field of the loaded patch moved on its page and Reset: the slider and Synth 1 both back where the page has it');
  const own = page.locator('.patch-page');
  const field = own.getByRole('slider').first();
  const was = await field.inputValue();
  const beforeMove = await page.evaluate(() => window.__sent.length);
  await field.focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(400);
  const moved = await page.evaluate((n) => window.__sent.slice(n), beforeMove);
  if (!moved.length) fail.push('a field moved on the loaded patch sent nothing to Synth 1');
  const beforeReset = await page.evaluate(() => window.__sent.length);
  await own.getByRole('button', { name: 'Reset' }).click();
  await page.waitForTimeout(400);
  const reset = await page.evaluate((n) => window.__sent.slice(n), beforeReset);
  if (!reset.length) fail.push('Reset put the slider back but sent nothing to Synth 1');
  if ((await own.getByRole('slider').first().inputValue()) !== was) fail.push('Reset did not put the slider back');

  step('its Voices: what its synths hold beside the patch pages, the new one loaded into Synth 2 from its row (decisions 130 and 219)');
  await at('edit/voices');
  // grouped by category with nothing searched, then found by a search, kept for the device (decision 165)
  await page
    .getByRole('table', { name: /^Patches in the library: / })
    .first()
    .waitFor({ timeout: 10000 });
  const finder = page.getByRole('search', { name: 'Find a patch' });
  if (!(await finder.getByRole('group', { name: 'Category' }).count()) && !(await finder.getByRole('group', { name: 'Tag' }).count()))
    console.log('… (one category and no tags among the patches: no facet chips to show)');
  await finder.getByRole('searchbox').fill('Initial');
  const rows = page.getByRole('table', { name: 'Patches in the library', exact: true });
  await rows.waitFor({ timeout: 10000 });
  if (!(await rows.locator('svg.cell-ui-patchicon').count())) fail.push('the patch rows draw no patch icon');
  const row = rows.getByRole('row').filter({ hasText: 'Initial' }).first();
  const beforeRow = await page.evaluate(() => window.__sent.length);
  await row.getByRole('button', { name: 'Synth 2', exact: true }).click();
  const askLoad = page.getByRole('button', { name: 'Load', exact: true });
  if (await askLoad.isVisible({ timeout: 1000 }).catch(() => false)) await askLoad.click();
  await page.locator('section[aria-label="Synth 2"]').getByText('loaded from Initial').waitFor({ timeout: 10000 });
  const rowLoads = await page.evaluate((n) => window.__sent.slice(n).filter((b) => b.length === 350 && b[6] === 0 && b[7] === 1).length, beforeRow);
  if (rowLoads !== 1) fail.push(`expected one Replace Current Patch to Synth 2 from the row, saw ${rowLoads}`);
  await shot(page, '13-patches');
  const keptFind = await page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith('cell-universe.ct-patches.'))
      .map((k) => localStorage.getItem(k)),
  );
  if (!keptFind.some((v) => v?.includes('"query":"Initial"'))) fail.push(`the patch search is not kept for the device: ${JSON.stringify(keptFind)}`);
  await page.getByRole('search', { name: 'Find a patch' }).getByRole('button', { name: 'Clear' }).click();

  step(
    'Play, its programs under its synths’ faces (decisions 153 and 214): Synth 2 to patch 7, warned and kept first as a page, then its program change; Synth 1 told not to warn again',
  );
  await at('control/play');
  const part = (name) => page.locator('section[aria-label="Play it"]').getByRole('group', { name: 'Voice' }).getByRole('button', { name, exact: true }).click();
  const everyProgram = () => page.locator('details.loads:not([open]) > summary').click();
  await part('Synth 2');
  await everyProgram();
  await page.getByLabel('Synth 2 patch to load').selectOption({ label: '7' });
  const beforeProg = await page.evaluate(() => window.__sent.length);
  await page.locator('.program').filter({ hasText: 'Synth 2 patch' }).getByRole('button', { name: 'Load' }).click();
  const warn = page.getByRole('dialog').filter({ hasText: 'Load Synth 2 patch 7' });
  await warn.waitFor({ timeout: 5000 });
  if (!/changes to it not saved on the Circuit Tracks are lost/.test(await warn.innerText())) fail.push('the warning says what loading a patch loses');
  await warn.getByText('Keep first, then load').click();
  await warn.getByRole('button', { name: 'Load', exact: true }).click();
  const title = page.getByRole('dialog').filter({ hasText: 'Keep Synth 2’s patch' });
  await title.waitFor({ timeout: 10000 });
  await title.getByRole('button', { name: 'Keep', exact: true }).click();
  await page.waitForFunction((n) => window.__sent.slice(n).some((b) => b.length === 2 && b[0] === 0xc1), beforeProg, { timeout: 10000 });
  const prog = await page.evaluate((n) => window.__sent.slice(n).filter((b) => b.length === 2), beforeProg);
  if (JSON.stringify(prog) !== JSON.stringify([[0xc1, 6]])) fail.push(`Synth 2's program change: ${JSON.stringify(prog)}`);
  await part('Synth 1');
  if (await page.locator('details.loads:not([open])').count()) await everyProgram();
  await page.locator('.program').filter({ hasText: 'Synth 1 patch' }).getByRole('button', { name: 'Load' }).click();
  await warn
    .or(page.getByRole('dialog').filter({ hasText: 'Load Synth 1 patch' }))
    .first()
    .waitFor({ timeout: 5000 });
  await page.getByRole('dialog').getByText('Load, and don’t warn again').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Load', exact: true }).click();
  const beforeQuiet = await page.evaluate(() => window.__sent.length);
  await page.locator('.program').filter({ hasText: 'Synth 1 patch' }).getByRole('button', { name: 'Load' }).click();
  await page.waitForTimeout(300);
  if ((await page.getByRole('dialog').count()) !== 0) fail.push('Synth 1 warned again after being told not to');
  const quiet = await page.evaluate((n) => window.__sent.slice(n).filter((b) => b.length === 2), beforeQuiet);
  if (JSON.stringify(quiet) !== JSON.stringify([[0xc0, 0]])) fail.push(`Synth 1's program change, unwarned: ${JSON.stringify(quiet)}`);
  await shot(page, '13-programs');

  step('Edit › Settings (decision 153): its clock switches set on the device, MIDI Clock Rx said off, nothing sent');
  await at('manage/menus');
  const beforeSay = await page.evaluate(() => window.__sent.length);
  await page.getByLabel('What MIDI Clock Rx is set to on Circuit Tracks').selectOption({ label: 'off' });
  await page
    .getByRole('row')
    .filter({ hasText: 'MIDI Clock Rx' })
    .getByText(/said at/)
    .waitFor({ timeout: 5000 });
  if ((await page.evaluate(() => window.__sent.length)) !== beforeSay) fail.push('saying a setting sent something');
  await shot(page, '13-settings');

  step("a setup loading Synth 2's patch 5: a load row for each synth, asked once, its program change sent (decision 074)");
  await keepNow(page, port, 'Jam');
  // its loads on Use › Settings (decision 152)
  await page.evaluate(() => (location.hash = '#/setups/setups/jam/~settings'));
  await page.getByLabel("Circuit Tracks · Synth 1 patch's slot to recall").waitFor({ timeout: 5000 });
  await page.getByLabel("Circuit Tracks · Synth 2 patch's slot to recall").selectOption({ label: 'Synth 2 patch 5' });
  await page.getByText('recalls Synth 2 patch 5').waitFor({ timeout: 5000 });
  const beforeJam = await page.evaluate(() => window.__sent.length);
  await page.getByRole('button', { name: 'Load Jam' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Load', exact: true }).click();
  await page.getByText('Loaded Jam.').first().waitFor({ timeout: 5000 });
  const jam = await page.evaluate((n) => window.__sent.slice(n), beforeJam);
  if (JSON.stringify(jam) !== JSON.stringify([[0xc1, 4]])) fail.push(`the setup's load sent: ${JSON.stringify(jam)}`);
  const patch5 = await page.evaluate(() => window.__fakes.state('circuit-tracks').values['synth2.patch']?.value);
  if (patch5 !== 4) fail.push(`the device holds Synth 2's patch 5 after the load (decision 112): ${patch5}`);
  await shot(page, '13-jam');

  step(
    "Jam's Synth 2 then given the library's patch page whole: asked once, Synth 2 read and kept first, one Replace Current Patch, undone by loading back what it played (cell-universe#93)",
  );
  const patchTitle = (await offeredBy(page.getByLabel("Circuit Tracks · Synth 2 patch's preset"))).filter((t) => t !== 'No preset');
  if (!patchTitle.includes('Initial')) fail.push(`the new patch page offered for Synth 2: ${JSON.stringify(patchTitle)}`);
  patchTitle.unshift('Initial');
  await choose(page.getByLabel("Circuit Tracks · Synth 2 patch's preset"), patchTitle[0]);
  await page.getByText(`loads ${patchTitle[0]} whole into Synth 2`).waitFor({ timeout: 5000 });
  const beforeWhole = await page.evaluate(() => window.__sent.length);
  await page.getByRole('button', { name: 'Load Jam' }).click();
  await page.getByRole('dialog').getByText(`then loads ${patchTitle[0]} whole into Synth 2`).waitFor({ timeout: 5000 });
  await page.getByRole('dialog').getByRole('button', { name: 'Load', exact: true }).click();
  await page.getByText('Loaded Jam.').first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
  const whole = await page.evaluate((n) => window.__sent.slice(n), beforeWhole);
  const replaces = (ms) => ms.filter((b) => b.length === 350 && b[6] === 0 && b[7] === 1);
  if (JSON.stringify(whole[0]) !== JSON.stringify([0xc1, 4])) fail.push(`the recall first: ${JSON.stringify(whole[0])}`);
  if (replaces(whole).length !== 1) fail.push(`one Replace Current Patch into Synth 2, saw ${replaces(whole).length}`);
  const snapshots = await page.evaluate(async () => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const out = [];
    for await (const [name] of (await dir.getDirectoryHandle('snapshots')).entries()) out.push(name);
    return out;
  });
  if (snapshots.filter((n) => n.endsWith('.md')).length < 2) fail.push(`what Synth 2 played kept as a snapshot first: ${snapshots.join(', ')}`);
  const beforeUndo = await page.evaluate(() => window.__sent.length);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(1500);
  const undone = await page.evaluate((n) => window.__sent.slice(n), beforeUndo);
  if (replaces(undone).length !== 1) fail.push(`the undo loads back what Synth 2 played, one Replace Current Patch: saw ${replaces(undone).length}`);
  await shot(page, '14-whole');

  step('after a reload, a fresh unit’s synths read on a patch’s page: Synth 2 found by its kept page, Synth 1, its own page gone, by its sound on a page of another name (#220)');
  const kept = async (prefix, drop = false) =>
    page.evaluate(
      async ([prefix, drop]) => {
        const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
        const dir = await (await lib.getDirectoryHandle('instruments')).getDirectoryHandle('circuit-tracks');
        const out = [];
        for await (const [name] of dir.entries()) if (name.startsWith(prefix)) out.push(name);
        if (drop) for (const name of out) await dir.removeEntry(name);
        return out.filter((n) => n.endsWith('.md')).map((n) => n.slice(0, -3));
      },
      [prefix, drop],
    );
  // Synth 1 kept as Wobble Bass earlier: that page taken away, so only a page of its sound under another name is left
  await kept('wobble-bass', true);
  await page.reload();
  const says = async () => ((await page.locator('main').innerText()).match(/Synth[^\n]*plays? it/) ?? [''])[0];
  const somePageSays = async (names, re) => {
    for (const name of names) {
      await page.goto(newPatch.replace(/[^/]+$/, name));
      for (let i = 0; i < 60; i++) {
        if (re.test(await says())) return true;
        await page.waitForTimeout(150);
      }
    }
    return false;
  };
  if (!(await somePageSays(await kept('glass-pad'), /Synth (1 and )?2 of Circuit Tracks plays? it/))) fail.push('after a reload, no Glass Pad page says Synth 2 plays it');
  // (no page holds Wobble Bass's bytes now: the first page of its sound is taken, whatever its name)
  if (!(await somePageSays(await kept(''), /Synth 1( and 2)? of Circuit Tracks plays? it/)))
    fail.push('after a reload, no page of Wobble Bass’s sound under another name says Synth 1 plays it');
  await shot(page, '15-reloaded');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
