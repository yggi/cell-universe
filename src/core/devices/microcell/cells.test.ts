import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SEED_FILES } from '@yggi/cells/library';
import { decodeCore, encodeCore } from '@yggi/cells';
import { encodeInstrument } from '../../cells/encode';
import { sequenceOf, withSequence } from '../../cells/sequence';
import { modelLink } from '../model';
import type { Link } from '../sdk';
import { PIECE } from './cells';
import { u14 } from './protocol';
import { frame, pack7, u21, u32 } from './update';
import {
  BY_CC,
  erasePiece,
  heldPiece,
  pieceAt,
  pieceName,
  processorSlot,
  piecePlaying,
  pieceProblem,
  pieceReady,
  pieceRoom,
  pieceSlots,
  chooseProgram,
  PROTOCELL_DRIVER,
  PROTOCELL_MANIFEST,
  PROTOCELL_MANIFEST_TEXT,
  protocellModel,
  readPieceBack,
  sendPiece,
  slotFor,
  type Piece,
} from './index';

const takes = PROTOCELL_MANIFEST.cells!;
/** microcell's receiver in conversation, as its own native test writes it (test/test_cells_library/transcript.txt). */
const transcript = readFileSync(new URL('../../../../fixtures/microcell/cells-transcript.txt', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .map((l) => ({ way: l[0]!, bytes: l.slice(2) }));
const hex = (b: ArrayLike<number>) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(' ');

/** An instrument of cells' own library as its page is; encoded. */
const page = (id: string) => Object.values(SEED_FILES).find((f) => new RegExp(`^id: ${id}$`, 'm').test(f))!;
const encoded = new Map<string, Piece>();
function piece(id: string, name = id): Piece {
  let got = encoded.get(id);
  if (!got) {
    const made = encodeInstrument(page(id), id);
    if ('problem' in made) throw new Error(made.problem);
    encoded.set(id, (got = made));
  }
  return { ...got, name };
}

/** A unit that says what the transcript says, and nothing but to the bytes it was asked with. */
function scripted(): Link & { readonly left: () => number } {
  let at = 0;
  return {
    send: () => {
      throw new Error('every message here is answered');
    },
    request: async (bytes, fits) => {
      expect(hex(bytes)).toBe(transcript[at]?.bytes);
      const reply = Uint8Array.from(transcript[at + 1]!.bytes.split(' '), (h) => parseInt(h, 16));
      at += 2;
      expect(fits(reply)).toBe(true);
      return reply;
    },
    pause: async () => {},
    left: () => transcript.length - at,
  };
}

const unit = (options = {}) => modelLink(protocellModel(PROTOCELL_DRIVER, options));

// (the first piece encoded reads cells' whole library, seconds on a busy machine)
describe('pieces of cells sent to a microcell device (decision 192)', { timeout: 30_000 }, () => {
  it('speaks word for word what microcell’s own receiver hears, and reads what it answers', async () => {
    const link = scripted();
    const room = await pieceRoom(link);
    expect(room).toMatchObject({
      receiving: false,
      bytecode: takes.bytecode,
      dictionary: parseInt(takes.dictionary, 16),
      profile: 3,
      voices: 16,
      first: 8,
      last: 127,
      free: 800000,
    });
    expect(await pieceSlots(link)).toEqual([]);
    const bass = piece('synthbass', 'Warm bass');
    expect(await sendPiece(link, 8, bass)).toBeNull();
    expect(await sendPiece(link, 9, piece('gm_kit'))).toBe('47 voices, and at most 16 are played');
    expect(await sendPiece(link, 10, piece('clarinet'))).toBeNull();
    const slots = await pieceSlots(link);
    if (typeof slots === 'string') throw new Error(slots);
    expect(slots.map((s) => [s.slot, s.name, s.size])).toEqual([
      [8, 'Warm bass', bass.code.length],
      [10, 'clarinet', piece('clarinet').code.length],
    ]);
    expect(await piecePlaying(link)).toMatchObject({
      state: 'ready',
      program: 8,
      name: 'Warm bass',
      knobs: [
        { name: 'cutoff', nrpn: 0x110 },
        { name: 'res', nrpn: 0x111 },
      ],
    });
    expect(await piecePlaying(link, 1000, 10)).toMatchObject({ program: 9, kit: true, name: 'gm_kit', knobs: [{ name: 'room', nrpn: BY_CC, value: 8192 }], drums: [36, 38, 42] });
    expect(await readPieceBack(link, slots[0]!)).toEqual(bass.code);
    expect(await erasePiece(link, 10)).toBeNull();
    expect(await erasePiece(link, 3)).toMatch(/firmware’s own/);
    expect(link.left()).toBe(2);
  }, 30_000);

  it('has a model that answers as the receiver does', () => {
    // (the library's own test has a receiver of its own: eight programs before its slots, profile 3)
    const text = PROTOCELL_MANIFEST_TEXT.replace(`"first":${takes.first}`, '"first":8').replace(`"profile":${takes.profile}`, '"profile":3');
    const model = protocellModel(PROTOCELL_DRIVER, { manifest: text });
    for (let i = 0; i < transcript.length; i += 2) {
      const asked = Uint8Array.from(transcript[i]!.bytes.split(' '), (h) => parseInt(h, 16));
      if (asked[4] === 0x7c) continue; // (what plays is the player's, and in the transcript set by hand)
      expect(model.receive(asked, 'config', '').map((e) => hex(e.bytes))).toEqual([transcript[i + 1]!.bytes]);
    }
  });

  it('sends, chooses and names the knobs the instrument brought; turned, they stand where they were turned to', async () => {
    const model = protocellModel(PROTOCELL_DRIVER, { building: 2 });
    const link = modelLink(model);
    expect(await sendPiece(link, takes.first, piece('ensemble_keys', 'Keys'))).toBeNull();
    for (const m of chooseProgram(takes.bank, takes.first)) link.send(Uint8Array.from(m));
    expect(await pieceReady(link, takes.first)).toEqual({
      state: 'ready',
      program: takes.first,
      kit: false,
      name: 'Keys',
      why: '',
      knobs: [
        { name: 'bright', nrpn: 0x110, value: 8192 },
        { name: 'bite', nrpn: 0x111, value: 3277 },
      ],
      drums: [],
      clock: { running: false, ticks: 0 },
    });
    for (const m of [
      [0xb1, 99, 2],
      [0xb1, 98, 16],
      [0xb1, 6, 100],
      [0xb1, 38, 100],
    ])
      link.send(Uint8Array.from(m));
    // (its engine's part, channel 2 of its configuration port)
    const now = await piecePlaying(link);
    expect(typeof now !== 'string' && now.knobs[0]!.value).toBe((100 << 7) | 100);
  });

  it('sends a lost part again from where the device stands, and gives up on a silent one', async () => {
    const kit = piece('ensemble_kit');
    const link = unit({ dropPiece: 3 });
    expect(await sendPiece(link, takes.first, kit, undefined, { part: 5, end: 5 })).toBeNull();
    const slots = await pieceSlots(link);
    expect(typeof slots !== 'string' && (await readPieceBack(link, slots[0]!))).toEqual(kit.code);
    const silent: Link = { send: () => {}, request: async () => null, pause: async () => {} };
    expect(await sendPiece(silent, takes.first, kit)).toMatch(/did not answer/);
    expect(await sendPiece(unit({ dropPiece: 1 }), takes.first, kit, undefined, { part: 1, end: 1 })).toMatch(/not taken after 5 tries/);
  });

  it('calls off a piece left behind, and leaves one on its way alone', async () => {
    const kit = piece('ensemble_kit');
    const link = unit();
    // (begun for another slot, its sender gone: the page reloaded)
    const begin = (slot: number) => link.request(frame(PIECE.BEGIN, [...u14(slot), ...u21(500), ...u32(1), 97, 0]), () => true, 1);
    await begin(takes.first + 1);
    expect(await sendPiece(link, takes.first, kit)).toBeNull();
    // (begun, its answer lost)
    let lost = false;
    const deaf: Link = {
      ...link,
      request: async (bytes, fits, ms) => {
        const got = await link.request(bytes, fits, ms);
        return bytes[4] === PIECE.BEGIN && !lost ? ((lost = true), null) : got;
      },
    };
    expect(await sendPiece(deaf, takes.first, kit)).toBeNull();
    // (another's, moving meanwhile)
    await begin(takes.first + 1);
    const moving: Link = {
      ...link,
      pause: async () => void (await link.request(frame(PIECE.DATA, [...u21(0), ...pack7(Uint8Array.from([1, 2, 3]))]), () => true, 1)),
    };
    expect(await sendPiece(moving, takes.first, kit)).toMatch(/another piece is on its way/);
  });

  it('lists more slots than one message holds, in order', async () => {
    const link = unit();
    const code = piece('clarinet').code;
    for (let s = 127; s > 87; s--) expect(await sendPiece(link, s, { name: `Clarinet number ${s}`, code })).toBeNull();
    const slots = await pieceSlots(link);
    expect(typeof slots !== 'string' && slots.map((s) => s.slot)).toEqual(Array.from({ length: 40 }, (_, i) => 88 + i));
  });

  it('refuses before a byte is sent what its firmware doesn’t read, and says why', () => {
    const p = piece('synthbass');
    expect(pieceProblem(p, takes)).toBeNull();
    expect(pieceProblem(p, { ...takes, bytecode: 1 })).toMatch(/bytecode 2, and its firmware reads 1/);
    expect(pieceProblem(p, { ...takes, dictionary: '00000001' })).toMatch(/another version of cells/);
    expect(pieceProblem({ ...p, profile: 5 }, takes)).toMatch(/profile 5/);
  });

  it('puts a piece where its name already is, else in the first empty slot', () => {
    const slots = [
      { slot: 8, size: 1, hash: 0, name: 'Bass' },
      { slot: 10, size: 1, hash: 0, name: 'Cafe' },
    ];
    expect(slotFor('Café', slots, { first: 8, last: 127 })).toBe(10);
    expect(slotFor('Lead', slots, { first: 8, last: 127 })).toBe(9);
    expect(slotFor('Lead', slots, { first: 8, last: 8 })).toBeNull();
    expect(pieceName('  Größe — “ß”  ')).toBe('Groe');
    expect(pieceName('ŋ')).toBe('untitled');
    expect(heldPiece(slots[0]!, Uint8Array.of(1))).toMatchObject({ slot: 'program-8', name: 'Bass', kind: 'data', ext: 'celb' });
  });

  it('encodes no page that isn’t an instrument, nor one that plays a recording', () => {
    expect(encodeInstrument('nothing', 'x')).toHaveProperty('problem');
    expect(encodeInstrument(page('synthbass').replace('s=saw', 's=sound(recordings/x)'), 'x')).toMatchObject({ problem: expect.stringContaining('recording') });
  });
});

describe('a processor’s piece on a microcell device (decision 200)', { timeout: 30_000 }, () => {
  it('has slots past the instruments’, by its channel and what its control is set to', () => {
    expect(takes.processors).toMatchObject({ own: 1024, channel: 1040 });
    expect([0, 1, 2, 3].map((option) => processorSlot(takes, 3, option, 4))).toEqual([undefined, 1025, 1044, undefined]);
    expect(processorSlot({}, 3, 1, 4)).toBeUndefined();
  });
  it('is read, sent back changed and read again, never among the instruments; the firmware’s own only read', async () => {
    const link = unit({ clock: true });
    const own = await pieceAt(link, 1025);
    if (!own || typeof own === 'string') throw new Error('not listed');
    expect(own.name).toBe('Sequencer');
    const code = await readPieceBack(link, own);
    if (typeof code === 'string') throw new Error(code);
    const was = sequenceOf(decodeCore(code));
    if ('problem' in was) throw new Error(was.problem);
    const steps = was.steps.map((s, i) => (i === 5 ? { ...s, notes: [7], repeats: 2 } : s));
    const changed = { name: 'Sequencer', code: encodeCore(withSequence(decodeCore(code), { steps })) };
    expect(await pieceAt(link, 1041)).toBeUndefined();
    expect(await sendPiece(link, 1041, changed)).toBeNull();
    expect(await sendPiece(link, 1025, changed)).toMatch(/its firmware’s own/);
    const sent = await pieceAt(link, 1041);
    if (!sent || typeof sent === 'string') throw new Error('not kept');
    const back = await readPieceBack(link, sent);
    expect(typeof back === 'string' ? back : sequenceOf(decodeCore(back))).toMatchObject({ steps });
    expect(await pieceSlots(link)).toEqual([]);
    const plays = [await piecePlaying(link), await piecePlaying(link)];
    expect(plays.map((p) => (typeof p === 'string' ? p : p.clock))).toEqual([
      { running: true, ticks: 0 },
      { running: true, ticks: 6 },
    ]);
  });
});
