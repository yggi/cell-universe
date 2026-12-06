// The local stack end to end (decision 058), by hand from `nix-shell`, not by verify (about 30 s, the app built first
// if it isn't): a library folder of pages, `tools/local/up.mjs` provisioning SilverBullet 3 and serving it beside the
// app on one origin; the space refusing a stranger; signed in, the app adding it as a repository and reading its pages
// where they are, a crate's member found; a page changed in SilverBullet read again; signed out, the app saying so.
//   nix-shell --run 'node tools/local/e2e.mjs'

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const fail = [];
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));

const dir = mkdtempSync(join(tmpdir(), 'local-'));
const library = join(dir, 'library');
const files = {
  'universe.md': '---\nformat: 4\n---\n',
  'recordings/kick-01.md': '---\nkind: recording\ntitle: Kick 01\nattachment: kick-01.wav\ntags: [drums, kick, industrial]\n---\n\nA hard kick.\n',
  'crates/office-chair.md': '---\nkind: crate\ntitle: Office chair\nmembers: ["[[recordings/kick-01]]"]\n---\n',
  'notes/plan.md': '---\ntitle: Plan\n---\n\nA note.\n',
};
// a quarter second of a 110 Hz sine, 16-bit mono at 44100 Hz: the recording's file, fetched when its page opens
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
files['recordings/kick-01.wav'] = wav;
files['recordings/kick-01.md'] = files['recordings/kick-01.md'].replace(
  'attachment: kick-01.wav\n',
  `attachment: kick-01.wav\nhash: sha256:${createHash('sha256').update(wav).digest('hex')}\n`,
);
for (const [path, text] of Object.entries(files)) {
  mkdirSync(join(library, path, '..'), { recursive: true });
  writeFileSync(join(library, path), text);
}

const port = 8300 + Math.floor(Math.random() * 400) * 2;
const base = `http://localhost:${port}`;
const up = spawn(process.execPath, ['tools/local/up.mjs', library, '--port', String(port)], {
  env: { ...process.env, CELL_UNIVERSE_LOCAL: join(dir, 'local.json'), CELL_UNIVERSE_DATA: join(dir, 'data'), CELL_UNIVERSE_SB_ADMIN: 'me:secret123', CELL_UNIVERSE_QUIET: '1' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let log = '';
up.stdout.on('data', (c) => (log += c));
for (let i = 0; i < 600 && !log.includes('READY'); i++) await new Promise((r) => setTimeout(r, 200));
if (!log.includes('READY')) {
  console.error(log);
  up.kill();
  process.exit(1);
}
check(/provisioned/.test(log) && existsSync(join(dir, 'data', 'server.json')), 'up.mjs provisions SilverBullet the first time');

const fs = await fetch(`${base}/sb/.fs`, { headers: { 'X-Sync-Mode': 'true' } });
check(fs.status === 401, 'the space refuses a stranger');
check((await fetch(`${base}/`)).ok, 'the app is served beside it');

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  let fetched = 0;
  page.on('request', (r) => r.url().endsWith('/sb/.fs/recordings/kick-01.wav') && fetched++);
  const signIn = await page.request.post(`${base}/sb/.auth`, { form: { username: 'me', password: 'secret123' } });
  check(signIn.ok(), 'signed in to SilverBullet in this browser');

  await page.goto(`${base}/#/repositories`);
  await page
    .getByRole('button', { name: /Add a SilverBullet space/ })
    .first()
    .click({ timeout: 30000 });
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const read = page.getByText(/pages read from/);
  await read.waitFor({ timeout: 15000 });
  check(/^3 pages read from http:\/\/localhost:\d+\/sb/.test(await read.innerText()), 'the app reads the space’s pages where they are, not universe.md');

  await page.goto(`${base}/#/crates/repositories/silverbullet/crates/office-chair`);
  await page.getByText('Kick 01').first().waitFor({ timeout: 10000 });
  check(/1 page, kept in its repository/.test(await page.locator('main').innerText()), 'a crate there finds its member, named from the space’s root');

  const heard = async () =>
    page
      .getByText('44100 Hz')
      .first()
      .waitFor({ timeout: 10000 })
      .then(
        () => true,
        () => false,
      );
  await page.goto(`${base}/#/recordings/repositories/silverbullet/recordings/kick-01`);
  check((await heard()) && fetched === 1, 'a recording of the space’s has its file fetched once, when first wanted, and drawn');
  await page.route('**/sb/.fs/recordings/kick-01.wav', (r) => r.abort());
  await page.goto(`${base}/#/overview`);
  await page.goto(`${base}/#/recordings/repositories/silverbullet/recordings/kick-01`);
  check((await heard()) && fetched === 1, 'opened again with the space unreachable, it is read from what the home kept');
  await page.unroute('**/sb/.fs/recordings/kick-01.wav');

  const put = await page.request.put(`${base}/sb/.fs/notes/plan.md`, { headers: { 'X-Sync-Mode': 'true' }, data: '---\ntitle: Plan B\n---\n\nChanged in SilverBullet.\n' });
  check(put.ok(), 'a page changed in SilverBullet');
  await page.goto(`${base}/#/repositories/repositories/silverbullet`);
  await page.getByRole('button', { name: 'Read again' }).click({ timeout: 15000 });
  await page.getByText(/pages read from/).waitFor({ timeout: 15000 });
  await page.goto(`${base}/#/overview/repositories/silverbullet/notes/plan`);
  check(
    await page
      .getByText('Plan B')
      .first()
      .waitFor({ timeout: 10000 })
      .then(
        () => true,
        () => false,
      ),
    'is read again as it is now',
  );

  await page.context().clearCookies();
  await page.goto(`${base}/#/repositories/repositories/silverbullet`);
  await page.getByRole('button', { name: 'Read again' }).click({ timeout: 15000 });
  check(
    await page
      .getByText(/SilverBullet asks you to sign in/)
      .waitFor({ timeout: 10000 })
      .then(
        () => true,
        () => false,
      ),
    'signed out, the app says to sign in',
  );
} finally {
  await browser.close();
  up.kill('SIGTERM');
}
if (fail.length) {
  console.error(`\n${fail.length} failed:\n  ${fail.join('\n  ')}`);
  process.exit(1);
}
console.log('\nall passed');
