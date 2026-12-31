// The generic driver and a device's ports told apart end to end (decision 081), run by hand, not by verify: it needs
// Chromium and takes about 20 s. Web MIDI is stubbed as Chrome for Android lists the owner's devices (cell-universe#60):
// the L6max's three ports each named `L6max`, the NTS-1 digital kit mkII, and a synth no driver knows. The L6max is
// found once by its second port, its other two its own; the NTS-1, two ports of one name, found as one speaking by its
// second (where its keys' notes come in on the owner's unit), added with its firmware chain on its page; Read asks who it
// is by that port and names Korg; its keys play a note on channel 1 there, then by its first port once the person chooses
// it; an error nothing caught raises a notice; the stranger's page naming its jacks, channels, programs and controls
// (decision 212), its Setup, Stage and face say them; the devices view, reloaded, and the MIDI tab draw (they once failed).
// SHOTS=<dir> keeps pictures.
//   node tools/generic/e2e.mjs            (starts Vite on a free port, and stops it)

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

function fakeAndroid() {
  const sent = (window.__sent = []);
  const listeners = new Map();
  window.__hear = (id, data) => listeners.forEach((pid, l) => pid === id && l({ data: new Uint8Array(data), timeStamp: performance.now() }));
  const port = (id, name, type) => {
    const p = {
      id,
      name,
      manufacturer: '',
      type,
      state: 'connected',
      connection: 'open',
      addEventListener: (_t, l) => listeners.set(l, id),
      removeEventListener: (_t, l) => listeners.delete(l),
      open: async () => p,
      close: async () => p,
      send: (data) => {
        sent.push([id, ...data]);
        // the NTS-1 answers the Universal Device Inquiry as Korg's MIDI implementation 1.00 lays it out (1-3): family 73 01,
        // model 01 00, then minor and major, here 1.3 (the unit's own bytes still to be seen on hardware, cell-universe#60)
        if (id === 'out-nts2' && data[0] === 0xf0 && data[1] === 0x7e && data[3] === 0x06 && data[4] === 0x01) {
          const reply = new Uint8Array([0xf0, 0x7e, 0x00, 0x06, 0x02, 0x42, 0x73, 0x01, 0x01, 0x00, 0x03, 0x00, 0x01, 0x00, 0xf7]);
          setTimeout(() => listeners.forEach((pid, l) => pid === 'in-nts2' && l({ data: reply })), 5);
        }
        // and its current program's dump request (1-4 (1)) by a program TABLE 2 lays out, in 7-bit data (NOTE 1): its units
        // by name at 40, 124, 180 and 236, its knobs left at zero
        if (id === 'out-nts2' && [0xf0, 0x42, 0x30, 0x00, 0x01, 0x73, 0x10].every((b, i) => data[i] === b)) {
          const b = new Uint8Array(505);
          const ascii = (at, s) => [...s].forEach((c, i) => (b[at + i] = c.charCodeAt(0)));
          [
            [0, 'PROG'],
            [12, 'Bass 1'],
            [40, 'SAW'],
            [124, 'CHORUS'],
            [180, 'STEREO'],
            [236, 'HALL'],
            [501, 'PRED'],
          ].forEach(([at, s]) => ascii(at, s));
          const seven = [];
          for (let i = 0; i < b.length; i += 7) {
            const set = [...b.slice(i, i + 7)];
            seven.push(
              set.reduce((top, x, j) => top | (((x >> 7) & 1) << j), 0),
              ...set.map((x) => x & 0x7f),
            );
          }
          const reply = new Uint8Array([0xf0, 0x42, 0x30, 0x00, 0x01, 0x73, 0x40, ...seven, 0xf7]);
          setTimeout(() => listeners.forEach((pid, l) => pid === 'in-nts2' && l({ data: reply })), 5);
        }
      },
      clear() {},
    };
    return p;
  };
  const ins = [
    ['in1', 'L6max'],
    ['in2', 'L6max'],
    ['in3', 'L6max'],
    ['in-nts', 'NTS-1 digital kit mkII'],
    // a second port of its name, as Android may list it: two of one name once crashed the Devices view and the MIDI tab
    ['in-nts2', 'NTS-1 digital kit mkII'],
    ['in-x', 'Mystery Synth'],
  ];
  const outs = [
    ['out1', 'L6max'],
    ['out2', 'L6max'],
    ['out3', 'L6max'],
    ['out-nts', 'NTS-1 digital kit mkII'],
    ['out-nts2', 'NTS-1 digital kit mkII'],
    ['out-x', 'Mystery Synth'],
  ];
  const inputs = new Map(ins.map(([id, n]) => [id, port(id, n, 'input')]));
  const outputs = new Map(outs.map(([id, n]) => [id, port(id, n, 'output')]));
  const access = { inputs, outputs, sysexEnabled: true, onstatechange: null, addEventListener() {}, removeEventListener() {} };
  navigator.requestMIDIAccess = async () => access;
  const query = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d.name === 'midi' ? Promise.resolve({ state: 'granted' }) : query(d));
}

const fail = [];
const expect = (ok, what) => ok || fail.push(what);
const step = (what) => console.log(`… ${what}`);
const port = 5300 + Math.floor(Math.random() * 500);
const vite = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: ['ignore', 'pipe', 'inherit'], detached: true });
await new Promise((resolve) => vite.stdout.on('data', (d) => String(d).includes('Local') && resolve()));
const browser = await chromium.launch();
const shot = async (page, name) => process.env.SHOTS && (await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }));
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
  page.on('console', (m) => m.type() === 'error' && fail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail.push(`page error: ${e.message}`));
  await page.addInitScript(fakeAndroid);
  // its firmware unread until Read is clicked, and one inquiry then: no read as it connects (decision 173)
  await page.addInitScript(() => localStorage.setItem('cell-universe.device-read-on-connect', 'off'));

  step('the devices view: the L6max once, the NTS-1 by its second port, and the stranger as a MIDI device; no port left over');
  await page.goto(`http://localhost:${port}/#/devices`);
  // the view's lines, not the Drivers pane's beside it, which are Folds too
  const card = (what) => page.locator('article.cell-ui-fold:not(.drivers article)', { hasText: what });
  await card('NTS-1').first().waitFor({ timeout: 30000 });
  expect((await card('LiveTrak L6max').count()) === 1, 'the L6max found once');
  expect((await card('L6max').getByText('L6max #2').count()) === 1, 'the L6max speaking by its second port');
  expect((await card('Korg NTS-1 digital kit mkII').count()) === 1, 'the NTS-1 by its driver');
  expect(
    (await card('NTS-1')
      .getByText(/speaks\s*NTS-1 digital kit mkII #2/)
      .count()) === 1,
    'the NTS-1 speaking by its second port',
  );
  expect((await card('a MIDI device no driver knows yet').count()) === 1, 'the stranger offered as a MIDI device');
  await shot(page, '1-devices');
  // a port no device speaks for is this computer's own (decision 167): here, every one is a device's
  await page.goto(`http://localhost:${port}/#/devices/computer/~edit/midi/ports`);
  await page.getByText('Every MIDI port is a device’s.').waitFor({ timeout: 5000 });
  expect(true, 'no port left a stranger: none among this computer’s own');
  await page.goto(`http://localhost:${port}/#/devices`);
  await card('Korg NTS-1').first().waitFor({ timeout: 10000 });

  step('the NTS-1 added: its page says where it is and its firmware chain');
  await card('Korg NTS-1').getByRole('button', { name: 'Add to the library' }).click();
  await page.waitForTimeout(1500);
  const name = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
    for await (const [n] of dir.entries()) if (n.endsWith('.md')) return n.slice(0, -3);
  });
  await page.goto(`http://localhost:${port}/#/devices/devices/${name}`);
  const firmware = page.locator('dd.firmware');
  await firmware.getByText('korg-nts-1-mk2@unread', { exact: true }).waitFor({ timeout: 10000 });
  expect(/assumed/.test(await firmware.innerText()), 'its release assumed');
  expect(/Its layers: midi@1\.0 → korg-nts-1-mk2@unread/.test((await firmware.getAttribute('title')) ?? ''), 'its chain from MIDI 1.0 on its firmware');

  step('what it runs said, kept on its page as firmware:, and undone (decision 077)');
  await firmware.getByRole('button', { name: 'Say…' }).click();
  await page.getByRole('dialog').getByLabel('Firmware').fill('korg-nts-1-mk2@1.0');
  await page.getByRole('dialog').getByRole('button', { name: 'Say' }).click();
  await firmware.getByText('korg-nts-1-mk2@1.0', { exact: true }).waitFor({ timeout: 10000 });
  expect(/said/.test(await firmware.innerText()), 'its release said');
  const pageText = () =>
    page.evaluate(async (n) => {
      const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
      return (await (await dir.getFileHandle(`${n}.md`)).getFile()).text();
    }, name);
  expect(/\nfirmware: korg-nts-1-mk2@1\.0\n/.test(await pageText()), 'firmware: kept on its page');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await firmware.getByText('korg-nts-1-mk2@unread', { exact: true }).waitFor({ timeout: 10000 });
  expect(!/firmware:/.test(await pageText()), 'undone, its page as it was');

  step('Read: the Universal Device Inquiry sent by its second port, the reply named Korg, its release read as 1.3');
  await page.getByRole('button', { name: /^Read/ }).first().click();
  await page.getByText('Korg', { exact: true }).first().waitFor({ timeout: 10000 });
  const inquiry = await page.evaluate(() => window.__sent.filter((m) => m[1] === 0xf0 && m[2] === 0x7e));
  expect(
    inquiry.length === 1 && inquiry[0][0] === 'out-nts2' && inquiry[0].slice(1).join(',') === '240,126,127,6,1,247',
    `one inquiry by its second port, got ${JSON.stringify(inquiry)}`,
  );
  // its reply's version bytes read as the release it runs, kept on its page (cell-universe#107)
  await firmware.getByText('korg-nts-1-mk2@1.3', { exact: true }).waitFor({ timeout: 10000 });
  expect(/read/.test(await firmware.innerText()), 'its release read');
  let kept = '';
  for (let i = 0; i < 20 && !/\nfirmware: korg-nts-1-mk2@1\.3\n/.test(kept); i++) kept = await page.waitForTimeout(250).then(pageText);
  expect(/\nfirmware: korg-nts-1-mk2@1\.3\n/.test(kept), `the release read kept on its page (${(/firmware: .*/.exec(kept) ?? ['none'])[0]})`);
  await shot(page, '2-nts-1');

  step('the snapshot Read made opens (it once failed on a duplicate key)');
  const snap = await page.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('library');
    const walk = async (dir, at) => {
      for await (const [n, h] of dir.entries()) {
        if (h.kind === 'directory') {
          const f = await walk(h, `${at}${n}/`);
          if (f) return f;
        } else if (n.endsWith('.md') && (await (await h.getFile()).text()).includes('taken:')) return `${at}${n.slice(0, -3)}`;
      }
    };
    return walk(root, '');
  });
  expect(!!snap, 'a snapshot written');
  const here = page.url();
  await page.goto(`http://localhost:${port}/#/devices/${snap}`);
  await page.getByText('Korg').filter({ visible: true }).first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
  expect((await page.getByText(/failed/).count()) === 0, `the snapshot ${snap} drawn`);
  await shot(page, '2b-snapshot');
  await page.goto(here);
  await page.getByRole('button', { name: /^Read/ }).first().waitFor({ timeout: 10000 });

  step('Read again: nothing changed, so the snapshot only says it was seen so until now, one span of its History (decision 087)');
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: /^Read/ }).first().click();
  await page
    .getByText(/^Read .*: unchanged since/)
    .first()
    .waitFor({ timeout: 10000 });
  const spans = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('snapshots');
    const out = [];
    for await (const [n, h] of dir.entries()) if (n.endsWith('.md')) out.push(await (await h.getFile()).text());
    return out;
  });
  expect(spans.length === 1 && /\nuntil: /.test(spans[0]), `one snapshot, its until moved: ${spans.length} written`);
  // its history under Manage, its keys under Use, how it is spoken to on its own page: each part a page (decisions 091 and 147)
  const at = (part) => page.goto(`http://localhost:${port}/#/devices/devices/${name}${part ? `/~${part}` : ''}`);
  await at('manage/history');
  await page
    .getByText(/^until \d{4}-/)
    .first()
    .waitFor({ timeout: 5000 });
  await shot(page, '2c-history');
  await at('control');

  const play = async () => {
    const key = page
      .locator('section[aria-label="Remote"]')
      .getByRole('button', { name: /^C-?\d+$/ })
      .first();
    const box = await key.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.8);
    await page.mouse.down();
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(300);
  };
  const notes = (port) => page.evaluate((p) => window.__sent.filter((m) => m[0] === p && m[1] !== 0xf0).map((m) => m.slice(1)), port);

  step('its keys: a note on channel 1 by its second port, notes only');
  await play();
  const played = await notes('out-nts2');
  expect(played.length >= 1 && (played[0][0] & 0xf0) === 0x90 && (played[0][0] & 0x0f) === 0, `a note on channel 1, got ${JSON.stringify(played)}`);
  expect(
    played.every((m) => (m[0] & 0xf0) === 0x90 || (m[0] & 0xf0) === 0x80),
    `notes only, got ${JSON.stringify(played)}`,
  );
  await shot(page, '3-played');

  step('spoken to by its first port instead, as the person chooses, kept across a reload');
  await at('');
  await page.locator('label', { hasText: 'speaks by' }).locator('select').selectOption('1');
  await page.waitForTimeout(300);
  await page.reload();
  await page.locator('label', { hasText: 'speaks by' }).locator('select').waitFor({ timeout: 30000 });
  await at('control');
  await page.waitForTimeout(500);
  await play();
  expect((await notes('out-nts')).length >= 1, 'a note by its first port once chosen');
  const elsewhere = await page.evaluate(() => window.__sent.filter((m) => m[0] !== 'out-nts' && m[0] !== 'out-nts2'));
  expect(elsewhere.length === 0, `nothing sent to any other device, got ${JSON.stringify(elsewhere)}`);

  step('the stranger described on its page (decision 212): its jacks, channels, programs and controls by the names given');
  await page.goto(`http://localhost:${port}/#/devices`);
  await card('Mystery Synth').first().getByRole('button', { name: 'Add to the library' }).click();
  await page.waitForTimeout(1500);
  const described = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('library')).getDirectoryHandle('devices');
    for await (const [n, h] of dir.entries()) {
      const text = n.endsWith('.md') ? await (await h.getFile()).text() : '';
      if (!text.includes('driver: midi-device')) continue;
      const said = [
        'jacks:',
        ...['  - label: MIDI In', '    in: midi', '  - label: Main out', '    out: audio', '    channels: 2'],
        'parts:',
        ...['  - id: synth1', '    channel: 1', '  - id: drums', '    channel: 10', '    notes:', '      - note: 36', '        name: kick'],
        'programs:',
        ...['  - part: synth1', '    program: 1', '    name: epiano'],
        'controls:',
        ...['  - part: synth1', '    cc: 10', '    name: waveform', '    values:', '      - name: sine', '        from: 0', '        to: 25'],
        ...['      - name: square', '        from: 26', '        to: 50'],
        ...['  - part: synth1', '    cc: 42', '    name: tone', '    when: 1'],
      ].join('\n');
      const w = await h.createWritable();
      await w.write(text.replace(/^---\n/, `---\n${said}\n`).replace(/^(---\n)([^]*?\n)(kind: device\n)/, '$1$3$2'));
      await w.close();
      return n.slice(0, -3);
    }
  });
  expect(!!described, 'the stranger kept as a page');
  await page.goto(`http://localhost:${port}/#/devices/devices/${described}`);
  await page.reload();
  const drawn = page.locator('main');
  await drawn.getByText('Main out').first().waitFor({ timeout: 30000 });
  expect((await drawn.getByText('MIDI In', { exact: true }).count()) >= 1, 'its Setup by the jacks named');
  await shot(page, '5-described-setup');
  await page
    .getByRole('button', { name: 'Stage', exact: true })
    .or(page.getByRole('radio', { name: 'Stage', exact: true }))
    .first()
    .click();
  await drawn.getByText('drums').first().waitFor({ timeout: 5000 });
  expect((await drawn.getByText('synth1').count()) >= 2, 'its Stage by the channels named');
  await shot(page, '6-described-stage');
  await drawn.getByText('Voices', { exact: true }).last().click();
  // its face: no program was heard, so none is said to play, and the control of one program alone isn't shown
  await drawn.getByText('waveform', { exact: true }).waitFor({ timeout: 5000 });
  const words = await drawn.innerText();
  for (const w of ['epiano', 'sine', 'square']) expect(words.includes(w), `${w} on its face`);
  expect(!/\btone\b/.test(words), 'a control of one program not shown before that program is heard');
  await shot(page, '7-described-face');

  step('what it sends said by those names in the MIDI log, and the control of one program on its face once that program plays');
  await page.goto(`http://localhost:${port}/#/midi`);
  await page.getByRole('button', { name: 'Listen', exact: true }).click();
  await page.evaluate(() => [[0xc0, 0], [0xb0, 42, 9], [0xb0, 10, 30], [0x99, 36, 90]].forEach((m) => window.__hear('in-x', m))); // prettier-ignore
  const log = page.getByRole('log', { name: 'Messages' });
  await log.getByText('= square').waitFor({ timeout: 5000 });
  const logged = (await log.innerText()).replace(/\s+/g, ' ');
  for (const w of [/program ?= epiano/, /tone synth1/, /waveform ?= square/, /drums/]) expect(w.test(logged), `${w} in the log: ${logged}`);
  await shot(page, '8-described-log');
  await page.goto(`http://localhost:${port}/#/devices/devices/${described}`);
  await page
    .getByRole('button', { name: 'Stage', exact: true })
    .or(page.getByRole('radio', { name: 'Stage', exact: true }))
    .first()
    .click();
  await drawn.getByText('Voices', { exact: true }).last().click();
  await drawn.getByText('tone', { exact: true }).first().waitFor({ timeout: 5000 });
  await shot(page, '9-described-played');

  step('a failure nothing caught raises an error notice and a problem');
  await page.evaluate(() =>
    setTimeout(() => {
      throw new Error('a test alarm');
    }),
  );
  await page.getByText('Something failed: a test alarm').first().waitFor({ timeout: 5000 });
  fail.splice(0, fail.length, ...fail.filter((f) => !f.includes('a test alarm')));

  step('reloaded on the devices view, then the MIDI tab: each device once, no view failing');
  await page.goto(`http://localhost:${port}/#/devices`);
  await page.reload();
  await page.getByRole('heading', { name: 'Known' }).first().waitFor({ timeout: 30000 });
  expect((await page.getByText(/This view failed/).count()) === 0, 'the devices view drawn');
  await page.getByRole('button', { name: /MIDI/ }).first().click();
  await page.waitForTimeout(1000);
  expect((await page.getByText(/This tab failed/).count()) === 0, 'the MIDI tab drawn');
  await shot(page, '4-midi-tab');
} finally {
  await browser.close();
  process.kill(-vite.pid);
}
if (fail.length) {
  console.error(fail.map((f) => `✗ ${f}`).join('\n'));
  process.exit(1);
}
console.log('✓ the generic driver end to end');
