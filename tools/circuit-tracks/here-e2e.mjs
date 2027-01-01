// A Circuit Tracks patch played on this computer with no Circuit plugged in (decision 226), in headless Chromium, run by
// hand, not by verify (about 40 s): its page's keys play it on cells' shell, its sound heard; its audition too; an edit
// heard at the next key; what it leaves out said; rendered into samples; This computer listing the Circuit engine with
// the patch its voice; and the device's own preconditions still asked for where it is chosen. SHOTS=<dir> keeps pictures.
//   node tools/circuit-tracks/here-e2e.mjs   (starts Vite on a free port, and stops it)
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const fail = [];
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const check = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || fail.push(what));

// a patch of Web Tracks' pack (fixtures/circuit, namirsab/circuit-tracks-tools @ f064cee, MIT), the sixth
const syx = readFileSync(join(import.meta.dirname, '../../fixtures/circuit/web-tracks-patches.syx')).subarray(5 * 350, 6 * 350);
const NAME = syx.subarray(9, 25).toString('latin1').trim();
const md = `---\nkind: instrument\ntitle: ${NAME}\nengine: circuit\nformat: syx\nattachment: pad.syx\nhash: sha256:${createHash('sha256').update(syx).digest('hex')}\n---\n`;

const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((r) => vite.stdout.on('data', (d) => String(d).includes('Local') && r()));
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1100 }, deviceScaleFactor: shots ? 2 : 1 });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  // (what reaches the output kept while `__rec` is a list, as tools/live/e2e.mjs taps it)
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode && !(this instanceof ScriptProcessorNode)) {
        const s = this.context.createScriptProcessor(1024, 2, 2);
        s.onaudioprocess = (e) => window.__rec?.push(...e.inputBuffer.getChannelData(0));
        connect.call(this, s);
        connect.call(s, to);
      }
      return connect.call(this, to, ...rest);
    };
  });
  /** The loudest of what comes out over some seconds, after something is done. */
  const peak = async (seconds, done) => {
    await page.evaluate(() => (window.__rec = []));
    await done();
    await page.waitForTimeout(seconds * 1000);
    return page.evaluate(() => {
      const x = window.__rec;
      window.__rec = undefined;
      return x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    });
  };
  const shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });

  await page.goto(`http://localhost:${port}/#/overview`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Add the seed');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForURL(/~manage\/engines/, { timeout: 30000 });
  await page.evaluate(
    async ([text, bytes]) => {
      const lib = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      const dir = await lib.getDirectoryHandle('instruments', { create: true });
      for (const [name, data] of [
        ['pad.syx', new Uint8Array(bytes)],
        ['pad.md', text],
      ]) {
        const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
        await w.write(data);
        await w.close();
      }
    },
    [md, [...syx]],
  );
  await page.goto(`http://localhost:${port}/#/instruments/instruments/pad`);
  await page.reload();
  const play = page.locator('section[aria-label="Play it"]');
  await play.getByText(/^Played by cells on this computer/).waitFor({ timeout: 30000 });
  const keys = play.getByRole('group', { name: `${NAME} on this computer` });
  await keys.waitFor();
  const said = page.locator('details.rendition');
  check(/left out/.test(await said.locator('summary').first().innerText()), `its page says what is left out: ${await said.locator('summary').first().innerText()}`);

  // (the shell opens at the first key: held until what it waited is said, then a second)
  const key = async () => {
    await keys.getByRole('button', { name: /^C3/ }).focus();
    await page.keyboard.down(' ');
    await play
      .getByText(/ms after/)
      .first()
      .waitFor()
      .catch(() => {});
    await page.waitForTimeout(1000);
    await page.keyboard.up(' ');
  };
  const loud = await peak(1.5, key);
  check(loud > 0.005, `a key held plays it: ${loud.toFixed(3)} at its loudest`);
  const editor = page.locator('.patch-page');
  const mix = async (v) => {
    for (const s of await editor.getByLabel(/^(Osc 1|Osc 2|Noise)$/).all())
      if ((await s.getAttribute('type')) === 'range')
        await s.evaluate((el, x) => ((el.value = x), el.dispatchEvent(new Event('input', { bubbles: true })), el.dispatchEvent(new Event('change', { bubbles: true }))), v);
  };
  await mix('0');
  const silent = await peak(1, key);
  check(silent < loud / 50, `its mix turned down in the editor, the next key is silent: ${silent.toFixed(4)}`);
  await editor.getByRole('button', { name: 'Reset' }).click();

  const auto = play.getByRole('button', { name: 'Play', exact: true });
  await auto.waitFor();
  const over = await peak(6, () => auto.click());
  check(over > 0.005, `its audition plays on it: ${over.toFixed(3)}`);
  await shot('patch-here');
  await play
    .getByRole('button', { name: /^(Stop|Pause)$/ })
    .first()
    .click();
  await said.locator('summary').first().click();
  await said.scrollIntoViewIfNeeded();
  await shot('patch-left-out');

  await page.getByRole('toolbar', { name: 'Actions' }).getByRole('button', { name: 'Render samples', exact: true }).click();
  const dialog = page.getByRole('dialog');
  for (const [label, value] of [
    ['Lowest note', '48'],
    ['Highest note', '51'],
    ['Held', '0.5'],
    ['Tail', '0.25'],
  ]) {
    await dialog.getByLabel(label, { exact: true }).fill(value);
    await dialog.getByLabel(label, { exact: true }).press('Tab');
  }
  await dialog.getByRole('button', { name: 'Render', exact: true }).click();
  await page.waitForURL(/#\/crates\//, { timeout: 30000 });
  check(await page.getByText(`${NAME} D#3`, { exact: true }).first().isVisible(), 'rendered into samples, gathered in a crate');

  await page.goto(`http://localhost:${port}/#/devices/computer/~manage/engines`);
  const engine = page.locator('.engines');
  await engine.getByText('circuit', { exact: true }).waitFor();
  check(await engine.getByRole('link', { name: NAME }).isVisible(), 'This computer lists the Circuit engine, the patch its voice');

  await page.goto(`http://localhost:${port}/#/instruments/instruments/pad`);
  await play.getByRole('button', { name: 'Circuit Tracks', exact: true }).click();
  await play
    .getByText(/MIDI|plugged in/)
    .first()
    .waitFor();
  check(!(await keys.count()), 'played by the device instead, what stands in its way is said, and no keys of this computer’s');
} catch (e) {
  fail.push(e.stack ?? String(e));
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(`\n${fail.length} failed:\n- ${fail.join('\n- ')}`);
  process.exit(1);
}
console.log('\nA Circuit patch plays here.');
