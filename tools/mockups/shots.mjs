// The device pages' mockups pictured (2026-12-09): each drawn by the dev server at /tools/mockups/#<id> in headless
// Chromium at 1440 × 900 and kept in docs/decisions/130/<id>.png; a mockup that logs an error fails the run. By hand, about 20 s.
//   node tools/mockups/shots.mjs [id…]      (starts Vite on a free port, and stops it)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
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
  'pc-pins',
  'pc-pins-learn',
];
// those named after the script, else all
const IDS = process.argv.length > 2 ? process.argv.slice(2) : ALL;
const OUT = process.env.OUT ?? 'docs/decisions/130';
mkdirSync(OUT, { recursive: true });
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const fail = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  for (const id of IDS) {
    await page.goto(`http://localhost:${port}/tools/mockups/#${id}`);
    await page.locator(`[data-mock="${id}"]`).waitFor({ timeout: 30000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${id}.png`, fullPage: true });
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
