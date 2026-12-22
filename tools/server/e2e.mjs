// The server's image end to end (decision 194), by hand or by its workflow: started as a person starts it, with an
// account and two volumes, it refuses a stranger and a proxy's word for one, serves the app under its service worker,
// keeps two browsers on one library, and holds both the account and the library when the container is replaced by a new
// one. Started with no account, with folders it can't write, or stopped, it says so or stops at once.
//   docker load an image first (docs/server.md), then: node tools/server/e2e.mjs [image]

import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const IMAGE = process.argv[2] ?? 'cell-universe:latest';
const port = 8700 + Math.floor(Math.random() * 200);
const base = `http://localhost:${port}`;
const name = `cell-universe-e2e-${port}`;
const volumes = [`${name}-data`, `${name}-library`];
const fail = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const until = async (ask, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 200))) if (await Promise.resolve(ask()).catch(() => false)) return true;
  return false;
};
const run = (...env) =>
  docker('run', '-d', '--name', name, '-p', `127.0.0.1:${port}:8133`, '-v', `${volumes[0]}:/data`, '-v', `${volumes[1]}:/library`, ...env.flatMap((e) => ['-e', e]), IMAGE);
const up = () => until(async () => (await fetch(`${base}/sb/.ping`)).ok);

const bare = spawnSync('docker', ['run', '--rm', IMAGE], { encoding: 'utf8', timeout: 60000 });
check(bare.status === 78 && /needs an account/.test(bare.stderr), `with no account to make, it says so and stops (${bare.status})`);
const shut = spawnSync('docker', ['run', '--rm', '--user', '4321', IMAGE], { encoding: 'utf8', timeout: 60000 });
check(shut.status === 77 && /can't be written by user 4321/.test(shut.stderr), `with folders it can't write, it says which and stops (${shut.status})`);

let browser;
try {
  run('CELL_UNIVERSE_SB_ADMIN=me:secret123');
  check(await up(), 'started with an account, it answers');
  const headers = { 'X-Sync-Mode': 'true' };
  check((await fetch(`${base}/sb/.fs`, { headers })).status === 401, 'a stranger is refused the library');
  check(
    (await fetch(`${base}/sb/.fs`, { headers: { ...headers, 'Tailscale-User-Login': 'me', 'X-Forwarded-User': 'me' } })).status === 401,
    'and is refused naming someone in a proxy’s headers',
  );
  check((await (await fetch(`${base}/backend.json`)).json()).silverbullet === '/sb', 'the space is declared as the library’s backend');
  const form = { method: 'POST', body: new URLSearchParams({ username: 'me', password: 'secret123' }) };
  const cookie = (await fetch(`${base}/sb/.auth`, { ...form, headers: { 'X-Forwarded-Proto': 'https' } })).headers.get('set-cookie') ?? '';
  check(/HttpOnly/.test(cookie) && /Secure/.test(cookie), `signed in through an HTTPS proxy, the cookie is a secure one (${cookie.replace(/=[^;]*/, '=…')})`);

  browser = await chromium.launch();
  const signedIn = async () => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 1000 } })).newPage();
    page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
    const r = await page.request.post(`${base}/sb/.auth`, { form: { username: 'me', password: 'secret123' } });
    if (!r.ok()) fail.push(`sign-in answered ${r.status()}`);
    return page;
  };
  const [a, b] = await Promise.all([signedIn(), signedIn()]);
  await Promise.all([a.goto(`${base}/#/settings`), b.goto(`${base}/#/settings`)]);
  const look = (page) => page.locator('[data-setting="look"] select');
  await look(a).selectOption('phosphor', { timeout: 20000 });
  check(await until(async () => (await look(b).inputValue()) === 'phosphor'), 'a setting changed in one browser reaches another');
  check(await a.evaluate(() => navigator.serviceWorker.ready.then((r) => !!r.active)), 'the app has its service worker, so it installs');
  check(/phosphor/.test(docker('exec', name, '/bin/cat', '/library/settings.md')), 'and is a page in the library’s folder');

  const began = Date.now();
  docker('stop', '-t', '20', name);
  check(Date.now() - began < 10000 && docker('inspect', '-f', '{{.State.ExitCode}}', name) === '0', `it stops when asked, in ${Date.now() - began} ms`);
  docker('rm', name);
  run();
  check(await up(), 'a new container on the same volumes needs no account given again');
  await look(b).selectOption('p7', { timeout: 20000 });
  check(await until(async () => (await look(a).inputValue()) === 'p7'), 'both browsers go on, still signed in');
} finally {
  await browser?.close();
  if (fail.length) console.error(spawnSync('docker', ['logs', '--tail', '40', name], { encoding: 'utf8' }));
  spawnSync('docker', ['rm', '-f', name]);
  spawnSync('docker', ['volume', 'rm', ...volumes]);
}
if (fail.length) {
  console.error(`\n${fail.length} failed:\n  ${fail.join('\n  ')}`);
  process.exit(1);
}
console.log('\nall passed');
