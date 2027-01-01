// A Circuit Tracks' microSD card in headless Chromium, run by hand, not by verify (about 10 s): a copy of a card's
// `Tracks` folder, its pack 3 (`02_Mine`: a sample, a patch bank with one patch in record 1, a project never named,
// `meta`), chosen from Import as a folder; the pack read, its patch and its project named by its own name, added to the
// library; the project's page listing its pattern, saved as a score. SHOTS=<dir> keeps pictures.
//   node tools/circuit-tracks/card-e2e.mjs   (starts Vite on a free port, and stops it)
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const fail = [];
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));

const root = mkdtempSync(join(tmpdir(), 'card-'));
const pack = join(root, 'Tracks', '02_Mine');
for (const d of ['PCM', 'Patches', 'Sessions', 'meta']) mkdirSync(join(pack, d), { recursive: true });
const n = 4800,
  wav = Buffer.alloc(44 + n * 2);
wav.write('RIFF', 0);
wav.writeUInt32LE(36 + n * 2, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(48000, 24);
wav.writeUInt32LE(96000, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(n * 2, 40);
for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(Math.sin(i / 10) * 8000), 44 + i * 2);
writeFileSync(join(pack, 'PCM', '00_Kick.wav'), wav);
const bank = Buffer.alloc(4096, 0xff);
const patch = Buffer.alloc(340, 0);
patch.write('Fat Bass        ', 0, 'latin1');
patch[16] = 2;
patch.copy(bank, 512 * 1);
writeFileSync(join(pack, 'Patches', '00_PATCHBANK.cpb'), bank);
const b = Buffer.alloc(160780);
b.write('Night drive'.padEnd(32), 0x10, 'latin1');
const o = 0x2e4;
b[o + 0x380] = 7;
b[o + 0x381] = 0;
b[o + 0x382] = 3;
b[o] = 1;
b.set([60, 6, 0, 100], o + 4);
writeFileSync(join(pack, 'Sessions', '00_SESSION.ncs'), b);
writeFileSync(join(pack, 'meta', '00_META.ncm'), Buffer.from([0, 7]));

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((r) => vite.stdout.on('data', (d) => String(d).includes('Local') && r()));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.goto(`http://localhost:${port}/#/import`);
  await page.getByLabel("The device's card").setInputFiles(join(root, 'Tracks'));
  await page
    .getByText(/^Pack 3, Mine: 1 samples, 1 patches, 1 projects/)
    .first()
    .waitFor({ timeout: 15000 });
  check(true, 'the card read: pack 3, Mine');
  check(await page.getByText('Fat Bass').first().isVisible(), 'its patch listed');
  check(await page.getByText('Night drive').first().isVisible(), 'its project named by its own name');
  await shot('card-1');
  await page.getByRole('button', { name: 'Add to the library' }).click();
  await page.waitForURL(/#\/bundles\/packs\/mine/, { timeout: 10000 });
  await shot('card-2');
  {
    await page.getByRole('link', { name: 'Night drive' }).first().click();
    await page.getByRole('button', { name: 'Synth 1 pattern 1, 1 note' }).click({ timeout: 10000 });
    check(true, 'the project page shows Synth 1’s pattern 1 with a note in it');
    await shot('card-3');
    await page.getByRole('button', { name: 'Save as score' }).first().click();
    await page
      .getByText(/^Saved Night drive · Synth 1 · 1 as a score/)
      .first()
      .waitFor({ timeout: 10000 });
    const scores = await page.evaluate(async () => {
      const out = [];
      try {
        const at = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('scores');
        for await (const [name] of at.entries()) out.push(name);
      } catch {}
      return out;
    });
    check(
      scores.some((n) => n.endsWith('.mid')),
      'a score saved',
    );
    await shot('card-4');
  }
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`FAILED: ${fail.join('; ')}`);
  process.exit(1);
}
console.log('ok');
