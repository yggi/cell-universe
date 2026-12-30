// A microcell device's firmware installed from here end to end (decision 161, cell-universe#180), run by hand, not by
// verify: it needs Chromium and takes about 30 s. A fake ChipCell (its model, which takes an update as its receiver
// does, losing every ninth chunk as a wire might) is added; microcell's Pages are served as its CI publishes them, a
// release signed with microcell's development key for two boards, the second's signature broken. Looked up, the
// broken one is refused before a byte goes to the device; the good one is asked for, fetched, checked, kept under
// firmware/, the device read, sent over its configuration port a window at a time and resent from where it stood, and,
// booted, confirmed: its page then says it runs 0.2.0.
// Then a ChromaField beside a Circuit Tracks (decision 164): its roles Control and Visual, its face's keys played on
// its music port and a knob set by NRPN on its configuration port, its light mirrored on its face while it is shown, and a patch passing the Circuit Tracks' channels
// as played to its music port.
// Then fifth (decision 171): its own face, from its manifest's layouts, its Tempo set by NRPN on its configuration port;
// and a fifth on controls its driver doesn't keep: Read asks it for its manifest, its driver is learned and kept (decision 172).
// SHOTS=<dir> keeps pictures.
//   node tools/microcell/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fakeDevices } from '../fakes/devices.mjs';
import { choose } from '../pick.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const PAGES = 'https://yggi.github.io/microcell/firmware/';
const key = createPrivateKey(readFileSync(new URL('./dev-signing-key.pem', import.meta.url), 'utf8').replace(/^#.*\n/gm, ''));

/** An app image as far as its app description: its version and project where an ESP32's are. */
function image(version, size = 5000) {
  const b = Buffer.alloc(size, 0).map((_, i) => (i * 37 + 11) & 0xff);
  b[0] = 0xe9;
  b.writeUInt32LE(0xabcd5432, 32);
  b.fill(0, 48, 112);
  b.write(version, 48, 'ascii');
  b.write('chipcell', 80, 'ascii');
  return b;
}
const app = image('0.2.0');
const sha = createHash('sha256').update(app).digest('hex');
const signature = sign('sha256', app, { key, dsaEncoding: 'ieee-p1363' }).toString('hex');
const broken = signature.slice(0, -2) + (signature.endsWith('00') ? '01' : '00');
const target = (board, sig) => ({
  device: 'chipcell',
  name: 'ChipCell',
  model: 2,
  board,
  chip: 'esp32s3',
  files: [
    {
      role: 'app',
      path: `chipcell/${board}/app.bin`,
      asset: `chipcell-${board}-app.bin`,
      offset: 65536,
      size: app.length,
      sha256: sha,
      signature: { key: 'dev', ecdsa_p256: sig },
    },
  ],
});
const served = {
  'index.json': {
    schema: 1,
    family: 'microcell',
    latest: null,
    releases: [],
    next: { version: '0.2.0', date: '2026-12-13T12:00:00Z', commit: 'ec1680f0', path: 'next/release.json' },
  },
  'next/release.json': {
    schema: 1,
    family: 'microcell',
    version: '0.2.0',
    channel: 'next',
    commit: 'ec1680f0',
    date: '2026-12-13T12:00:00Z',
    targets: [target('s3-devkitc', signature), target('s3-supermini', broken)],
  },
};

const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const cors = { 'access-control-allow-origin': '*' };
  await context.route(`${PAGES}**`, (r) => {
    const path = r.request().url().slice(PAGES.length);
    if (path in served) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(served[path]) });
    if (/^next\/chipcell\/s3-(devkitc|supermini)\/app\.bin$/.test(path)) return r.fulfill({ status: 200, contentType: 'application/octet-stream', headers: cors, body: app });
    return r.fulfill({ status: 404, headers: cors, body: '' });
  });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeDevices, [{ driver: 'microcell-chipcell', options: { version: '0.1.0', drop: 9 } }]);
  const pageText = (name) =>
    page.evaluate(async (n) => {
      const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
      return (await (await dir.getFileHandle(`${n}.md`)).getFile()).text();
    }, name);
  const updatesSent = () => page.evaluate(() => window.__sent.filter((m) => m[0] === 0xf0 && m[1] === 0x7d && m[4] >= 0x40 && m[4] <= 0x48).map((m) => m[4]));

  step('ChipCell found and added');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page
    .getByText(/ChipCell/)
    // (the setup's graph names it too, in a title no one sees)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: /^Add/ }).first().click();
  await page.waitForTimeout(1500);
  const name = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
    for await (const [n] of dir.entries()) if (n.endsWith('.md')) return n.slice(0, -3);
  });

  step('read: it runs 0.1.0');
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}/~manage`);
  await page.getByRole('button', { name: /^Read/ }).first().click();
  const firmware = page.locator('section.firmware');
  await firmware.getByText('microcell-chipcell@0.1.0').first().waitFor({ timeout: 10000 });

  step('its releases looked up: main’s latest build, for two boards');
  await firmware.getByText('from here, once you say so').waitFor({ timeout: 10000 });
  await firmware.getByLabel('main’s latest build too').check();
  await firmware.getByRole('button', { name: 'Look for releases' }).click();
  const offers = firmware.locator('ul.offers li');
  await offers.first().waitFor({ timeout: 10000 });
  expect((await offers.count()) === 2, `two builds offered, got ${await offers.count()}`);
  await shot(page, '1-offers');

  step('the broken signature refused before anything is sent');
  await offers.filter({ hasText: 's3-supermini' }).getByRole('button', { name: 'Install…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Install' }).click();
  await page
    .getByText(/its signature does not verify/)
    .first()
    .waitFor({ timeout: 10000 });
  expect((await updatesSent()).length === 0, 'nothing of an update sent for the broken one');

  step('the good one asked for, kept, sent, booted and confirmed');
  await offers.filter({ hasText: 's3-devkitc' }).getByRole('button', { name: 'Install…' }).click();
  const dialog = page.getByRole('dialog');
  expect(await dialog.getByText(/Only for the s3-devkitc board/).isVisible(), 'the board said');
  expect(await dialog.getByText(/goes back to what it runs now \(0\.1\.0\)/).isVisible(), 'the way back said');
  await shot(page, '2-asked');
  await dialog.getByRole('button', { name: 'Install' }).click();
  let text = '';
  for (let i = 0; i < 120 && !/\nfirmware: microcell-chipcell@0\.2\.0\n/.test(text); i++) text = await page.waitForTimeout(250).then(() => pageText(name));
  expect(/\nfirmware: microcell-chipcell@0\.2\.0\n/.test(text), `it runs 0.2.0, read: ${(/firmware: .*/.exec(text) ?? ['none'])[0]}`);
  const said = await page
    .getByText(/runs 0\.2\.0, kept/)
    .first()
    .waitFor({ timeout: 10000 })
    .then(
      () => true,
      () => false,
    );
  expect(
    said,
    `said it runs 0.2.0, kept: ${await page
      .locator('body')
      .innerText()
      .then((t) => t.slice(0, 600))}`,
  );
  const sent = await updatesSent();
  const count = (c) => sent.filter((x) => x === c).length;
  const chunks = Math.ceil(app.length / 98);
  expect(count(0x40) === 1 && count(0x43) === 1 && count(0x45) === 1, `begin, end and confirm once each: ${JSON.stringify([count(0x40), count(0x43), count(0x45)])}`);
  expect(count(0x41) > chunks, `chunks lost sent again: ${count(0x41)} sent for ${chunks}`);
  expect(count(0x46) >= 2, 'its status asked before and after');
  const kept = await page
    .evaluate(async () => {
      let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
      for (const p of ['firmware', 'microcell-chipcell', 'microcell-chipcell']) d = await d.getDirectoryHandle(p);
      const names = [];
      for await (const [n] of d.entries()) names.push(n);
      return names;
    })
    .catch(() => []);
  expect(kept.includes('0-2-0.md'), `the build kept under firmware/: ${JSON.stringify(kept)}`);
  await shot(page, '3-installed');

  step('ChromaField beside a Circuit Tracks: Control and Visual, played on its music port, set on its configuration port (decision 164)');
  {
    const field = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    field.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
    await field.addInitScript(fakeDevices, [{ driver: 'microcell-chromafield' }, { driver: 'circuit-tracks' }]);
    await field.goto(`http://localhost:${port}/#/devices`);
    await field
      .getByText(/ChromaField/)
      .first()
      .waitFor({ timeout: 30000 });
    for (let i = 0; i < 2; i++) {
      await field.getByRole('button', { name: /^Add/ }).first().click();
      await field.waitForTimeout(1200);
    }
    const log = (n) => field.evaluate((from) => window.__fakes.log.slice(from).map((l) => [l.to, l.bytes]), n);
    const at = () => field.evaluate(() => window.__fakes.log.length);
    await field.goto(`http://localhost:${port}/#/devices/devices/chromafield/~control/remote`);
    for (const role of ['Control', 'Visual'])
      await field
        .getByText(role, { exact: true })
        .first()
        .waitFor({ timeout: 10000 })
        .catch(() => fail.push(`ChromaField not said to be ${role}`));
    await shot(field, '4-chromafield-face');
    let n = await at();
    const c4 = await field.getByRole('button', { name: 'C4', exact: true }).first().boundingBox();
    await field.mouse.move(c4.x + c4.width / 2, c4.y + c4.height * 0.9);
    await field.mouse.down();
    await field.mouse.up();
    await field.waitForTimeout(300);
    const keys = (await log(n)).filter(([, b]) => b[0] !== 0xf0);
    // its light mirrored on its face's screen while it is shown (yggi/microcell#14): asked on its configuration port alone
    const frames = await field.evaluate(() => window.__fakes.log.filter((l) => l.bytes[4] === 0x50).map((l) => l.to));
    expect(frames.length > 0 && frames.every((to) => to === 'ChromaField Config'), `its frames asked on its configuration port: ${JSON.stringify([...new Set(frames)])}`);
    expect(await field.getByRole('img', { name: /ChromaField's light$/ }).count(), 'its light drawn on its face');
    expect(
      keys.length === 2 && keys.every(([to, b]) => to === 'ChromaField' && (b[0] & 0xef) === 0x80 && b[1] === 60),
      `C4 on its face played on its music port: ${JSON.stringify(keys)}`,
    );
    n = await at();
    await field
      .getByRole('slider', { name: /Harmonic Glow/i })
      .first()
      .focus();
    await field.keyboard.press('ArrowUp');
    await field.waitForTimeout(300);
    const knob = (await log(n)).filter(([, b]) => b[0] !== 0xf0);
    expect(
      knob.length > 0 && knob.every(([to, b]) => to === 'ChromaField Config' && b[0] === 0xb1),
      `Harmonic Glow set by NRPN on channel 2 of its configuration port: ${JSON.stringify(knob)}`,
    );
    // no frame asked once its face is left
    await field.goto(`http://localhost:${port}/#/devices`);
    await field.waitForTimeout(1000);
    const left = await at();
    await field.waitForTimeout(1000);
    expect(
      (await log(left)).every(([, b]) => b[4] !== 0x50),
      'no frame asked a second after its face was left',
    );
    // its program edited (cell-universe#301): read as it holds it, a factory preset set with its Undo, kept, loaded back
    n = await at();
    await field.goto(`http://localhost:${port}/#/devices/devices/chromafield/~edit/microcell-program`);
    const editor = field.getByRole('region', { name: 'Program editor' });
    await editor.waitFor({ timeout: 10000 });
    await field.waitForTimeout(800);
    const cfg = async (from) => (await log(from)).filter(([to, b]) => to === 'ChromaField Config' && b[0] !== 0xf0);
    expect(
      (await log(n)).some(([to, b]) => to === 'ChromaField Config' && b[0] === 0xf0 && b[4] === 0x12),
      'what it holds read on opening (SysEx 12) on its configuration port',
    );
    const factory = async (slot) => {
      const from = await at();
      await editor.getByLabel('Start from a factory preset').selectOption(String(slot));
      await field.getByRole('button', { name: 'Set', exact: true }).click({ timeout: 5000 });
      await field.waitForTimeout(500);
      return from;
    };
    n = await factory(1);
    const set = await cfg(n);
    expect(
      (await log(n)).some(([, b]) => b[0] === 0xf0 && b[4] === 0x22) && set.length >= 4 && set.length % 4 === 0 && set.every(([, b]) => b[0] === 0xb1),
      `a factory preset read (SysEx 22) and set by NRPN on channel 2: ${set.length} messages`,
    );
    // a control moved on its panel: listed with every page's open changes, kept and reverted here alone (#466)
    const turned = editor.getByRole('slider').first();
    await turned.focus();
    await turned.press('ArrowUp');
    await turned.press('ArrowUp');
    await field.waitForTimeout(400);
    const listed = await field.evaluate(async () => {
      const { drafts } = await import('/src/app/drafts.svelte.ts');
      const x = drafts.all.find((d) => d.key.endsWith(' program'));
      return x ? { n: x.changes.length, revertable: !!x.draft?.set, label: x.changes[0]?.label } : null;
    });
    expect(!!listed && listed.n > 0 && !listed.revertable, `a control moved on its panel listed among the open changes, kept and reverted on its page: ${JSON.stringify(listed)}`);
    await editor.getByLabel("The preset's name").fill('Glow test');
    await editor.getByRole('button', { name: 'Keep as preset' }).click();
    await field.waitForURL(/processors/, { timeout: 5000 }).catch(() => fail.push('the preset not kept as a page'));
    await field.goto(`http://localhost:${port}/#/devices/devices/chromafield/~edit/microcell-program`);
    await editor.waitFor({ timeout: 10000 });
    await field.waitForTimeout(800);
    await factory(0);
    n = await at();
    await choose(editor.getByLabel('Load a kept preset'), 'Glow test');
    await field.getByRole('button', { name: 'Load', exact: true }).click({ timeout: 5000 });
    await field.waitForTimeout(500);
    const loaded = await cfg(n);
    expect(
      loaded.length === set.length && loaded.every(([, b]) => b[0] === 0xb1),
      `the kept preset loaded back as its controls by NRPN: ${loaded.length} messages, ${set.length} set from the factory preset`,
    );
    n = await at();
    await field.getByRole('button', { name: 'Undo' }).last().click({ timeout: 5000 });
    await field.waitForTimeout(500);
    const undone = await cfg(n);
    expect(undone.length === loaded.length, `Undo sends back what it held before the load: ${undone.length} messages`);
    await shot(field, '5-chromafield-program');
    // its page as a layer, the same values at the device's address (decision 210): shown and sent as before
    const kept = await field.evaluate(async () => {
      const dir = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('processors')).getDirectoryHandle('presets');
      const file = await dir.getFileHandle('glow-test.md');
      const [head, rows] = (await (await file.getFile()).text()).split('\n---\n')[0].split('\nparameters:\n');
      const set = rows.split('\n').map((r) => r.replace(/^ {2}(.+): /, '  "[[devices/chromafield]].$1": '));
      const w = await file.createWritable();
      await w.write(
        `${head
          .replace('kind: processor', 'kind: layer')
          .split('\n')
          .filter((l) => !/^(engine|stream|source):/.test(l))
          .join('\n')}\nset:\n${set.join('\n')}\n---\n`,
      );
      await w.close();
      return set.length;
    });
    await field.goto(`http://localhost:${port}/#/processors/processors/presets/glow-test`);
    await field.reload();
    const values = field.getByRole('region', { name: "Glow test's values" });
    await values.getByRole('button', { name: 'Send to ChromaField' }).waitFor({ timeout: 15000 });
    expect((await values.getByRole('row').count()) === kept, `the preset's page as a layer: ${kept} values, ${await values.getByRole('row').count()} shown`);
    n = await at();
    await values.getByRole('button', { name: 'Send to ChromaField' }).click();
    await field.getByRole('button', { name: 'Load', exact: true }).click({ timeout: 5000 });
    await field.waitForTimeout(500);
    // (nothing of it known after the reload, so every value is sent, four messages each)
    expect((await cfg(n)).length === kept * 4, `the layer sent as a preset is: ${(await cfg(n)).length} messages for ${kept} values`);
    await shot(field, '5-preset-layer');
    // the Circuit Tracks' channels passed as played (AS_PLAYED) to ChromaField: what the matrix keeps
    await field.evaluate(() => localStorage.setItem('cell-universe.patch', JSON.stringify([{ from: 'devices/circuit-tracks', to: 'devices/chromafield', channel: 0 }])));
    await field.reload();
    await field.waitForTimeout(2500);
    n = await at();
    await field.evaluate(() => {
      window.__fakes.emit('circuit-tracks', [0x90, 64, 90]);
      window.__fakes.emit('circuit-tracks', [0x99, 36, 90]);
    });
    await field.waitForTimeout(500);
    const passed = (await log(n)).filter(([, b]) => b[0] !== 0xf0);
    expect(
      JSON.stringify(passed) ===
        JSON.stringify([
          ['ChromaField', [0x90, 64, 90]],
          ['ChromaField', [0x99, 36, 90]],
        ]),
      `the Circuit Tracks' synth and drums passed to ChromaField's music port on their channels: ${JSON.stringify(passed)}`,
    );
  }
  step('fifth: its own face, from its manifest, set by NRPN on its configuration port (decision 171)');
  {
    const fifth = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    fifth.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
    await fifth.addInitScript(fakeDevices, [{ driver: 'microcell-fifth' }]);
    await fifth.goto(`http://localhost:${port}/#/devices`);
    await fifth.getByText(/fifth/).first().waitFor({ timeout: 30000 });
    await fifth.getByRole('button', { name: /^Add/ }).first().click();
    await fifth.waitForTimeout(1200);
    await fifth.goto(`http://localhost:${port}/#/devices/devices/fifth/~control/remote`);
    await fifth
      .getByRole('slider', { name: /Tempo/i })
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push("fifth's face shows no Tempo"));
    await shot(fifth, '6-fifth-face');
    const n = await fifth.evaluate(() => window.__fakes.log.length);
    await fifth.getByRole('slider', { name: /Tempo/i }).first().focus();
    await fifth.keyboard.press('ArrowUp');
    await fifth.waitForTimeout(300);
    const knob = await fifth.evaluate(
      (from) =>
        window.__fakes.log
          .slice(from)
          .filter((l) => l.bytes[0] !== 0xf0)
          .map((l) => [l.to, l.bytes]),
      n,
    );
    expect(
      knob.length > 0 && knob.every(([to, b]) => to === 'fifth Config' && b[0] === 0xb0) && knob[0][1][2] === 0,
      `Tempo set by NRPN 0 on channel 1 of its configuration port: ${JSON.stringify(knob)}`,
    );
  }
  step('fifth on controls its driver does not keep: its own manifest read and its driver learned from it (decision 172)');
  {
    const kept = JSON.parse(readFileSync(new URL('../../src/core/devices/microcell/manifests.json', import.meta.url), 'utf8')).manifests.fifth.text;
    const theirs = kept.replace(/"version":"[^"]*"/, '"version":"0.0.0-next.77"').replaceAll('"label":"Tempo"', '"label":"BPM"');
    const fifth = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    fifth.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
    await fifth.addInitScript(fakeDevices, [{ driver: 'microcell-fifth', options: { manifest: theirs, version: '0.0.0-next.77' } }]);
    await fifth.goto(`http://localhost:${port}/#/devices`);
    await fifth.getByText(/fifth/).first().waitFor({ timeout: 30000 });
    await fifth.getByRole('button', { name: /^Add/ }).first().click();
    await fifth.waitForTimeout(1200);
    // read as it connects (added here), no click: its own manifest asked of it, its Pages out of reach
    await fifth.goto(`http://localhost:${port}/#/devices/devices/fifth`);
    await fifth
      .getByText(/its own: 285 controls, read from it/)
      .first()
      .waitFor({ timeout: 30000 })
      .catch(() => fail.push("fifth isn't read as it connects, or its page doesn't say the manifest it brought was read"));
    const asked = await fifth.evaluate(() => window.__fakes.log.filter((l) => l.bytes[0] === 0xf0 && l.bytes[4] === 0x03).length);
    expect(asked > 300, `its manifest asked for chunk by chunk (SysEx 03): ${asked} requests`);
    await fifth.goto(`http://localhost:${port}/#/devices/devices/fifth/~control/remote`);
    await fifth
      .getByRole('slider', { name: /BPM/ })
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push("fifth's learned face shows no BPM"));
    await shot(fifth, '7-fifth-learned');
    // kept in this browser: the next visit knows it before it is read
    await fifth.reload();
    await fifth
      .getByRole('slider', { name: /BPM/ })
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push("fifth's learned face is gone after a reload"));
    // forgotten on Manage: the controls its driver keeps again
    await fifth.goto(`http://localhost:${port}/#/devices/devices/fifth/~manage/driver`);
    await fifth
      .getByRole('button', { name: 'Forget it' })
      .click({ timeout: 10000 })
      .catch(() => fail.push('no Forget it on its Manage page'));
    await fifth.goto(`http://localhost:${port}/#/devices/devices/fifth/~control/remote`);
    await fifth
      .getByRole('slider', { name: /Tempo/ })
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => fail.push("fifth's face isn't its driver's own once forgotten"));
  }
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.map((f) => `✗ ${f}`).join('\n'));
  process.exit(1);
}
console.log('✓ a microcell update end to end, ChromaField played and its program edited, fifth set from its own face, and its own manifest learned');
