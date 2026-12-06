import { Cmd, FileOp, pack7, parseMessage, Session, type Transport } from '@yggi/ep133-sysex';
import { FakeDevice } from '@yggi/ep133-sysex/testing';
import { describe, expect, it } from 'vitest';
import { isSnapshot, readEntry, readLibrary, FORMAT, type DevicePage, type LibraryPage } from '../format/library';
import { devicePage, discover, keptFrom, readEp133, snapshotFiles, type Link, type Progress, type ReadOptions } from './index';

const sha256 = async (b: Uint8Array) => Buffer.from(await crypto.subtle.digest('SHA-256', b as BufferSource)).toString('hex');

/** A link as the web builds one (src/web/midi.ts `linkOver`), with ep133-sysex's session over the same transport. */
function linkOver(transport: Transport): Link & { close(): void } {
  const ep133 = new Session(transport);
  return {
    ep133,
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
const fileOps = (device: FakeDevice) =>
  device.sent.flatMap((b) => {
    const m = parseMessage(b);
    return m.kind === 'te' && m.cmd === Cmd.FILE ? [m.payload[0]!] : [];
  });

interface Sound {
  readonly node: number;
  name: string;
  pcm: Uint8Array;
  crc?: number;
  /** Answers STAT for another node, as a device in an unexpected state might. */
  badStat?: boolean;
}

/**
 * ep133-sysex's FakeDevice, its `/sounds` and its audio answered from `sounds` (its own answers every GET_DATA with the
 * end of the file): LIST, METADATA GET and GET as the protocol lays them out (its docs/protocol/commands.md @ v0.2.0);
 * the inquiry, GREET and FILE_INIT left to the fake's captured replies.
 */
class SoundsDevice extends FakeDevice {
  #open: Sound | undefined;
  constructor(readonly sounds: Sound[]) {
    super();
  }
  override send(bytes: Uint8Array): void {
    const m = parseMessage(bytes);
    const p = m.kind === 'te' && m.cmd === Cmd.FILE ? m.payload : undefined;
    const answer = p && m.kind === 'te' ? this.#answer(p) : undefined;
    if (!answer || m.kind !== 'te') return super.send(bytes);
    this.sent.push(bytes);
    const reply = this.#reply(m.requestId, answer);
    queueMicrotask(() => this.#deliver(reply));
  }
  #answer(p: Uint8Array): number[] | undefined {
    const u16 = (i: number) => (p[i]! << 8) | p[i + 1]!;
    const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
    const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
    const file = (s: Sound) => [...`${String(s.node).padStart(3, '0')}.pcm`].map((c) => c.charCodeAt(0));
    if (p[0] === FileOp.LIST) return [0, 0, ...(u16(1) === 0 ? this.sounds.flatMap((s) => [...be16(s.node), 0x1d, ...be32(s.pcm.length), ...file(s), 0]) : [])];
    if (p[0] === FileOp.STAT) {
      const s = this.sounds.find((x) => x.node === u16(1));
      if (!s) return undefined;
      return [...be16(s.badStat ? s.node + 1 : s.node), ...be16(1000), 0x1d, ...be32(s.pcm.length), ...file(s), 0];
    }
    if (p[0] === FileOp.METADATA && p[1] === 0x02) {
      const s = this.sounds.find((x) => x.node === u16(2));
      const doc = `{"channels":1,"samplerate":46875,"format":"s16","name":${JSON.stringify(s?.name ?? '')}${s?.crc === undefined ? '' : `,"crc":${s.crc}`}}\0`;
      return [...be16(u16(4)), ...(u16(4) === 0 ? [...doc].map((c) => c.charCodeAt(0)) : [])];
    }
    if (p[0] === FileOp.GET && p[1] === 0x00) {
      this.#open = this.sounds.find((x) => x.node === u16(2));
      const s = this.#open!;
      return [...be16(s.node), 0x1d, ...be32(s.pcm.length), ...file(s), 0];
    }
    if (p[0] === FileOp.GET && p[1] === 0x01) {
      const page = u16(2);
      return [...be16(page), ...this.#open!.pcm.subarray(page * 320, page * 320 + 320)];
    }
    return undefined;
  }
  #reply(requestId: number, raw: number[]): Uint8Array {
    const packed = pack7(Uint8Array.from(raw));
    return Uint8Array.from([0xf0, 0x00, 0x20, 0x76, 0x33, 0x40, 0x20 | ((requestId >> 7) & 0x1f), requestId & 0x7f, Cmd.FILE, 0, ...packed, 0xf7]);
  }
  #deliver(msg: Uint8Array) {
    // the fake's listeners, reached through its own onMessage
    for (const cb of this.#listeners) cb(msg);
  }
  #listeners = new Set<(b: Uint8Array) => void>();
  override onMessage(cb: (b: Uint8Array) => void) {
    this.#listeners.add(cb);
    const off = super.onMessage(cb);
    return () => {
      this.#listeners.delete(cb);
      return off();
    };
  }
}

/** A sound's PCM: s16 little-endian, a ramp, so every byte is known. */
const ramp = (frames: number, step: number) => {
  const pcm = new Uint8Array(frames * 2);
  const view = new DataView(pcm.buffer);
  for (let i = 0; i < frames; i++) view.setInt16(i * 2, (i * step) % 30000, true);
  return pcm;
};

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

const read = async (transport: SoundsDevice | FakeDevice, options: ReadOptions = {}) => {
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
    const fake = new SoundsDevice(sounds);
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

  it('pulls again only what changed, and keeps nothing the library holds', async () => {
    const sounds = [
      { node: 1, name: 'micro kick', pcm: ramp(350, 7) },
      { node: 2, name: 'hat', pcm: ramp(40, 3) },
    ];
    const page = device();
    const first = await read(new SoundsDevice(sounds), { download: true });
    const snap = await snapshotFiles(page, first, { taken: '2026-12-05T15:01:02Z', sha256, known: new Set(), keep: true });
    const lib = library([{ path: 'devices/ep-133-ko-ii.md', data: `---\nkind: device\ntitle: EP-133 KO II\ndriver: ep-133\n---\n` }, ...snap.files]);
    const pages: LibraryPage[] = [...lib.pages.values()];
    const last = pages.find(isSnapshot);
    const kept = keptFrom(last, pages);
    expect(kept.map((k) => [k.slot, k.name, k.frames])).toEqual([
      ['001', 'micro kick', 350],
      ['002', 'hat', 40],
    ]);

    const unchanged = new SoundsDevice(sounds);
    const again = await read(unchanged, { download: true, kept });
    expect(fileOps(unchanged)).not.toContain(FileOp.GET);
    expect(again.held).toEqual([]);
    expect(again.placements).toEqual(first.placements.map((p, i) => ({ ...p, item: kept[i]!.item })));
    const known = new Set(kept.map((k) => k.item));
    const second = await snapshotFiles(page, again, { taken: '2026-12-05T16:00:00Z', sha256, known, keep: true });
    expect(second.files.map((f) => f.path)).toEqual(['snapshots/ep-133-ko-ii-2026-12-05t160000z.md']);
    expect(second.files[0]!.data).toContain(`item: ${kept[0]!.item}`);

    sounds[1]!.pcm = ramp(41, 3);
    const changed = new SoundsDevice(sounds);
    const third = await read(changed, { download: true, kept });
    expect(third.held.map((h) => h.slot)).toEqual(['002']);
    expect(fileOps(changed).filter((op) => op === FileOp.GET)).toHaveLength(2);
  });

  it('opens no slot without a clean STAT of its node first', async () => {
    const sounds: Sound[] = [
      { node: 1, name: 'kick', pcm: ramp(30, 1) },
      { node: 2, name: 'odd', pcm: ramp(30, 2), badStat: true },
    ];
    const fake = new SoundsDevice(sounds);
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
    const first = await read(new SoundsDevice(sounds), { download: true });
    expect(first.placements.map((p) => p.crc)).toEqual(['11', '22']);
    const snap = await snapshotFiles(page, first, { taken: '2026-12-05T15:01:02Z', sha256, known: new Set(), keep: true });
    expect(snap.files.find((f) => f.path.startsWith('snapshots/'))!.data).toContain('crc: "11"');
    const lib = library([{ path: 'devices/ep-133-ko-ii.md', data: `---\nkind: device\ntitle: EP-133 KO II\ndriver: ep-133\n---\n` }, ...snap.files]);
    const pages: LibraryPage[] = [...lib.pages.values()];
    const kept = keptFrom(pages.find(isSnapshot), pages);
    expect(kept.map((k) => k.crc)).toEqual(['11', '22']);

    sounds[0]!.name = 'big kick';
    sounds[1] = { ...sounds[1]!, pcm: ramp(40, 9), crc: 23 };
    const changed = new SoundsDevice(sounds);
    const again = await read(changed, { download: true, kept });
    expect(again.held.map((h) => h.slot)).toEqual(['002']);
    expect(again.placements[0]).toEqual({ slot: '001', name: 'big kick', item: kept[0]!.item, crc: '11' });
  });

  it('stops when asked, keeping what it pulled and placing every slot', async () => {
    const sounds = [1, 2, 3].map((node) => ({ node, name: `s${node}`, pcm: ramp(10, node) }));
    const signal = { aborted: false };
    const state = await read(new SoundsDevice(sounds), {
      download: true,
      signal,
      onProgress: (p) => void (p.phase === 'pulling' && p.done === 1 && (signal.aborted = true)),
    });
    expect(state.held.map((h) => h.slot)).toEqual(['001']);
    expect(state.placements.map((p) => p.slot)).toEqual(['001', '002', '003']);
    expect(state.problems).toEqual(['stopped when asked: 3 of 3 slots named, 1 pulled']);
  });
});
