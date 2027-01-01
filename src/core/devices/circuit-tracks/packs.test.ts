// The Circuits' packs over USB (decision 225): written byte for byte as Novation Components was recorded writing, put,
// kept, named and erased against the driver's model; the same on a Circuit Rhythm's product byte; Circuit Hacks' line on
// the stock one. Not yet run on hardware.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { bankPatches, PER_BANK, putPatch, RECORD_BYTES } from '../../circuit/bank';
import { CIRCUIT_RHYTHM_MODEL, CIRCUIT_TRACKS_MODEL } from '../../circuit/family';
import { circuitFiles, crc32, FILE_TYPE } from '../../circuit/files';
import { PROJECT_BYTES } from '../../circuit/pack';
import { patternAt } from '../../circuit/project';
import { putPattern } from '../../circuit/project-edit';
import { endSession, fileNameOf, heldOf, inSession, isPackSlot, packNameOf, packPlace, packSlot, putFiles, readPackIndex, type Wanted, type Was } from '../../circuit/usb';
import { PATCH_BYTES } from '../../engines/circuit';
import { encodeWav16 } from '../../wav';
import type { Frontmatter } from '../../format/page';
import type { Link } from '../driver';
import { driverFor } from '../index';
import { modelLink, modelOf } from '../model';
import { CIRCUIT_TRACKS_DRIVER, readCircuitTracks } from './driver';
import { initialPatch } from './editor';
import { TRACKS_FILES } from './files';
import { ownPatches, putOwnPatch, readHacks, summedProject } from './hacks';
import { fileModel, type FileSessionLog, type ModelPack } from './model';
import { decodeTemplate, defaultTemplateKnobs, partReplies, templateReply, templateRequest, writeTemplate } from './templates';

const CAPTURE = new Uint8Array(gunzipSync(readFileSync(join(import.meta.dirname, '../../../../fixtures/circuit/components-sends-a-project.syx.gz'))));
const messages = (b: Uint8Array) => {
  const out: Uint8Array[] = [];
  for (let i = 0; i < b.length;) {
    const end = b.indexOf(0xf7, i) + 1;
    out.push(b.slice(i, end));
    i = end;
  }
  return out;
};
const PROJECT = new Uint8Array(gunzipSync(readFileSync(join(import.meta.dirname, '../../../../fixtures/circuit/scene-3-to-6.ncs.gz'))));
const wav = (n: number) => encodeWav16(new Float32Array(n).fill(0.1), 48000).bytes;

/** A link onto the file protocol of a model with these packs, each message sent kept. */
function card(packs: Record<number, ModelPack>, o: { product?: number; faults?: { resend?: boolean; crc?: boolean; full?: number }; log?: FileSessionLog } = {}) {
  const log = o.log ?? { open: false, opened: 0, misuse: [] };
  const map = new Map(Object.entries(packs).map(([n, p]) => [Number(n), p]));
  const answer = fileModel(o.product ?? 0x64, map, log, o.faults);
  const sent: Uint8Array[] = [];
  const replies = (b: Uint8Array) => (sent.push(b), answer(b).map((r) => Uint8Array.from(r)));
  const link: Link = {
    send: (b) => void replies(b),
    request: async (b, fits) => replies(b).find(fits) ?? null,
    gather: async (b, take) => {
      const out: Uint8Array[] = [];
      for (const r of replies(b)) {
        const t = take(r);
        if (t !== 'skip') out.push(r);
        if (t === 'done') return out;
      }
      return null;
    },
    pause: async () => {},
  };
  return { link, packs: map, log, sent, commands: () => sent.map((b) => b[7]!.toString(16).padStart(2, '0')) };
}
const pack = (name: string, files: Record<string, { file: string; bytes: Uint8Array }> = {}): ModelPack => ({ name, files: new Map(Object.entries(files)) });
const files = TRACKS_FILES;
const kept: Was[] = [];
const keep = async (was: readonly Was[]) => void kept.push(...was);
const put = (link: Link, n: number, wanted: readonly Wanted[], o: { name?: string; keep?: typeof keep } = {}) =>
  inSession(link, files, () => putFiles(link, files, CIRCUIT_TRACKS_MODEL, n, wanted, { keep, ...o }));
const project = (n: number, label: string, bytes: Uint8Array | null = PROJECT): Wanted => ({ part: 'projects', n, file: fileNameOf('projects', n, label), bytes });

describe('a write', () => {
  it('is the one Novation Components was recorded sending, byte for byte', async () => {
    const recorded = messages(CAPTURE).filter((m) => [0x01, 0x02, 0x03, 0x07].includes(m[7]!));
    expect(recorded).toHaveLength(23);
    const { link, sent, packs } = card({ 0: pack('') });
    await link.request(files.fileMessage(0x40, 0), () => true, 1);
    // what was sent is known from the packets themselves, read here as the device reads them
    const other = card({ 0: pack('') });
    await other.link.request(files.fileMessage(0x40, 0), () => true, 1);
    for (const m of recorded) expect((await other.link.request(m, () => true, 1))?.[7]).toBe(0x04);
    const was = other.packs.get(0)!.files.get('3/1')!;
    expect(was.bytes).toHaveLength(PROJECT_BYTES);
    sent.length = 0;
    expect(await files.writeFile(link, FILE_TYPE.project, 0, 1, was.bytes)).toBeNull();
    expect(await files.renameFile(link, FILE_TYPE.project, 0, 1, was.file)).toBeNull();
    expect(sent.map((m) => [...m])).toEqual(recorded.map((m) => [...m]));
    expect(packs.get(0)!.files.get('3/1')).toEqual(was);
  });

  it('sends a packet again where it is asked to, and the whole file where its sum is refused', async () => {
    for (const faults of [{ resend: true }, { crc: true }]) {
      const { link, packs } = card({ 2: pack('01_A') }, { faults: { ...faults } });
      const got = await put(link, 2, [project(4, 'One')]);
      expect(got).toMatchObject({ changed: [{ n: 4, bytes: null }], made: false });
      expect(crc32(packs.get(2)!.files.get('3/4')!.bytes)).toBe(crc32(PROJECT));
      expect(packs.get(2)!.files.get('3/4')!.file).toBe('04_One.ncs');
    }
  });

  it('is the same on a Circuit Rhythm but for the product byte: its packs listed, its own projects taken and put', async () => {
    const rhythm = circuitFiles(CIRCUIT_RHYTHM_MODEL.product);
    const beat = new Uint8Array(CIRCUIT_RHYTHM_MODEL.project.bytes);
    beat.set([0x52, 0x55, 0x53, 0x45]);
    const { link, packs, log } = card({ 1: pack('00_Beats', { '3/0': { file: '00_One.ncs', bytes: beat } }) }, { product: 0x63 });
    const got = await inSession(link, rhythm, async () => {
      const read = await rhythm.readFile(link, FILE_TYPE.project, 1, 0);
      if (!(read instanceof Uint8Array)) throw new Error(String(read));
      const sample: Wanted = { part: 'samples', n: 100, file: fileNameOf('samples', 100, 'Kick'), bytes: wav(10) };
      return putFiles(link, rhythm, CIRCUIT_RHYTHM_MODEL, 1, [{ ...project(1, 'Two'), bytes: read }, sample], { keep });
    });
    expect(got).toMatchObject({ changed: [{ n: 1 }, { n: 100 }] });
    expect([...packs.get(1)!.files.values()].map((f) => f.file)).toEqual(['00_One.ncs', '01_Two.ncs', '100_Kick.wav']);
    expect(log.misuse).toEqual([]);
    // a project of one is none of the other's
    expect(await inSession(link, rhythm, () => putFiles(link, rhythm, CIRCUIT_RHYTHM_MODEL, 1, [project(2, 'X')], { keep }))).toBe('02_X.ncs is no project of a Circuit Rhythm');
  });
});

describe('files put in a pack', () => {
  const two = () =>
    pack('02_Dusty', {
      '3/0': { file: '00_Old.ncs', bytes: PROJECT },
      '5/7': { file: '07_Hat.wav', bytes: wav(50) },
      '4/0': { file: '00_PATCHBANK.cpb', bytes: putPatch(null, 0, initialPatch('A')) },
    });

  it('keeps what it replaces before the first write, leaves what is there already, and erases what is to be empty', async () => {
    kept.length = 0;
    const { link, packs, sent, log } = card({ 3: two() });
    let writes = -1;
    const got = await put(
      link,
      3,
      [
        project(0, 'Old'),
        { part: 'samples', n: 7, file: '07_Snare.wav', bytes: wav(60) },
        { part: 'banks', n: 0, file: '00_PATCHBANK.cpb', bytes: null },
        { part: 'samples', n: 8, file: '08_Clap.wav', bytes: wav(70) },
      ],
      { keep: async (was) => (keep(was), void (writes = sent.filter((m) => m[7] === 1 && m[19] === 1).length)) },
    );
    expect(writes).toBe(0);
    expect(kept.map((w) => [w.part, w.n, w.file, w.bytes!.length])).toEqual([
      ['samples', 7, '07_Hat.wav', wav(50).length],
      ['banks', 0, '00_PATCHBANK.cpb', 4096],
    ]);
    expect(got).toMatchObject({ same: 1, changed: [{ n: 7 }, { n: 0 }, { n: 8, bytes: null }] });
    expect([...packs.get(3)!.files].map(([k, f]) => [k, f.file])).toEqual([
      ['3/0', '00_Old.ncs'],
      ['5/7', '07_Snare.wav'],
      ['5/8', '08_Clap.wav'],
    ]);
    expect(log).toEqual({ open: false, opened: 1, misuse: [] });
  });

  it('names a file again without writing it where its bytes are the same', async () => {
    const { link, packs, sent } = card({ 3: two() });
    await put(link, 3, [project(0, 'New')]);
    expect(packs.get(3)!.files.get('3/0')!.file).toBe('00_New.ncs');
    expect(sent.filter((m) => m[7] === 1 && m[19] === 1)).toEqual([]);
  });

  it('makes a pack that isn’t there, its settings first and its name last', async () => {
    const { link, packs, sent } = card({ 1: pack('00_A') });
    const got = await put(link, 5, [{ part: 'samples', n: 0, file: '00_Kick.wav', bytes: wav(10) }], { name: packNameOf(5, 'Mine') });
    expect(got).toMatchObject({ made: true, changed: [{ n: 0 }] });
    expect(packs.get(5)!.name).toBe('04_Mine');
    expect([...packs.get(5)!.files.keys()]).toEqual(['7/0', '5/0']);
    expect(sent.filter((m) => m[7] === 1 && m[19] === 1)[0]![16]).toBe(FILE_TYPE.meta);
  });

  it('stops at one that fails, gives its place back what it held, and says what was done', async () => {
    const { link, packs } = card({ 3: two() }, { faults: {} });
    const faults = { full: 2 };
    const failing = card({ 3: two() }, { faults });
    const over = [
      { part: 'samples', n: 8, file: '08_Clap.wav', bytes: wav(70) },
      { part: 'samples', n: 7, file: '07_Snare.wav', bytes: wav(60) },
    ] as const;
    const got = await put(failing.link, 3, over);
    expect(got).toMatchObject({ changed: [{ n: 8 }], problem: expect.stringContaining('07_Snare.wav was not written: beginning to write: the device refused it (code 7)') });
    expect(failing.packs.get(3)!.files.get('5/7')!.file).toBe('07_Hat.wav');
    // nothing is written where what is there can't be kept
    const lost = put(link, 3, over, { keep: async () => Promise.reject(new Error('no room')) });
    await expect(lost).rejects.toThrow('no room');
    expect(packs.get(3)!.files.get('5/7')!.file).toBe('07_Hat.wav');
    expect(packs.get(3)!.files.has('5/8')).toBe(false);
  });

  it('refuses before anything is sent what the device would not play', async () => {
    const { link, sent } = card({ 0: pack(''), 3: two() });
    const why = async (n: number, w: Wanted) => put(link, n, [w]);
    expect(await why(0, { part: 'samples', n: 0, file: '00_K.wav', bytes: wav(3) })).toBe('only a project is put in its internal memory');
    expect(await why(3, { part: 'samples', n: 0, file: '00_K.wav', bytes: encodeWav16(new Float32Array(4), 44100).bytes })).toBe('00_K.wav: a sample is 48 kHz, mono, 16-bit');
    expect(await why(3, project(64, 'X'))).toBe('a pack of a Circuit Tracks has 64 projects');
    expect(await why(3, { ...project(1, 'X'), bytes: new Uint8Array(100) })).toBe('01_X.ncs is no project of a Circuit Tracks');
    expect(await why(3, { ...project(1, 'X'), file: '01_Ünnamed.ncs' })).toContain('31 plain characters');
    expect(sent.every((m) => [0x40, 0x41, 0x0b].includes(m[7]!))).toBe(true);
  });

  it('does nothing in a session another has open, which can be ended by itself', async () => {
    const { link, log, packs } = card({ 3: two() }, { log: { open: true, opened: 0, misuse: [] } });
    expect(await put(link, 3, [project(1, 'X')])).toContain('a file session is open on it already');
    expect(packs.get(3)!.files.has('3/1')).toBe(false);
    expect(await endSession(link, files)).toBe(true);
    expect(await endSession(link, files)).toBe(false);
    expect(log).toEqual({ open: false, opened: 0, misuse: [] });
  });
});

describe('a place and a name', () => {
  it('is said as a snapshot names it, counted from 1, and read back', () => {
    const at = { pack: 3, part: 'projects', n: 7 } as const;
    expect(packSlot(at)).toBe('packs/03/projects/08');
    expect(packPlace('packs/03/projects/08')).toEqual(at);
    expect([packPlace('synth-1'), packPlace('packs/03/things/01'), isPackSlot('01')]).toEqual([null, null, false]);
    expect(heldOf({ pack: 3, part: 'samples', n: 0 }, '00_Kick.wav', wav(4))).toMatchObject({ kind: 'recording', name: 'Kick', audio: { frames: 4, rate: 48000 } });
    expect(heldOf({ pack: 3, part: 'projects', n: 7 }, '07_SESSION.ncs', PROJECT)).toMatchObject({ kind: 'data', name: 'Project 8' });
  });

  it('is cut to the device’s 31 characters, plain and fit for its card', () => {
    expect(fileNameOf('projects', 7, 'Ärger: im/Takt')).toBe('07_Arger_ im_Takt.ncs');
    expect(fileNameOf('samples', 0, 'x'.repeat(40))).toHaveLength(31);
    expect(fileNameOf('projects', 7, '  ')).toBe('07_SESSION.ncs');
    expect(packNameOf(3, 'x'.repeat(40))).toHaveLength(30);
  });
});

describe('Circuit Hacks, a layer on the stock line', () => {
  const own = (name: string, fm = false) => {
    const b = new Uint8Array(RECORD_BYTES - PATCH_BYTES + (fm ? 224 : 0)).fill(1);
    b.set([...'CTM1'].map((c) => c.charCodeAt(0)));
    b.set(
      [...name.padEnd(16)].map((c) => c.charCodeAt(0)),
      44,
    );
    b[40] = b.subarray(4, 40).reduce((a, x) => a + x, 0) & 0xff;
    return b;
  };

  it('is the driver of a unit whose page says it runs it, everything stock and its own beside it', () => {
    const page = (firmware?: string) => ({ driver: 'circuit-tracks', meta: (firmware ? { firmware } : {}) as Frontmatter });
    const stock = driverFor(page('novation-circuit-tracks@1.2'))!;
    const hacks = driverFor(page('circuit-hacks@RC6.01'))!;
    expect(stock.firmware!.layers).not.toContain('own-patches');
    expect(hacks.firmware!.chain).toEqual(['midi@1.0', 'novation-circuit-tracks@1.2', 'circuit-hacks@unread']);
    expect(hacks.firmware!.layers.slice(0, stock.firmware!.layers.length)).toEqual(stock.firmware!.layers);
    expect(hacks.firmware!.layers.slice(stock.firmware!.layers.length)).toEqual(['own-patches', 'longer-projects']);
    expect(hacks.capabilities.length).toBe(stock.capabilities.length + 2);
    expect(driverFor(page())!.firmware!.line).toBe('novation-circuit-tracks');
  });

  it('says its build where it is asked, a stock unit nothing, and a plain read carries it and what was kept of its packs', async () => {
    const link = (o: Record<string, unknown>) => modelLink(modelOf(CIRCUIT_TRACKS_DRIVER, o)!);
    expect(await readHacks(link({}))).toBeUndefined();
    expect(await readHacks(link({ hacks: 'RC6.01' }))).toBe('circuit-hacks@RC6.01');
    const placed = [
      { slot: 'packs/03/projects/01', name: 'One', item: 'x' },
      { slot: '01', name: 'Kick' },
    ];
    const state = await readCircuitTracks(link({ hacks: 'B5.47' }), { placed });
    expect(state.firmware).toBe('circuit-hacks@B5.47');
    expect(state.facts[0]).toEqual({ label: 'Circuit Hacks', value: 'B5.47' });
    expect(state.placements.map((p) => p.slot)).toEqual(['synth-1', 'synth-2', 'midi-templates', 'packs/03/projects/01']);
    expect('firmware' in (await readCircuitTracks(link({})))).toBe(false);
  });

  it('keeps an own-synth patch beside a bank’s patch, each put without the other', () => {
    let bank = putPatch(null, 2, initialPatch('Nova'));
    bank = putOwnPatch(bank, 2, own('Mine'));
    bank = putOwnPatch(bank, 3, own('FM one', true));
    expect(ownPatches(bank).map((p) => p?.name ?? null)).toEqual([null, null, 'Mine', 'FM one', null, null, null, null]);
    expect(ownPatches(bank)[3]!.bytes).toEqual(own('FM one', true));
    expect(ownPatches(bank)[2]!.sound).toBe(true);
    bank = putPatch(bank, 2, initialPatch('Other'));
    expect(bankPatches(bank)[2]!.name).toBe('Other');
    expect(ownPatches(bank)[2]!.bytes).toEqual(own('Mine'));
    bank = putOwnPatch(bank, 3, own('Plain'));
    expect(ownPatches(bank)[3]!.bytes).toEqual(own('Plain'));
    bank = putPatch(putOwnPatch(bank, 2, null), 2, null);
    expect([bankPatches(bank).filter(Boolean), ownPatches(bank)[2]]).toEqual([[], null]);
    expect(PER_BANK).toBe(8);
  });

  it('sums a longer project again after an edit, and leaves a stock one', () => {
    expect(summedProject(PROJECT)).toBe(PROJECT);
    const long = new Uint8Array(PROJECT_BYTES + 64);
    long.set(PROJECT);
    long.set(
      [...'XLN1'].map((c) => c.charCodeAt(0)),
      PROJECT_BYTES,
    );
    const sum = (b: Uint8Array) => new DataView(b.buffer).getUint32(PROJECT_BYTES + 8, true);
    const before = summedProject(long);
    const block = long.slice(patternAt(2, 0), patternAt(2, 1));
    block[0] = 1;
    const after = summedProject(putPattern(before, 2, 0, block));
    expect((sum(after) - sum(before)) >>> 0).toBe(1);
    expect(after).toHaveLength(long.length);
  });
});

describe('a MIDI template', () => {
  it('is put as the device’s own bytes have it, and read back', async () => {
    const link = modelLink(modelOf(CIRCUIT_TRACKS_DRIVER, {})!);
    const reply = Uint8Array.from(templateReply(0, { name: 'Mine', knobs: defaultTemplateKnobs().map((k) => ({ ...k, number: 20 + k.knob })) }));
    const was: Uint8Array[] = [];
    expect(await writeTemplate(link, 5, reply, async (b) => void was.push(b))).toBeNull();
    // all eight as they were handed over to be kept, before one was replaced
    expect(partReplies(was[0]!).map((r) => r[10])).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    const now = decodeTemplate((await link.request(templateRequest(5), () => true, 1))!);
    expect(now).toMatchObject({ index: 5, name: 'Mine', knobs: expect.arrayContaining([expect.objectContaining({ knob: 7, number: 27 })]) });
    expect(await writeTemplate(link, 8, reply, async () => {})).toBe('it keeps 8');
    await expect(writeTemplate(link, 1, reply, async () => Promise.reject(new Error('no room')))).rejects.toThrow('no room');
    expect(decodeTemplate((await link.request(templateRequest(1), () => true, 1))!)).toMatchObject({ name: '' });
  });
});

describe('a pack’s files listed', () => {
  it('are named by what they are, one the device named itself by nothing', async () => {
    const { link } = card({ 3: pack('02_Dusty', { '3/0': { file: '00_SESSION.ncs', bytes: PROJECT }, '7/0': { file: '00_META.ncm', bytes: Uint8Array.of(0, 7) } }) });
    const got = await inSession(link, files, () => readPackIndex(link, files, 3));
    if (typeof got === 'string') throw new Error(got);
    expect(got.files.projects).toEqual([{ n: 0, file: '00_SESSION.ncs', label: '' }]);
    expect([got.files.samples.length, got.files.meta.length]).toEqual([0, 1]);
  });
});
