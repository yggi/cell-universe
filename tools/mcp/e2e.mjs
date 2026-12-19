// The agent bridge end to end (decision 057), by hand, not by verify (about 20 s): Vite serves the app, the bridge is
// started as an agent's client starts it and spoken to over its stdio, the tab is linked from Settings → Agent in
// headless Chromium, each tool is called and answered from the tab, a wrong argument is said; the agent writes a note,
// tags it twice and undoes the second, refused the first since it changed after, makes a crate the person's Ctrl Z
// takes away again (decision 062); the seed's band performed on this browser, stopped, kept as a performance and
// performed from it, its bass instrument showing it as related (decision 069); a reload links again, and Unlink takes the tools away.
//   node tools/mcp/e2e.mjs

import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { watcher } from '../watch.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));

// the bridge, as a client starts it: its stdio is MCP
const bridgePort = 47200 + Math.floor(Math.random() * 500);
const config = join(mkdtempSync(join(tmpdir(), 'bridge-')), 'bridge.json');
const bridge = spawn(process.execPath, ['tools/mcp/bridge.mjs'], {
  env: { ...process.env, CELL_UNIVERSE_PORT: String(bridgePort), CELL_UNIVERSE_CONFIG: config },
  stdio: ['pipe', 'pipe', 'pipe'],
});
const got = [];
let out = '';
bridge.stdout.setEncoding('utf8').on('data', (c) => {
  out += c;
  for (let at; (at = out.indexOf('\n')) >= 0; out = out.slice(at + 1)) got.push(JSON.parse(out.slice(0, at)));
});
let err = '';
bridge.stderr.setEncoding('utf8').on('data', (c) => (err += c));
const waitFor = async (find, what, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 25))) {
    const v = find();
    if (v !== undefined) return v;
  }
  throw new Error(`no ${what}`);
};
let nextId = 1;
const rpc = (method, params) => {
  const id = nextId++;
  bridge.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }) + '\n');
  return waitFor(() => got.find((m) => m.id === id), `answer to ${method}`);
};
const call = async (name, args = {}) => (await rpc('tools/call', { name, arguments: args })).result;
const changes = () => got.filter((m) => m.method === 'notifications/tools/list_changed').length;
const toolNames = async () => (await rpc('tools/list')).result.tools.map((t) => t.name);

const code = (await waitFor(() => /the code is (\S+)/.exec(err) ?? undefined, 'the bridge listening'))[1];
await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e', version: '0' } });
bridge.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
check((await toolNames()).join() === 'cell_universe_status', 'before a tab links, the bridge lists only its status');

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const watched = watcher();
const browser = watched.browser(await chromium.launch(watched.launch()));
try {
  const page = watched.page(await browser.newPage({ viewport: { width: 1280, height: 1000 } }));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.goto(`http://localhost:${port}/#/settings/agent`);
  await page.getByText('Everything is at its default').waitFor({ timeout: 30000 });

  const group = page.locator('#settings-agent');
  await group.getByLabel('Port').fill(String(bridgePort));
  await group.getByLabel('Code').fill(code);
  let before = changes();
  await group.getByRole('button', { name: 'Link', exact: true }).click();
  await group.getByText('Linked: the agent can use this tab’s tools.').waitFor({ timeout: 10000 });
  await waitFor(() => (changes() > before ? true : undefined), 'list_changed as the tab sends its tools');
  const names = await toolNames();
  check(
    [
      'library_overview',
      'status_read',
      'library_query',
      'library_page',
      'devices',
      'tag_pages',
      'write_note',
      'make_crate',
      'add_to_crate',
      'compose_pack',
      'library_changes',
      'undo_change',
      'score_parts',
      'perform_score',
      'stop_playing',
      'keep_performance',
      'clock_read',
      'clock_set',
      'clock_run',
    ].every((n) => names.includes(n)),
    `the tab's tools are listed: ${names.join(', ')}`,
  );

  const lamps = await call('status_read');
  check(!lamps.isError && /"id": ?"midi"/.test(lamps.content[0].text) && /"state"/.test(lamps.content[0].text), 'status_read reads the lamps');
  const overview = await call('library_overview');
  check(!overview.isError && /"places"/.test(overview.content[0].text), 'library_overview reads the library');
  const views = await call('library_query', { query: 'page where name ~ "views/" order by name limit 3 select folder' });
  check(!views.isError && /pages answer it/.test(views.content[0].text) && /"views\/[a-z]+"/.test(views.content[0].text), 'library_query runs a query over the pages');
  const bad = await call('library_query', { query: 'sounds' });
  check(bad.isError && /can’t be read/.test(bad.content[0].text), 'a query it can’t read is said');
  const missing = await call('library_query', {});
  check(missing.isError && /query is missing/.test(missing.content[0].text), 'a missing argument is said');
  const view = await call('library_page', { name: 'views/recordings' });
  check(!view.isError && /```query/.test(view.content[0].text), 'library_page gives a page’s body');
  const near = await call('library_page', { name: 'views/recording' });
  check(near.isError && /Nearest: .*views\/recordings/.test(near.content[0].text), 'a page that isn’t there is answered with the nearest');
  const devs = await call('devices');
  check(!devs.isError && /devices are plugged in/.test(devs.content[0].text), 'devices reads the devices');
  check(/answered 8 calls, the last devices/.test(await group.innerText()), 'the tab shows what it answered');

  // ── what changes the library, each change in its one history (decision 062) ─────────────────────────────────────
  const field = (r, key) => new RegExp(`"${key}": ?"?([^",\n]+)"?`).exec(r.content[0].text)?.[1];
  const wrote = await call('write_note', { title: 'Ideas', body: 'Kicks to try.' });
  const note = field(wrote, 'name');
  check(!wrote.isError && note === 'notes/ideas' && field(wrote, 'change'), 'write_note writes a note and names its change');
  const tagged = await call('tag_pages', { pages: [note], add: ['idea'] });
  const later = await call('tag_pages', { pages: [note], add: ['later'] });
  const refused = await call('undo_change', { id: Number(field(tagged, 'change')) });
  check(refused.isError && /changed since/.test(refused.content[0].text), 'undo_change refuses a change whose files were changed since');
  const undone = await call('undo_change', { id: Number(field(later, 'change')) });
  const read = await call('library_page', { name: note });
  check(!undone.isError && /idea/.test(read.content[0].text) && !/later/.test(read.content[0].text), 'and undoes the latest, its tag gone and the first kept');
  const crate = await call('make_crate', { title: 'Agent picks', members: [note] });
  const crateName = field(crate, 'name');
  check(!crate.isError && crateName === 'crates/agent-picks', 'make_crate makes a crate of pages');
  const again = await call('add_to_crate', { crate: crateName, members: [note] });
  check(!again.isError && /holds them all already/.test(again.content[0].text), 'add_to_crate leaves a crate holding them as it was');
  const pack = await call('compose_pack', { title: 'Agent pack', samples: [note] });
  check(pack.isError && /can’t be one of a pack’s samples/.test(pack.content[0].text), 'compose_pack refuses a page that doesn’t fit a slot');
  const history = await call('library_changes');
  check(
    !history.isError && /"by": ?"agent"/.test(history.content[0].text) && /"undone": ?true/.test(history.content[0].text),
    'library_changes lists the agent’s changes, one undone',
  );
  await page
    .locator('header.bar')
    .getByRole('button', { name: /^System/ })
    .click();
  check(await page.getByRole('list', { name: 'Changes' }).getByText('by the agent').first().isVisible(), 'the system tab lists them, marked as the agent’s');
  await page.keyboard.press('Escape');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  let crateGone = false;
  for (let i = 0; i < 40 && !crateGone; i++) {
    crateGone = (await call('library_page', { name: crateName })).isError;
    if (!crateGone) await page.waitForTimeout(100);
  }
  check(crateGone, 'Ctrl Z in the app undoes the latest change, the crate gone');

  // ── a score performed by the agent, as the app's one playback, and kept (decision 069) ──────────────────────────
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  const band = 'scores/seed/band-a-minor';
  let parts;
  for (let i = 0; i < 60 && !(parts && !parts.isError); i++) {
    parts = await call('score_parts', { score: band });
    if (parts.isError) await page.waitForTimeout(250);
  }
  const partsText = parts.content[0].text;
  check(
    !parts.isError && /4 parts/.test(partsText) && /"id": ?"browser"/.test(partsText) && /"id": ?"instruments\/seed\/saw-bass"/.test(partsText),
    'score_parts gives the band’s four parts and the voices there are',
  );
  const ids = [...partsText.matchAll(/"id": ?"(\d+:\d+)"/g)].map((m) => m[1]);
  const wrongVoice = await call('perform_score', { score: band, voices: [{ part: ids[0], to: 'nowhere' }] });
  check(wrongVoice.isError && /no voice here/.test(wrongVoice.content[0].text), 'perform_score says a voice that isn’t there');
  const played = await call('perform_score', { score: band, voices: ids.map((part) => ({ part, to: 'browser' })), transpose: 7, loop: true });
  check(!played.isError && /Performing Band.*looping/.test(played.content[0].text), 'perform_score performs the band on this browser, a fifth up, looping');
  check(
    (
      (await page
        .getByRole('group', { name: 'Playing' })
        .textContent()
        .catch(() => '')) ?? ''
    ).includes('Band'),
    'the bar says so',
  );
  const stopped = await call('stop_playing');
  check(!stopped.isError && /Stopped Band/.test(stopped.content[0].text), 'stop_playing stops it');
  const keptBand = await call('keep_performance', {
    score: band,
    title: 'Agent band',
    voices: [
      { part: ids[0], to: 'browser' },
      { part: ids[1], to: 'instruments/seed/saw-bass' },
      { part: ids[1], to: 'browser', transpose: 12 },
    ],
  });
  const keptName = field(keptBand, 'page');
  check(!keptBand.isError && keptName === 'processors/performances/agent-band' && field(keptBand, 'change'), 'keep_performance keeps it as a page, a change');
  const keptRead = await call('library_page', { name: keptName });
  check(!keptRead.isError && /"kind": "play"/.test(keptRead.content[0].text), 'its page is a performance, a play (format 8)');
  const fromKept = await call('perform_score', { performance: keptName });
  check(!fromKept.isError && /Performing Agent band/.test(fromKept.content[0].text), `perform_score performs a kept performance: ${fromKept.content?.[0]?.text?.slice(0, 200)}`);
  await call('stop_playing');
  await page.goto(`http://localhost:${port}/#/instruments/instruments/seed/saw-bass`);
  check(
    await page
      .getByText('Agent band')
      .first()
      .waitFor({ timeout: 10000 })
      .then(() => true)
      .catch(() => false),
    'the bass instrument’s page shows the performance on it as related',
  );
  await page.goto(`http://localhost:${port}/#/settings/agent`);
  await page.locator('#settings-agent').getByText('Linked:').waitFor({ timeout: 30000 });

  before = changes();
  await page.reload();
  await page.locator('#settings-agent').getByText('Linked:').waitFor({ timeout: 30000 });
  await waitFor(() => (changes() > before + 1 ? true : undefined), 'the tools listed again after a reload');
  check((await toolNames()).includes('library_query'), 'a reload links again, as the app was left');

  before = changes();
  await page.locator('#settings-agent').getByRole('button', { name: 'Unlink' }).click();
  await waitFor(() => (changes() > before ? true : undefined), 'list_changed as the tab unlinks');
  check((await toolNames()).join() === 'cell_universe_status', 'Unlink takes the tools away');
  const status = await call('cell_universe_status');
  check(status.content[0].text.includes(`code ${code}`), 'and the status says how to link again');
} finally {
  watched.closing();
  await browser.close();
  bridge.kill();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`\n${fail.length} failed:\n  ${fail.join('\n  ')}`);
  process.exit(1);
}
console.log('\nall passed');
