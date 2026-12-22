// The local stack end to end (decisions 058 and 060), by hand from `nix-shell`, not by verify (about 30 s, the app built
// first if it isn't): a library folder of pages, `tools/local/up.mjs` provisioning SilverBullet 3 and serving it beside
// the app on one origin, declared as the library's backend, and a second space of the same server for a repository.
// Signed in, a browser's library is the space's, its pages synced home and a recording's file fetched when it is opened;
// a change made in one browser reaches the folder and another browser; a change made in SilverBullet reaches the first;
// the second space is read as a repository and the backend's own refused as one; signed out, the app says so. Then a
// second stack with `--backend` passes /sb through to the first, and a third browser's library is the same.
//   nix-shell --run 'node tools/local/e2e.mjs'

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));
const seen = (locator, timeout = 15000) =>
  locator
    .first()
    .waitFor({ timeout })
    .then(
      () => true,
      () => false,
    );

// a quarter second of a 110 Hz sine, 16-bit mono at 44100 Hz
function sine() {
  const frames = 11025;
  const wav = Buffer.alloc(44 + frames * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + frames * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(44100, 24);
  wav.writeUInt32LE(88200, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) wav.writeInt16LE(Math.round(16000 * Math.sin((2 * Math.PI * 110 * i) / 44100)), 44 + i * 2);
  return wav;
}
const wav = sine();
const recording = (title, file) =>
  `---\nkind: recording\ntitle: ${title}\nattachment: ${file}\nhash: sha256:${createHash('sha256').update(wav).digest('hex')}\ntags: [drums]\n---\n\nA hit.\n`;

const dir = mkdtempSync(join(tmpdir(), 'local-'));
const library = join(dir, 'library');
const other = join(dir, 'other');
const write = (root, files) => {
  for (const [path, data] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), data);
  }
};
write(library, {
  'universe.md': '---\nformat: cell-universe/5\n---\n',
  'recordings/kick-01.md': recording('Kick 01', 'kick-01.wav'),
  'recordings/kick-01.wav': wav,
  'crates/office-chair.md': '---\nkind: crate\ntitle: Office chair\nmembers: ["[[recordings/kick-01]]"]\n---\n',
  'notes/plan.md': '---\ntitle: Plan\n---\n\nA note.\n',
});
write(other, {
  'recordings/snare.md': recording('Snare', 'snare.wav'),
  'recordings/snare.wav': wav,
  'crates/borrowed.md': '---\nkind: crate\ntitle: Borrowed\nmembers: ["[[recordings/snare]]"]\n---\n',
});

const env = {
  ...process.env,
  CELL_UNIVERSE_LOCAL: join(dir, 'local.json'),
  CELL_UNIVERSE_DATA: join(dir, 'data'),
  CELL_UNIVERSE_SB_ADMIN: 'me:secret123',
  CELL_UNIVERSE_QUIET: '1',
};
const stacks = [];
async function up(args) {
  const child = spawn(process.execPath, ['tools/local/up.mjs', ...args], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  stacks.push(child);
  let log = '';
  child.stdout.on('data', (c) => (log += c));
  for (let i = 0; i < 600 && !log.includes('READY'); i++) await new Promise((r) => setTimeout(r, 200));
  if (!log.includes('READY')) {
    console.error(log);
    for (const s of stacks) s.kill();
    process.exit(1);
  }
  return { child, log };
}
const down = (child) => new Promise((r) => (child.once('exit', r), child.kill('SIGTERM')));

const port = 8300 + Math.floor(Math.random() * 300) * 3;
const base = `http://localhost:${port}`;

// the first run provisions; a second space is added to the server as its Dashboard would, while it is stopped
const first = await up([library, '--port', String(port)]);
check(/provisioned/.test(first.log) && existsSync(join(dir, 'data', 'server.json')), 'up.mjs provisions SilverBullet the first time');
await down(first.child);
const spacesFile = join(dir, 'data', 'spaces.json');
const spaces = JSON.parse(readFileSync(spacesFile, 'utf8'));
const own = Object.values(spaces)[0];
spaces['00000000-0000-4000-8000-000000000002'] = { ...own, name: 'other', folder: other, binding: { prefix: '/spaces/other' }, revisions: 'disabled' };
writeFileSync(spacesFile, JSON.stringify(spaces, null, 2));
await up([library, '--port', String(port)]);

check((await fetch(`${base}/sb/.fs`, { headers: { 'X-Sync-Mode': 'true' } })).status === 401, 'the space refuses a stranger');
check((await (await fetch(`${base}/backend.json`)).json()).silverbullet === '/sb', 'the stack declares the space as the library’s backend');

const browser = await chromium.launch();
const signedIn = async (at) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  const r = await page.request.post(`${at}/sb/.auth`, { form: { username: 'me', password: 'secret123' } });
  if (!r.ok()) fail.push(`sign-in at ${at} answered ${r.status()}`);
  return page;
};
const atHome = (page, path) =>
  page.evaluate(async (p) => {
    try {
      let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      const parts = p.split('/');
      for (const x of parts.slice(0, -1)) d = await d.getDirectoryHandle(x);
      await d.getFileHandle(parts.at(-1));
      return true;
    } catch {
      return false;
    }
  }, path);

try {
  // ── a browser's library is the space's ────────────────────────────────────────────────────────────────────────────
  const a = await signedIn(base);
  let fetched = 0;
  a.on('request', (r) => r.url().endsWith('/sb/.fs/recordings/kick-01.wav') && fetched++);
  await a.goto(`${base}/#/overview`);
  check(await seen(a.getByText(/SilverBullet http:\/\/localhost:\d+\/sb/)), 'the app keeps its library in the declared space');
  await a.goto(`${base}/#/recordings/recordings/kick-01`);
  check(await seen(a.getByText('44100 Hz')), 'a recording synced home has its file fetched when its page opens, and drawn');
  check(fetched === 1 && (await atHome(a, 'recordings/kick-01.md')) && !(await atHome(a, 'recordings/kick-01.wav')), 'its page is home, its file only fetched once and kept aside');
  const index = await a.evaluate(async () => {
    try {
      const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('.remote');
      return JSON.parse(await (await (await d.getFileHandle('kept.json')).getFile()).text());
    } catch {
      return null;
    }
  });
  check(
    Array.isArray(index) && index.length === 1 && index[0].bytes === wav.length && /kick-01\.wav$/.test(index[0].path),
    `what .remote/ keeps is indexed by size and use, so it is held to its bound (${JSON.stringify(index)})`,
  );

  // ── the service worker keeps the app alone: loaded again under it, the library read again from the space ────────────
  await a.evaluate(() => navigator.serviceWorker.ready);
  await a.reload();
  await a.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 15000 });
  await a.waitForResponse((r) => r.url().endsWith('/sb/.fs'), { timeout: 15000 });
  const cached = await a.evaluate(async () => (await (await caches.open('cell-universe-app')).keys()).map((r) => new URL(r.url).pathname));
  check(cached.includes('/') && !cached.some((p) => p.startsWith('/sb')), `the service worker keeps the app and nothing of the space (${cached.length} files)`);

  // ── a change here reaches the folder and another browser ──────────────────────────────────────────────────────────
  await a.goto(`${base}/#/settings`);
  await a.locator('[data-setting="look"] select').selectOption('phosphor', { timeout: 15000 });
  let onDisk = '';
  for (let i = 0; i < 50 && !onDisk.includes('look: phosphor'); i++) {
    await a.waitForTimeout(200);
    onDisk = existsSync(join(library, 'settings.md')) ? readFileSync(join(library, 'settings.md'), 'utf8') : '';
  }
  check(onDisk.includes('look: phosphor'), 'a setting changed in one browser is in the library’s folder within 10 s');
  const b = await signedIn(base);
  await b.goto(`${base}/#/settings`);
  check(
    await b
      .locator('[data-setting="look"] select')
      .evaluate((el) => new Promise((r) => setTimeout(() => r(el.value), 3000)))
      .then(
        (v) => v === 'phosphor',
        () => false,
      ),
    'and another browser opens with it',
  );

  // ── a change made in SilverBullet reaches the first ───────────────────────────────────────────────────────────────
  const put = await a.request.put(`${base}/sb/.fs/notes/plan.md`, { headers: { 'X-Sync-Mode': 'true' }, data: '---\ntitle: Plan B\n---\n\nChanged in SilverBullet.\n' });
  check(put.ok(), 'a page changed in SilverBullet');
  await a.goto(`${base}/#/overview/notes/plan`);
  check(await seen(a.getByText('Plan B'), 25000), 'reaches the open app by its next look, within 25 s');

  // ── a page changed in SilverBullet while the app writes it is never overwritten (cell-universe#104) ─────────────────
  // the app's write of the settings held until the page is changed on the space's disk, as its editor would, then let go:
  // the space refuses it, and the next sync merges both
  let raced = 0;
  await a.route(`${base}/sb/.fs/settings.md`, async (route) => {
    if (route.request().method() !== 'PUT' || raced++) return route.fallback();
    const was = readFileSync(join(library, 'settings.md'), 'utf8');
    writeFileSync(join(library, 'settings.md'), `${was.trimEnd()}\n\nWritten in SilverBullet meanwhile.\n`);
    const res = await route.fetch();
    check(res.status() === 412, `the space refuses a write of a page changed since it was listed (answered ${res.status()})`);
    await route.fulfill({ response: res });
  });
  await a.goto(`${base}/#/settings`);
  await a.locator('[data-setting="look"] select').selectOption('p7', { timeout: 15000 });
  let both = '';
  for (let i = 0; i < 150 && !(both.includes('look: p7') && both.includes('Written in SilverBullet meanwhile.')); i++) {
    await a.waitForTimeout(200);
    both = readFileSync(join(library, 'settings.md'), 'utf8');
  }
  check(raced >= 1, 'the app wrote the settings while they were changed in the space');
  check(both.includes('look: p7') && both.includes('Written in SilverBullet meanwhile.'), `neither change lost: the next sync merged both within 30 s (${JSON.stringify(both)})`);
  await a.unroute(`${base}/sb/.fs/settings.md`);

  // ── a library kept in GitHub Pages' browser storage moved into the space (cell-universe#104) ──────────────────────
  // the app served as files at another address keeps its own library, as Pages' does; exported there as one archive and
  // taken in by the stack's app, what the space lacks reaches its folder and what it has is left
  const pagesPort = port + 1000;
  const preview = spawn('npx', ['vite', 'preview', '--port', String(pagesPort), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
  stacks.push({ kill: () => process.kill(-preview.pid, 'SIGTERM') });
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(`http://localhost:${pagesPort}/`).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const pages = await (await browser.newContext({ viewport: { width: 1280, height: 1000 }, acceptDownloads: true })).newPage();
  pages.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await pages.goto(`http://localhost:${pagesPort}/#/import`);
  await pages.getByRole('button', { name: 'Export this library' }).waitFor({ timeout: 15000 });
  await pages.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const write = async (dir, name, text) => {
      const w = await (await (await root.getDirectoryHandle(dir, { create: true })).getFileHandle(name, { create: true })).createWritable();
      await w.write(text);
      await w.close();
    };
    await write('notes', 'from-pages.md', '---\ntitle: From Pages\n---\n\nKept in the browser alone.\n');
    await write('notes', 'plan.md', '---\ntitle: Plan at Pages\n---\n');
  });
  const [archive] = await Promise.all([pages.waitForEvent('download'), pages.getByRole('button', { name: 'Export this library' }).click()]);
  const zip = join(dir, 'library.zip');
  await archive.saveAs(zip);
  check(archive.suggestedFilename() === 'library.zip' && readFileSync(zip).subarray(0, 2).toString() === 'PK', 'a library at another address exported as one zip');
  await a.goto(`${base}/#/import`);
  await a.locator('input[type=file][accept^=".zip"]').setInputFiles(zip);
  check(await seen(a.getByText(/Took \d+ files? in from library\.zip; \d+ left as this library has them/)), 'the stack’s app takes it in, leaving what it has');
  check(await seen(a.getByText(/archive's differ: .*notes\/plan\.md/)), 'naming a page it holds otherwise');
  let moved = false;
  for (let i = 0; i < 150 && !moved; i++) {
    await a.waitForTimeout(200);
    moved = existsSync(join(library, 'notes', 'from-pages.md'));
  }
  check(
    moved && readFileSync(join(library, 'notes', 'plan.md'), 'utf8').includes('Plan B'),
    'the page only Pages had reached the space’s folder within 30 s, the space’s own left',
  );
  await pages.context().close();

  // ── another space of the server, a repository of its own ───────────────────────────────────────────────────────────
  await a.goto(`${base}/#/repositories`);
  await a
    .getByRole('button', { name: /Add a SilverBullet space/ })
    .first()
    .click({ timeout: 30000 });
  const address = a.getByRole('textbox').last();
  await address.fill('/sb');
  check(await seen(a.getByText('This space keeps the library itself')), 'the backend’s own space is refused as a repository');
  await address.fill('/spaces/other');
  await a.getByRole('button', { name: 'Add', exact: true }).click();
  const read = a.getByText(/pages? read from/);
  await read.first().waitFor({ timeout: 15000 });
  check(/^2 pages read from http:\/\/localhost:\d+\/spaces\/other/.test(await read.first().innerText()), 'another space is read as a repository, where it is');
  await a.goto(`${base}/#/recordings/repositories/silverbullet/recordings/snare`);
  check(await seen(a.getByText('44100 Hz')), 'its recording heard from there too');

  // ── signed out ────────────────────────────────────────────────────────────────────────────────────────────────────
  await a.context().clearCookies();
  await a.goto(`${base}/#/overview`);
  await a.getByRole('button', { name: 'Sync now' }).first().click({ timeout: 15000 });
  check(await seen(a.getByText(/SilverBullet asks you to sign in/)), 'signed out, the app says to sign in');

  // ── another machine's stack, the first one's space passed through ─────────────────────────────────────────────────
  const there = `http://localhost:${port + 2}`;
  await up(['--backend', base, '--port', String(port + 2)]);
  const c = await signedIn(there);
  await c.goto(`${there}/#/recordings/recordings/kick-01`);
  const heardThere = await seen(c.getByText('44100 Hz'), 20000);
  check(heardThere, 'a stack with --backend keeps its library in the other’s space, its files heard');
} finally {
  await browser.close();
  for (const s of stacks) s.kill('SIGTERM');
}
if (fail.length) {
  console.error(`\n${fail.length} failed:\n  ${fail.join('\n  ')}`);
  process.exit(1);
}
console.log('\nall passed');
