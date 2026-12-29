// The EP-133's face and samples end to end (decision 047), run by hand, not by verify: it needs Chromium and takes about
// 25 s. Web MIDI is stubbed with the driver's model on "EP-133 KO II MIDI 1" (decision 112), around ep133-sysex's
// captures and holding three sounds, put on Web MIDI by tools/fakes/devices.mjs. The device is added as a page; its
// face stands with the group buttons A–D, the pads following the group chosen; its pads are read and where a drum
// score's drums land guessed from their sounds, a kick heard on its pad (decision 070); its samples are listed, one slot pulled
// alone, another played on its speaker and stopped, and a recording saved for it. SHOTS=<dir> keeps pictures.
//   node tools/ep-133/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { ep133Sent, fakeDevices, ramp } from '../fakes/devices.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
/** The file commands the device was sent, as `<op>` or `<op>:<node>` for PLAYBACK and METADATA. */
const fileOps = (page, from = 0) => page.evaluate((from) => window.__ep.ops.slice(from), from);

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, acceptDownloads: true });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  // project 1, group A: "." the snare, "0" the kick, "7" the hat
  await page.addInitScript(fakeDevices, [
    {
      driver: 'ep-133',
      latency: 0,
      options: {
        sounds: [
          { node: 1, name: 'kick', pcm: ramp(800, 3), crc: 11 },
          { node: 2, name: 'snare', pcm: ramp(600, 5), crc: 22 },
          { node: 7, name: 'hat', pcm: ramp(300, 7), crc: 33 },
        ],
        pads: { project: 1, pads: { 3210: 2, 3211: { slot: 1, level: 80, pan: -5 }, 3201: 7 } },
      },
    },
  ]);
  await page.addInitScript(ep133Sent);
  const parsed = (page, from) =>
    page.evaluate(async (from) => {
      const { parseMessage } = await import('/node_modules/@yggi/ep133-sysex/src/index.ts');
      return window.__ep.ops.slice(from).map((b) => {
        const m = parseMessage(b);
        const p = m.payload;
        return { op: p[0], node: p[0] === 5 ? (p[2] << 8) | p[3] : p[0] === 7 ? (p[2] << 8) | p[3] : undefined, action: p[0] === 5 ? p[1] : undefined };
      });
    }, from);

  step('the devices view, the EP-133 found and added');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/EP-133/)
    .first()
    .waitFor({ timeout: 30000 });
  // (added once its button can be pressed, the library open; added once the button is gone)
  const add = page.getByRole('button', { name: 'Add to the library' }).first();
  await add.waitFor({ timeout: 15000 });
  for (let i = 0; i < 100 && (await add.isDisabled().catch(() => false)); i++) await page.waitForTimeout(100);
  await add.click();
  await add.waitFor({ state: 'detached', timeout: 15000 });
  const name = await page.evaluate(() => [...document.querySelectorAll('a[href*="#/devices/"]')].map((a) => a.getAttribute('href')).find((h) => /ep-133/.test(h)));
  if (!name) throw new Error('no page for the EP-133');
  // each part of it a page of its own (decision 091): its face under Do, its drum map For it, its samples On it
  const at = (part) => page.goto(`http://localhost:${port}/${name}${part ? `/~${part}` : ''}`);
  await at('control');

  step('its face: the groups A–D as buttons, the pads following the group chosen');
  const groups = page.getByRole('radiogroup', { name: 'Choose' }).getByRole('radio');
  await groups.first().waitFor({ timeout: 10000 });
  const labels = await groups.allTextContents();
  if (labels.map((t) => t.trim()).join(' ') !== 'A B C D') fail.push(`group buttons: ${labels.join(' | ')}`);
  await shot(page, '1-face');
  await groups.nth(2).click();
  await page.waitForTimeout(200);
  if (!(await page.getByText('Group C').first().isVisible())) fail.push('the pads did not follow group C');
  await shot(page, '2-group-c');

  step('its voices offered on its Use › Setup: the groups’ pads and its keys (decisions 068, 160 and 181)');
  await at('control/remote/voices');
  {
    await page.locator('section[aria-label="Play it"]').waitFor({ timeout: 10000 });
    const voices = await page.locator('section[aria-label="Play it"]').getByRole('group', { name: 'Voice' }).getByRole('button').allTextContents();
    for (const want of ['Group A', 'Group D', 'Keys']) if (!voices.map((v) => v.trim()).includes(want)) fail.push(`the EP-133 is played as ${JSON.stringify(voices)}, no ${want}`);
  }

  step('played from its Use › Setup: a voice chosen, its pads on that voice’s channel (decisions 130 and 181)');
  await at('control/remote/voices');
  {
    const play = page.locator('section[aria-label="Play it"]');
    await play.getByRole('group', { name: 'Voice' }).getByRole('button', { name: 'Group B', exact: true }).click();
    const said = await play
      .getByText(/^In Group B of .*, on channel (\d+)/)
      .textContent({ timeout: 5000 })
      .catch(() => '');
    const channel = Number(/on channel (\d+)/.exec(said ?? '')?.[1]);
    if (!channel) fail.push(`the play panel does not say Group B's channel: ${said}`);
    // a group of pads drawn as its pads, the first (`.`) its group's lowest note: B's 48 (14.2)
    const pad = play
      .getByRole('group', { name: /^Group B of / })
      .getByRole('button')
      .first();
    const box = await pad.boundingBox();
    const before = await page.evaluate(() => window.__sent.length);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.9);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(200);
    const struck = await page.evaluate((n) => window.__sent.slice(n), before);
    if (struck[0]?.[0] !== (0x90 | (channel - 1)) || struck[0]?.[1] !== 48) fail.push(`Group B's first pad sent ${JSON.stringify(struck)}`);
    await shot(page, '2b-played');
  }

  step('where its drums land: the pads read, the map guessed from their sounds, a kick heard where it lands (decision 070)');
  {
    // where its drums land is on Edit › Samples (decisions 147 and 151)
    await at('edit/samples');
    const drums = page.getByRole('region', { name: 'Drums' });
    let from = (await fileOps(page)).length;
    await drums.getByRole('button', { name: 'Read the pads' }).click();
    const kick = drums.getByLabel('Kick plays', { exact: true });
    await kick.locator('option', { hasText: '0 · kick' }).waitFor({ state: 'attached', timeout: 10000 });
    const read = await parsed(page, from);
    if (read.some((x) => x.op !== 7 && x.op !== 1)) fail.push(`reading the pads sent ${read.map((x) => x.op).join(', ')}, not METADATA alone`);
    if (
      !(await drums
        .getByText('project 1')
        .isVisible()
        .catch(() => false))
    )
      fail.push('the pads are not said to be read from project 1');
    await drums.getByRole('button', { name: 'Guess from their sounds' }).click();
    const got = {
      kick: await kick.inputValue(),
      snare: await drums.getByLabel('Snare plays', { exact: true }).inputValue(),
      hat: await drums.getByLabel('Closed hat plays', { exact: true }).inputValue(),
    };
    if (JSON.stringify(got) !== JSON.stringify({ kick: '37', snare: '36', hat: '45' })) fail.push(`guessed ${JSON.stringify(got)}`);
    await drums.getByLabel('Open hat plays', { exact: true }).selectOption('none');
    const before = await page.evaluate(() => window.__ep.notes.length);
    await drums.getByRole('button', { name: 'Hear Kick where it lands' }).click();
    await page.waitForTimeout(100);
    const notes = await page.evaluate((n) => window.__ep.notes.slice(n), before);
    if (JSON.stringify(notes[0]) !== JSON.stringify([0x90, 37, 100])) fail.push(`the kick was heard as ${JSON.stringify(notes)}`);
    if (!(await drums.getByRole('button', { name: 'Hear Open hat where it lands' }).isDisabled())) fail.push('an open hat not played can still be heard');
    await shot(page, '2b-drums');
    // kept in this browser: the page again, the map as it was
    await page.reload();
    await page.getByRole('region', { name: 'Drums' }).getByLabel('Kick plays', { exact: true }).waitFor({ timeout: 15000 });
    if ((await page.getByRole('region', { name: 'Drums' }).getByLabel('Kick plays', { exact: true }).inputValue()) !== '37') fail.push('the map was not kept');
  }

  step('its Stage: four groups by note and its input, one effect they share, the compressor and the output, the pads read (cell-universe#442)');
  await at('');
  {
    const graph = page.getByRole('region', { name: 'Its graph' });
    await graph.waitFor({ timeout: 15000 });
    const from = (await fileOps(page)).length;
    await graph.getByRole('group', { name: 'Its graph’s view' }).getByRole('button', { name: 'Stage' }).click();
    const flow = graph.locator('[data-stage-graph]');
    await flow.getByText('3 pads with a sound').waitFor({ timeout: 15000 });
    const said = (await flow.innerText()).replace(/\s+/g, ' ');
    for (const want of ['Its pads and sequencer', 'MIDI in', 'Groups', 'Group D', 'notes 72–83', 'No sounds', 'Input', 'FX', 'Master compressor', 'Output'])
      if (!said.includes(want)) fail.push(`its Stage shows no "${want}": ${said}`);
    const read = await parsed(page, from);
    if (!read.length || read.some((x) => x.op !== 7 && x.op !== 1)) fail.push(`its Stage sent ${read.map((x) => x.op).join(', ') || 'nothing'}, not METADATA alone`);
    await flow.getByText('3 pads with a sound').click();
    const pads = page.getByRole('table', { name: 'Its pads' });
    await pads.waitFor({ timeout: 5000 });
    const rows = (await pads.locator('tbody tr').allInnerTexts()).map((t) => t.split(/\s+/).join(' '));
    if (JSON.stringify(rows) !== JSON.stringify(['. snare 100 0 oneshot', '0 kick 80 -5 oneshot', '7 hat 100 0 oneshot'])) fail.push(`group A's pads: ${JSON.stringify(rows)}`);
    await shot(page, '2c-flow');
  }

  step('its samples listed');
  await at('edit/samples');
  await page
    .getByRole('button', { name: 'More' })
    .first()
    .click()
    .catch(() => {});
  const list = page.getByRole('menuitem', { name: /List samples only/ }).or(page.getByRole('button', { name: /List samples only/ }));
  await list.first().click();
  await page.getByText('snare').first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
  // what it runs read by GREET and kept on its page (decision 077), said on its own page
  await at('');
  const firmware = page.locator('dd.firmware').first();
  await firmware.getByText('te-ep-133@2.5.1', { exact: true }).waitFor({ timeout: 10000 });
  if (!/\bread\b/.test(await firmware.innerText())) fail.push(`its firmware not said read: ${await firmware.innerText()}`);
  await shot(page, '3-listed');
  await at('edit/samples');

  step('one slot pulled alone');
  let from = (await fileOps(page)).length;
  await page.getByRole('button', { name: 'Pull 002' }).click();
  await page.getByRole('link', { name: 'snare' }).first().waitFor({ timeout: 10000 });
  const pulled = await parsed(page, from);
  const named = [...new Set(pulled.filter((x) => x.op === 7).map((x) => x.node))];
  if (named.join() !== '2') fail.push(`metadata asked of ${named.join(', ')}, not 2 alone`);
  if (!(await page.getByText('hat').first().isVisible())) fail.push('slot 007 lost its name after pulling 002');
  await shot(page, '4-pulled-one');

  step('a slot played on its speaker, and stopped');
  from = (await fileOps(page)).length;
  await page.getByRole('button', { name: /Play 007 on/ }).click();
  await page.getByRole('button', { name: /Stop 007 on/ }).waitFor({ timeout: 5000 });
  // the app's one playback says it (decision 067), stopped from its own button
  const bar = await page
    .locator('header.bar [aria-label="Playing"]')
    .textContent()
    .catch(() => '');
  if (!/Slot 007/.test(bar ?? '')) fail.push(`the bar says ${JSON.stringify(bar)} while slot 007 plays`);
  await page.getByRole('button', { name: /Stop 007 on/ }).click();
  await page.getByRole('button', { name: /Play 007 on/ }).waitFor({ timeout: 5000 });
  const plays = (await parsed(page, from)).filter((x) => x.op === 5).map((x) => `${x.action}:${x.node}`);
  if (plays.join() !== '1:7,2:7') fail.push(`PLAYBACK sent ${plays.join(', ')}, not START 7 then STOP 7`);
  const writes = (await parsed(page, 0)).filter((x) => x.op === 2 || x.op === 6);
  if (writes.length) fail.push(`${writes.length} PUT or DELETE sent`);

  step('the pulled recording saved for the EP-133');
  await page.getByRole('link', { name: 'snare' }).first().click();
  await page.getByRole('heading', { name: /snare/i }).first().waitFor({ timeout: 10000 });
  await page
    .getByRole('button', { name: 'More' })
    .first()
    .click()
    .catch(() => {});
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.getByText('Save for EP-133 K.O. II').first().click()]);
  if (!/-46875\.wav$/.test(file.suggestedFilename())) fail.push(`saved as ${file.suggestedFilename()}`);
  await shot(page, '5-recording');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
