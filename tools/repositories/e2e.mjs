// Repositories end to end (decision 040, cell-universe#37 rungs 1 and 2), run by hand, not by verify: it needs Chromium
// and takes about 20 s. The folder picker is stubbed with a folder in the browser's own storage (OPFS), a directory
// handle like a desktop folder's. A library of version 2 with a remembered mirror is opened: it reads as it is; its first
// sync gives the mirror its repository page, moves the library to the current version by its format line, and sends both to the
// folder. The page shows the mirror connected; Remove takes the page and the mirror away, the folder keeping its files;
// Undo brings both back; removed again, the folder is added from the repositories' view, its page coming home from it.
// SHOTS=<dir> keeps pictures.
//   node tools/repositories/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { watcher } from '../watch.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

// the library's current version, as docs/format.md's title says it, so a new version doesn't leave the run behind
const VERSION = Number(/version (\d+)/.exec(readFileSync(new URL('../../docs/format.md', import.meta.url), 'utf8'))[1]);
const fail = [];
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const watched = watcher();
// A profile on disk, as a person's browser has one, not Playwright's private window: there Chromium 153 (Playwright
// 1.63's) ends its whole browser process once a page reads an OPFS folder's handle back from IndexedDB, as the remembered
// mirror is (cell-universe#266; not with a profile, and not in 159)
const profile = mkdtempSync(join(tmpdir(), 'cell-universe-repositories-'));
const context = await chromium.launchPersistentContext(profile, watched.launch({ viewport: { width: 1440, height: 1000 } }));
watched.browser(context.browser());
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }));
try {
  const page = watched.page(await context.newPage());
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Studio', { create: true });
  });
  const opfs = (path) =>
    page.evaluate(async (path) => {
      let dir = await navigator.storage.getDirectory();
      const parts = path.split('/');
      try {
        for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
        return await (await (await dir.getFileHandle(parts.at(-1))).getFile()).text();
      } catch {
        return null;
      }
    }, path);

  step('a library of version 2, mirrored to a folder, as before repositories');
  await page.goto(`http://localhost:${port}/#/overview`);
  await page.getByText(`cell-universe/${VERSION}`).first().waitFor({ timeout: 30000 });
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const put = async (dir, name, text) => {
      const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
      await w.write(text);
      await w.close();
    };
    const lib = await root.getDirectoryHandle('library', { create: true });
    await put(lib, 'universe.md', '---\nformat: cell-universe/2\ntitle: Studio\n---\n');
    await put(await lib.getDirectoryHandle('crates', { create: true }), 'keep.md', '---\nkind: crate\ntitle: Keep\nmembers: []\n---\n');
    const folder = await root.getDirectoryHandle('Studio', { create: true });
    await new Promise((resolve, reject) => {
      const open = indexedDB.open('cell-universe', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('handles');
      open.onsuccess = () => {
        const tx = open.result.transaction('handles', 'readwrite');
        tx.objectStore('handles').put(folder, 'mirror');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      };
    });
  });
  await page.reload();
  await page.getByText('This library is in cell-universe/2.').waitFor({ timeout: 20000 });
  const pending = page.getByText('its repository page comes with the next sync');
  await pending.waitFor({ timeout: 10000 });

  step('its first sync');
  await page
    .getByRole('button', { name: /Sync now/ })
    .first()
    .click();
  await page
    .getByText(/^Synced with Studio/)
    .first()
    .waitFor({ timeout: 20000 });
  const home = await opfs('library/universe.md');
  if (!home?.includes(`format: cell-universe/${VERSION}`)) fail.push(`the library's page is not version ${VERSION}: ${home}`);
  const homePage = await opfs('library/repositories/studio.md');
  const folderPage = await opfs('Studio/repositories/studio.md');
  console.log(homePage?.split('\n').slice(0, 8).join(' | '));
  if (!homePage?.includes('kind: repository') || !homePage.includes('adapter: folder') || !homePage.includes('mode: sync')) fail.push(`no mirror page at home: ${homePage}`);
  if (folderPage !== homePage) fail.push('the mirror page did not reach the folder');
  if (!(await opfs('Studio/crates/keep.md'))) fail.push('the crate did not reach the folder');
  if (/token|password|secret/i.test(homePage ?? '')) fail.push('a credential-like key in the page');

  step('its page');
  await page.evaluate(() => (location.hash = '#/repositories/repositories/studio'));
  await page.getByText(/Connected in this browser to/).waitFor({ timeout: 10000 });
  await shot(page, 'repository-page');

  step('removed, and back with Undo');
  await page.getByRole('button', { name: 'More actions' }).first().click();
  await page.getByRole('menuitem', { name: /Remove/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  const toast = page.getByText(/^Studio is removed; Studio keeps its files/);
  await toast.first().waitFor({ timeout: 10000 });
  if (await opfs('library/repositories/studio.md')) fail.push('the page is still at home after Remove');
  if (!(await opfs('Studio/repositories/studio.md'))) fail.push('Remove took the folder’s files');
  await page.getByRole('button', { name: 'Undo' }).first().click();
  await page.getByText('Undone: Studio is removed; Studio keeps its files.').first().waitFor({ timeout: 10000 });
  await page.evaluate(() => (location.hash = '#/repositories/repositories/studio'));
  await page.getByText(/Connected in this browser to/).waitFor({ timeout: 10000 });

  step('removed again, then added from the repositories’ view');
  await page.getByRole('button', { name: 'More actions' }).first().click();
  await page.getByRole('menuitem', { name: /Remove/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await page
    .getByText(/Studio is removed/)
    .first()
    .waitFor({ timeout: 10000 });
  await page.evaluate(() => (location.hash = '#/repositories'));
  await page.getByRole('button', { name: /Add a folder on this computer/ }).click();
  await page.locator('table').getByText('Studio').first().waitFor({ timeout: 20000 });
  const pages = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('repositories');
    const out = [];
    for await (const [n] of dir) out.push(n);
    return out;
  });
  console.log(`repositories at home: ${pages.join(', ')}`);
  if (pages.length !== 1 || pages[0] !== 'studio.md') fail.push(`one mirror page expected, found ${pages.join(', ')}`);
  await shot(page, 'repositories-view');
} catch (e) {
  fail.push(String(e));
} finally {
  watched.closing();
  await context.close();
  rmSync(profile, { recursive: true, force: true });
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
console.log('ok');
