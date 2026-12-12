// The device pages' mockups pictured (2026-12-09): each drawn by the dev server at /tools/mockups/#<id> in headless
// Chromium at 1440 × 900 and kept in docs/decisions/130/<id>.png (#232's tiers in docs/decisions/147/); a mockup that logs an error fails the run. By hand, about 20 s.
//   node tools/mockups/shots.mjs            (starts Vite on a free port, and stops it)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
// decision 130's, then cell-universe#232's tiers (decision 147): `IDS=t-` pictures those whose id starts so
const ALL = [
  'ct-main',
  'ct-patches',
  'ct-face',
  'ct-editor',
  'ep-main',
  'ep-control',
  'l6-main',
  'l6-control',
  'nts-main',
  'nts-control',
  'ins-ct',
  'ins-ct-unloaded',
  'ins-cells',
  't-ct-overview',
  't-ct-control-audition',
  't-ct-control-run',
  't-ct-edit-general',
  't-ct-edit-midi',
  't-ct-edit-audio',
  't-ct-control-patches',
  't-ct-edit-patch-editor',
  't-ct-edit-samples',
  't-ct-manage-device',
  't-ct-manage-probe',
  't-l6-overview',
  't-l6-control-record',
  't-l6-edit-audio',
  't-l6-edit-recordings',
  't-gen-overview',
  't-gen-edit-midi-nosetup',
  't-gen-manage-device',
];
const IDS = ALL.filter((id) => id.startsWith(process.env.IDS ?? ''));
// each kept beside its decision: 130's, and 147's for the tiers
const OUT = process.env.OUT;
const outOf = (id) => OUT ?? (id.startsWith('t-') ? 'docs/decisions/147' : 'docs/decisions/130');
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const fail = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  for (const id of IDS) {
    await page.goto(`http://localhost:${port}/tools/mockups/#${id}`);
    await page.locator(`[data-mock="${id}"]`).waitFor({ timeout: 30000 });
    await page.waitForTimeout(600);
    mkdirSync(outOf(id), { recursive: true });
    await page.screenshot({ path: `${outOf(id)}/${id}.png`, fullPage: true });
    console.log(`… ${id}`);
  }
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.join('\n'));
  process.exit(1);
}
