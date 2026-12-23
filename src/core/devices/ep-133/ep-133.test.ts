import { Cmd, FileOp, pack7, parseMessage, Session, type Transport } from '@yggi/ep133-sysex';
import { FakeDevice } from '@yggi/ep133-sysex/testing';
import { describe, expect, it } from 'vitest';
import { decodeWav } from '../../wav';
import { slotLayout } from './driver';
import { isSnapshot, readEntry, readLibrary, FORMAT, type DevicePage, type LibraryPage } from '../../format/library';
import { devicePage, discover, EP_133_DRIVER, keptFrom, readEp133, snapshotFiles, type Link, type Progress, type ReadOptions } from '../index';
import { modelOf, modelTransport } from '../model';
import type { Ep133Pads, Ep133Sound as Sound } from './model';

/** A sound's PCM: s16 little-endian, a ramp, so every byte is known. */
const ramp = (frames: number, step: number) => {
  const pcm = new Uint8Array(frames * 2);
  const view = new DataView(pcm.buffer);
  for (let i = 0; i < frames; i++) view.setInt16(i * 2, (i * step) % 30000, true);
  return pcm;
};

/** The EP-133's model (decision 112) holding `sounds`, and `pads` where given, as a transport a session opens over. */
const ep133 = (sounds: readonly Sound[], pads?: Ep133Pads) => modelTransport(modelOf(EP_133_DRIVER, { sounds, ...(pads ? { pads } : {}) })!);

/**
 * A device in a state it shouldn't be in, the test's and not the model's: a STAT of one of `nodes` answered for the
 * next node, which holds no sound of its own.
 */
function statsAnother(inner: ReturnType<typeof ep133>, nodes: readonly number[]): ReturnType<typeof ep133> {
  return {
    ...inner,
    send(bytes) {
      const m = parseMessage(bytes);
      const p = m.kind === 'te' && m.cmd === Cmd.FILE ? m.payload : undefined;
      const node = p && p[0] === FileOp.STAT ? (p[1]! << 8) | p[2]! : -1;
      if (!p || !nodes.includes(node)) return inner.send(bytes);
      inner.send(Uint8Array.from([...bytes.slice(0, 9), ...pack7(Uint8Array.from([p[0]!, ((node + 1) >> 8) & 0xff, (node + 1) & 0xff, ...p.slice(3)])), 0xf7]));
    },
  };
}

const sha256 = async (b: Uint8Array) => Buffer.from(await crypto.subtle.digest('SHA-256', b as BufferSource)).toString('hex');

/** A link as the web builds one (src/web/local/midi.ts `linkOver`), with ep133-sysex's session over the same transport. */
function linkOver(transport: Transport): Link & { close(): void } {
  const ep133 = new Session(transport);
  return {
    session: ep133,
    send: (b) => transport.send(b),
    pause: async () => undefined,
    request: (bytes, fits, ms) =>
      new Promise((resolve) => {
        const stop = transport.onMessage((m) => {
          if (!fits(m)) return;
          clearTimeout(timer);
          stop();
          resolve(m);
        });
        const timer = setTimeout(() => (stop(), resolve(null)), ms);
        transport.send(bytes);
      }),
    close: () => ep133.close(),
  };
}

/** The ops of the file commands a fake was sent, as ep133-sysex numbers them. */
const fileOps = (device: { readonly sent: readonly Uint8Array[] }) =>
  device.sent.flatMap((b) => {
    const m = parseMessage(b);
    return m.kind === 'te' && m.cmd === Cmd.FILE ? [m.payload[0]!] : [];
  });

/** The WAV a slot should become, written here independently: a canonical 44-byte header over the device's bytes. */
function expectedWav(pcm: Uint8Array): number[] {
  const le = (n: number, bytes: number) => Array.from({ length: bytes }, (_, i) => (n >>> (8 * i)) & 0xff);
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
  return [
    ...ascii('RIFF'),
    ...le(36 + pcm.length, 4),
    ...ascii('WAVEfmt '),
    ...le(16, 4),
    ...le(1, 2),
    ...le(1, 2),
    ...le(46875, 4),
    ...le(93750, 4),
    ...le(2, 2),
    ...le(16, 2),
    ...ascii('data'),
    ...le(pcm.length, 4),
    ...pcm,
  ];
}

const device = (): DevicePage => {
  const [found] = discover({ inputs: [{ id: 'i', name: 'EP-133 KO II MIDI 1' }], outputs: [{ id: 'o', name: 'EP-133 KO II MIDI 1' }] });
  const page = devicePage({ midi: found! }, '2026-12-05T15:00:00Z');
  const read = readEntry(page.path.slice(0, -3), page.data as string);
  if (!('page' in read) || read.page.kind !== 'device') throw new Error('device');
  return read.page;
};

/** A library of text pages and the names of its other files, read back. */
function library(files: readonly { path: string; data: string | Uint8Array }[]) {
  const texts: Record<string, string> = { 'universe.md': `---\nformat: ${FORMAT}\n---\n` };
  for (const f of files) if (typeof f.data === 'string') texts[f.path] = f.data;
  return readLibrary(
    texts,
    files.filter((f) => typeof f.data !== 'string').map((f) => f.path),
  );
}

const read = async (transport: Transport, options: ReadOptions = {}) => {
  const link = linkOver(transport);
  try {
    return await readEp133(link, options);
  } finally {
    link.close();
  }
};

describe('the EP-133 driver, against ep133-sysex’s FakeDevice', () => {
  it('lists /sounds across its pages, by name and slot, and asks for no audio', async () => {
    const fake = new FakeDevice();
    const progress: Progress[] = [];
    const state = await read(fake, { onProgress: (p) => progress.push(p) });
    expect(state.problems).toEqual([]);
    expect(state.placements).toHaveLength(34);
    // the fake's captured metadata carries the slot's crc, as the device reports it
    expect(state.placements[0]).toEqual({ slot: '001', name: 'micro kick', crc: expect.stringMatching(/^\d+$/) });
    expect(state.placements[33]!.slot).toBe('034');
    expect(state.held).toEqual([]);
    expect(state.facts).toContainEqual({ label: 'OS', value: '2.5.1' });
    // the OS its release on TE's stock line (decision 077)
    expect(state.firmware).toBe('te-ep-133@2.5.1');
    expect(state.facts).toContainEqual({ label: 'Sounds', value: '34 (1.30 MB)' });
    expect(state.facts.map((f) => f.label)).not.toContain('Serial');
    expect(progress.at(-1)).toEqual({ phase: 'naming', done: 34, total: 34, current: '034 micro kick' });
    // FILE_INIT, LIST by page, METADATA GET: the read tier, and no GET
    expect(new Set(fileOps(fake))).toEqual(new Set([FileOp.INIT, FileOp.LIST, FileOp.METADATA]));
  });

  it('pulls two sounds as WAVs, the device’s bytes under a 44-byte header, and snapshots them', async () => {
    const sounds = [
      { node: 1, name: 'micro kick', pcm: ramp(350, 7) },
      { node: 205, name: 'Snare / Rim', pcm: ramp(90, 331) },
    ];
    const fake = ep133(sounds);
    const progress: Progress[] = [];
    const state = await read(fake, { download: true, onProgress: (p) => progress.push(p) });
    expect(state.problems).toEqual([]);
    expect(state.held.map((h) => [h.slot, h.name, h.format, h.audio])).toEqual([
      ['001', 'micro kick', 'wav', { rate: 46875, channels: 1, bits: 16, frames: 350 }],
      ['205', 'Snare / Rim', 'wav', { rate: 46875, channels: 1, bits: 16, frames: 90 }],
    ]);
    expect([...state.held[0]!.bytes]).toEqual(expectedWav(sounds[0]!.pcm));
    expect([...state.held[1]!.bytes]).toEqual(expectedWav(sounds[1]!.pcm));
    expect(progress.filter((p) => p.phase === 'pulling').map((p) => `${p.done}/${p.total}`)).toEqual(['0/2', '1/2', '1/2', '2/2']);
    // two opens; slot 1's 700 bytes take three pages of 320, slot 205's 180 one
    expect(fileOps(fake).filter((op) => op === FileOp.GET)).toHaveLength(2 + 3 + 1);

    const page = device();
    const snap = await snapshotFiles(page, state, { taken: '2026-12-05T15:01:02Z', sha256, known: new Set(), keep: true });
    const [kick, snare] = await Promise.all(state.held.map((h) => sha256(h.bytes)));
    expect(snap.files.map((f) => f.path)).toEqual([
      `recordings/ep-133/micro-kick-${kick!.slice(0, 8)}.wav`,
      `recordings/ep-133/micro-kick-${kick!.slice(0, 8)}.md`,
      `recordings/ep-133/snare-rim-${snare!.slice(0, 8)}.wav`,
      `recordings/ep-133/snare-rim-${snare!.slice(0, 8)}.md`,
      'snapshots/ep-133-ko-ii-2026-12-05t150102z.md',
    ]);
    const lib = library([{ path: 'devices/ep-133-ko-ii.md', data: `---\nkind: device\ntitle: EP-133 KO II\ndriver: ep-133\n---\n` }, ...snap.files]);
    expect(lib.problems).toEqual([]);
    expect(lib.pages.get(`recordings/ep-133/micro-kick-${kick!.slice(0, 8)}`)).toMatchObject({
      kind: 'recording',
      format: 'wav',
      title: 'micro kick',
      source: { page: 'devices/ep-133-ko-ii' },
      hash: `sha256:${kick}`,
      rate: 46875,
      channels: 1,
      bits: 16,
      frames: 350,
    });
    expect(lib.pages.get(snap.name)).toMatchObject({
      kind: 'bundle',
      device: 'devices/ep-133-ko-ii',
      taken: '2026-12-05T15:01:02Z',
      placements: [
        { slot: '001', item: `sha256:${kick}`, name: 'micro kick' },
        { slot: '205', item: `sha256:${snare}`, name: 'Snare / Rim' },
      ],
    });
  });

  it('pulls a stereo slot beside a mono one, each as its metadata and its size say', async () => {
    // a stereo slot's bytes as interleaved left and right: 60 frames, the left rising, the right falling
    const frames = 60;
    const pcm = new Uint8Array(frames * 4);
    const v = new DataView(pcm.buffer);
    for (let i = 0; i < frames; i++) (v.setInt16(i * 4, i * 100, true), v.setInt16(i * 4 + 2, -i * 100, true));
    const sounds = [
      { node: 1, name: 'mono kick', pcm: ramp(80, 7), end: 80 },
      { node: 2, name: 'stereo pad', pcm, channels: 2, end: frames },
    ];
    const state = await read(ep133(sounds), { download: true });
    expect(state.problems).toEqual([]);
    expect(state.held.map((h) => h.audio)).toEqual([
      { rate: 46875, channels: 1, bits: 16, frames: 80 },
      { rate: 46875, channels: 2, bits: 16, frames },
    ]);
    const wav = decodeWav(state.held[1]!.bytes);
    if ('problem' in wav) throw new Error(wav.problem);
    expect(wav.channels).toHaveLength(2);
    expect(Math.round(wav.channels[0]![10]! * 32768)).toBe(1000);
    expect(Math.round(wav.channels[1]![10]! * 32768)).toBe(-1000);
  });

  it('says where a slot’s metadata and its size disagree, and refuses a format it does not know', async () => {
    const sounds = [
      { node: 1, name: 'said mono', pcm: ramp(100, 3), end: 50 },
      { node: 2, name: 'floaty', pcm: ramp(40, 3), format: 'f32' },
    ];
    const state = await read(ep133(sounds), { download: true });
    expect(state.problems).toEqual([
      'slot 001: its metadata says 1 channel, but its 200 bytes hold its 50 frames as 2; read as 1',
      'slot 002: its format is f32, not s16, so it is not read',
    ]);
    expect(state.held.map((h) => [h.slot, h.audio?.channels])).toEqual([['001', 1]]);
  });

  it('reads a slot’s layout from its metadata, its size where the metadata is silent', () => {
    expect(slotLayout({ channels: 2, format: 's16' }, 400)).toEqual({ channels: 2 });
    expect(slotLayout({ 'sample.end': 100 }, 400)).toEqual({ channels: 2 });
    expect(slotLayout({ 'sample.end': 100 }, 200)).toEqual({ channels: 1 });
    expect(slotLayout(null, 200)).toEqual({ channels: 1 });
    expect(slotLayout({ channels: 6 }, 200).problem).toMatch(/6 channels/);
  });

  it('pulls again only what changed, and keeps nothing the library holds', async () => {
    const sounds = [
      { node: 1, name: 'micro kick', pcm: ramp(350, 7) },
      { node: 2, name: 'hat', pcm: ramp(40, 3) },
    ];
    const page = device();
    const first = await read(ep133(sounds), { download: true });
    const snap = await snapshotFiles(page, first, { taken: '2026-12-05T15:01:02Z', sha256, known: new Set(), keep: true });
    const lib = library([{ path: 'devices/ep-133-ko-ii.md', data: `---\nkind: device\ntitle: EP-133 KO II\ndriver: ep-133\n---\n` }, ...snap.files]);
    const pages: LibraryPage[] = [...lib.pages.values()];
    const last = pages.find(isSnapshot);
    const kept = keptFrom(last, pages);
    expect(kept.map((k) => [k.slot, k.name, k.frames])).toEqual([
      ['001', 'micro kick', 350],
      ['002', 'hat', 40],
    ]);

    const unchanged = ep133(sounds);
    const again = await read(unchanged, { download: true, kept });
    expect(fileOps(unchanged)).not.toContain(FileOp.GET);
    expect(again.held).toEqual([]);
    expect(again.placements).toEqual(first.placements.map((p, i) => ({ ...p, item: kept[i]!.item })));
    const known = new Set(kept.map((k) => k.item));
    const second = await snapshotFiles(page, again, { taken: '2026-12-05T16:00:00Z', sha256, known, keep: true });
    expect(second.files.map((f) => f.path)).toEqual(['snapshots/ep-133-ko-ii-2026-12-05t160000z.md']);
    expect(second.files[0]!.data).toContain(`item: ${kept[0]!.item}`);

    sounds[1]!.pcm = ramp(41, 3);
    const changed = ep133(sounds);
    const third = await read(changed, { download: true, kept });
    expect(third.held.map((h) => h.slot)).toEqual(['002']);
    expect(fileOps(changed).filter((op) => op === FileOp.GET)).toHaveLength(2);
  });

  it('opens no slot without a clean STAT of its node first', async () => {
    const sounds: Sound[] = [
      { node: 1, name: 'kick', pcm: ramp(30, 1) },
      { node: 2, name: 'odd', pcm: ramp(30, 2) },
    ];
    const fake = statsAnother(ep133(sounds), [2]);
    const state = await read(fake, { download: true });
    expect(state.held.map((h) => h.slot)).toEqual(['001']);
    expect(state.problems).toEqual(['slot 002: no clean STAT of its node, so it is not opened']);
    const ops = fileOps(fake);
    expect(ops.filter((op) => op === FileOp.STAT)).toHaveLength(2);
    expect(ops.filter((op) => op === FileOp.GET)).toHaveLength(2);
    // each GET_INIT comes after its node's STAT
    expect(ops.indexOf(FileOp.STAT)).toBeLessThan(ops.indexOf(FileOp.GET));
  });

  it('knows a slot by its checksum: re-recorded at the same length is pulled, renamed alone is not', async () => {
    const sounds: Sound[] = [
      { node: 1, name: 'micro kick', pcm: ramp(350, 7), crc: 11 },
      { node: 2, name: 'hat', pcm: ramp(40, 3), crc: 22 },
    ];
    const page = device();
    const first = await read(ep133(sounds), { download: true });
    expect(first.placements.map((p) => p.crc)).toEqual(['11', '22']);
    const snap = await snapshotFiles(page, first, { taken: '2026-12-05T15:01:02Z', sha256, known: new Set(), keep: true });
    expect(snap.files.find((f) => f.path.startsWith('snapshots/'))!.data).toContain('crc: "11"');
    const lib = library([{ path: 'devices/ep-133-ko-ii.md', data: `---\nkind: device\ntitle: EP-133 KO II\ndriver: ep-133\n---\n` }, ...snap.files]);
    const pages: LibraryPage[] = [...lib.pages.values()];
    const kept = keptFrom(pages.find(isSnapshot), pages);
    expect(kept.map((k) => k.crc)).toEqual(['11', '22']);

    sounds[0] = { ...sounds[0]!, name: 'big kick' };
    sounds[1] = { ...sounds[1]!, pcm: ramp(40, 9), crc: 23 };
    const changed = ep133(sounds);
    const again = await read(changed, { download: true, kept });
    expect(again.held.map((h) => h.slot)).toEqual(['002']);
    expect(again.placements[0]).toEqual({ slot: '001', name: 'big kick', item: kept[0]!.item, crc: '11' });
  });

  it('stops when asked, keeping what it pulled and placing every slot', async () => {
    const sounds = [1, 2, 3].map((node) => ({ node, name: `s${node}`, pcm: ramp(10, node) }));
    const signal = { aborted: false };
    const state = await read(ep133(sounds), {
      download: true,
      signal,
      onProgress: (p) => void (p.phase === 'pulling' && p.done === 1 && (signal.aborted = true)),
    });
    expect(state.held.map((h) => h.slot)).toEqual(['001']);
    expect(state.placements.map((p) => p.slot)).toEqual(['001', '002', '003']);
    expect(state.problems).toEqual(['stopped when asked: 3 of 3 slots named, 1 pulled']);
  });

  it('pulls one slot alone, naming only it, and places every other slot as the last snapshot did', async () => {
    const sounds = [1, 2, 3].map((node) => ({ node, name: `s${node}`, pcm: ramp(10, node) }));
    const fake = ep133(sounds);
    const placed = [
      { slot: '001', name: 'kick', item: 'sha256:aa' },
      { slot: '003', name: 'hat' },
      { slot: '009', name: 'gone' },
    ];
    const state = await read(fake, { download: true, only: ['002', '007'], placed });
    expect(state.held.map((h) => [h.slot, h.name])).toEqual([['002', 's2']]);
    expect(state.placements).toEqual([
      { slot: '001', name: 'kick', item: 'sha256:aa' },
      { slot: '002', name: 's2' },
      { slot: '003', name: 'hat' },
    ]);
    expect(state.problems).toEqual(['slot 007 holds nothing']);
    // the metadata asked for is slot 2's alone
    const asked = fake.sent.flatMap((b) => {
      const m = parseMessage(b);
      return m.kind === 'te' && m.cmd === Cmd.FILE && m.payload[0] === FileOp.METADATA ? [(m.payload[2]! << 8) | m.payload[3]!] : [];
    });
    expect([...new Set(asked)]).toEqual([2]);
  });

  it('plays a slot on its own speaker after a clean STAT, and stops that slot, writing nothing (decision 047)', async () => {
    const sounds = [{ node: 5, name: 'snare', pcm: ramp(30, 3) }];
    const fake = ep133(sounds);
    const link = linkOver(fake);
    try {
      expect(await EP_133_DRIVER.samples!.audition!(link, '005')).toBeNull();
      await EP_133_DRIVER.samples!.silence!(link, '005');
      expect(await EP_133_DRIVER.samples!.audition!(link, '1000')).toBe('1000 is not a slot (001–999)');
    } finally {
      link.close();
    }
    expect(fileOps(fake)).toEqual([FileOp.STAT, FileOp.INIT, FileOp.PLAY, FileOp.PLAY]);
    const plays = fake.sent.flatMap((b) => {
      const m = parseMessage(b);
      return m.kind === 'te' && m.cmd === Cmd.FILE && m.payload[0] === FileOp.PLAY ? [[...m.payload.subarray(1, 12)]] : [];
    });
    // START node 5, offset 0, the whole 60 bytes; STOP node 5
    expect(plays).toEqual([
      [1, 0, 5, 0, 0, 0, 0, 0, 0, 0, 60],
      [2, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    ]);
  });

  it('reads what each pad of the project it is on plays, by group, and the slots’ names, writing nothing (decision 070)', async () => {
    const sounds = [
      { node: 1, name: 'BD 909', pcm: ramp(4, 1) },
      { node: 7, name: 'Open HH', pcm: ramp(4, 1) },
    ];
    // project 2: group A's "." (PadNum 10) plays slot 1, its "7" (PadNum 1) slot 7; group B's "." slot 7
    const p2 = 4000;
    const fake = ep133(sounds, { project: 2, pads: { [p2 + 200 + 10]: 1, [p2 + 200 + 1]: { slot: 7, level: 80, pan: -5 }, [p2 + 300 + 10]: 7 } });
    const link = linkOver(fake);
    try {
      const read = await EP_133_DRIVER.pads!(link);
      expect(read.problems).toEqual([]);
      expect(read.from).toBe('project 2');
      expect(Object.keys(read.held)).toEqual(['ep133:A', 'ep133:B', 'ep133:C', 'ep133:D']);
      const a = read.held['ep133:A']!;
      expect(a).toHaveLength(12);
      expect(a[0]).toEqual({ key: 36, label: '.', slot: '001', name: 'BD 909', level: 100, pan: 0, mode: 'oneshot' });
      expect(a.find((p) => p.label === '7')).toEqual({ key: 45, label: '7', slot: '007', name: 'Open HH', level: 80, pan: -5, mode: 'oneshot' });
      expect(a.filter((p) => p.slot)).toHaveLength(2);
      expect(a[1]).toEqual({ key: 37, label: '0' });
      expect(read.held['ep133:B']![0]).toMatchObject({ key: 48, label: '.', slot: '007', name: 'Open HH' });
    } finally {
      link.close();
    }
    expect(new Set(fileOps(fake))).toEqual(new Set([FileOp.INIT, FileOp.METADATA]));
  });

  it('plays no slot whose STAT names another node', async () => {
    const fake = statsAnother(ep133([{ node: 4, name: 'x', pcm: ramp(4, 1) }]), [4]);
    const link = linkOver(fake);
    try {
      expect(await EP_133_DRIVER.samples!.audition!(link, '004')).toBe('slot 004: no clean STAT of its node, so it is not played');
    } finally {
      link.close();
    }
    expect(fileOps(fake)).toEqual([FileOp.STAT]);
  });
});
