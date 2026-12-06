// The agent bridge end to end (decision 057), by hand, not by verify (about 20 s): Vite serves the app, the bridge is
// started as an agent's client starts it and spoken to over its stdio, the tab is linked from Settings → Agent in
// headless Chromium, each tool is called and answered from the tab, a wrong argument is said, a reload links again,
// and Unlink takes the tools away.
//   node tools/mcp/e2e.mjs

import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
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
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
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
    ['library_overview', 'library_query', 'library_page', 'devices'].every((n) => names.includes(n)),
    `the tab's tools are listed: ${names.join(', ')}`,
  );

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
  check(/answered 7 calls, the last devices/.test(await group.innerText()), 'the tab shows what it answered');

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
  await browser.close();
  bridge.kill();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`\n${fail.length} failed:\n  ${fail.join('\n  ')}`);
  process.exit(1);
}
console.log('\nall passed');
