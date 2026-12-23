/**
 * Whole plays kept on a microcell device and played by it alone (decision 206): a play as the bytes its firmware reads,
 * up to four parts, each an instrument's bytecode, its knobs, its level and its notes as they are to be played, and a
 * tempo, a length and whether it comes round. As yggi/microcell `lib/microcell_core/src/microcell/cells/play.h` @ f291246
 * writes them down; one written by its own native test is `fixtures/microcell/cells-play.txt`, which these bytes are held
 * to. The slots they go to are written as those of single pieces are (`cells.ts`). Pure.
 */
import { pieceName, type PieceSlot } from './cells';
import type { ManifestCells } from './manifest';

/** The first four bytes of a play: what tells one from an instrument's bytecode. */
const MAGIC = 'CPL1';
/** Ticks a beat, a multiple of the device's clock's 24. */
export const PLAY_TICKS = 192;
/** The tempos a play is written at: one outside is halved or doubled, its notes where they were. */
const SLOWEST = 40;
const FASTEST = 240;
const DRUMS = 10;

export interface PlayNote {
  /** When it starts, and how long it lasts, in ticks. */
  readonly at: number;
  readonly length: number;
  readonly key: number;
  readonly velocity: number;
}

export interface WholePart {
  readonly channel: number;
  /** 0 to 1, and its knobs the same: sent in 255 steps. */
  readonly level: number;
  readonly name: string;
  readonly knobs: Readonly<Record<string, number>>;
  readonly code: Uint8Array;
  readonly notes: readonly PlayNote[];
}

export interface WholePlay {
  readonly ticks: number;
  readonly bpm: number;
  readonly length: number;
  readonly loops: boolean;
  readonly parts: readonly WholePart[];
}

/** A part of a performance as it is heard: its notes in seconds, its processors, its transposition and the swing in them. */
export interface HeardPart {
  readonly name: string;
  readonly drums: boolean;
  readonly level: number;
  readonly knobs: Readonly<Record<string, number>>;
  readonly code: Uint8Array;
  readonly notes: readonly { readonly at: number; readonly length: number; readonly key: number; readonly velocity: number }[];
}
export interface HeardPlay {
  readonly bpm: number;
  readonly seconds: number;
  /** How long a bar lasts, in seconds: a play that comes round does so at one. */
  readonly bar: number;
  readonly loops: boolean;
  readonly parts: readonly HeardPart[];
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const byte = (share: number) => Math.round(clamp(share, 0, 1) * 255);
const inOrder = (notes: readonly PlayNote[]) => [...notes].sort((a, b) => a.at - b.at || a.key - b.key);

/** What two parts must share to be one on the device: the instrument, its knobs and its level. */
const sound = (p: HeardPart): string =>
  JSON.stringify([
    p.drums,
    byte(p.level),
    Object.entries(p.knobs)
      .map(([k, v]) => [k, byte(v)])
      .sort(),
    [...p.code],
  ]);

/**
 * A performance as a device plays it, `most` parts at once: silent parts and those with no notes left out, those of one
 * sound joined, drums on channel 10; or why it can't be.
 */
export function wholePlay(heard: HeardPlay, most: number): WholePlay | { readonly problem: string } {
  const joined = new Map<string, HeardPart>();
  for (const p of heard.parts) {
    if (!p.notes.length || !byte(p.level)) continue;
    const was = joined.get(sound(p));
    joined.set(sound(p), was ? { ...was, name: `${was.name}, ${p.name}`, notes: [...was.notes, ...p.notes] } : p);
  }
  const parts = [...joined.values()];
  if (!parts.length) return { problem: 'nothing of it is heard from an instrument of cells' };
  if (parts.length > most) return { problem: `it has ${parts.length} parts of different sounds, and ${most} play at once: mute some, or give them the same instrument` };
  let { bpm } = heard;
  while (bpm > FASTEST) bpm /= 2;
  while (bpm < SLOWEST) bpm *= 2;
  const tick = (seconds: number) => Math.round((seconds * bpm * PLAY_TICKS) / 60);
  const seconds = heard.loops && heard.bar > 0 ? Math.max(1, Math.ceil(heard.seconds / heard.bar - 1e-3)) * heard.bar : heard.seconds;
  const length = Math.max(1, tick(seconds));
  const free = [...Array(16)].map((_, i) => i + 1).filter((c) => c !== DRUMS);
  let kit = false;
  return {
    ticks: PLAY_TICKS,
    bpm,
    length,
    loops: heard.loops,
    parts: parts.map((p) => {
      const channel = p.drums && !kit ? ((kit = true), DRUMS) : free.shift()!;
      const notes = p.notes.flatMap((n) => {
        const at = Math.max(0, tick(n.at));
        return at < length ? [{ at, length: Math.max(1, tick(n.at + n.length) - at), key: n.key, velocity: clamp(Math.round(n.velocity), 1, 127) }] : [];
      });
      return { channel, level: p.level, name: pieceName(p.name), knobs: p.knobs, code: p.code, notes: inOrder(notes) };
    }),
  };
}

/** A play's bytes. */
export function encodePlay(play: WholePlay): Uint8Array {
  const out: number[] = [];
  const number = (v: number, size: number) => {
    for (let k = 0; k < size; k++) out.push(Math.floor(v / 2 ** (8 * k)) & 0xff);
  };
  const text = (s: string) => out.push(s.length, ...[...s].map((c) => c.charCodeAt(0)));
  out.push(...[...MAGIC].map((c) => c.charCodeAt(0)));
  number(play.ticks, 2);
  number(Math.round(play.bpm * 100), 2);
  number(play.length, 4);
  out.push(play.loops ? 1 : 0, play.parts.length);
  for (const p of play.parts) {
    out.push(p.channel, byte(p.level));
    text(p.name);
    const knobs = Object.entries(p.knobs);
    out.push(knobs.length);
    for (const [name, value] of knobs) (text(name), out.push(byte(value)));
    number(p.code.length, 2);
    for (const b of p.code) out.push(b);
    const notes: number[] = [];
    const time = (v: number) => {
      for (; v > 127; v = Math.floor(v / 128)) notes.push((v % 128) | 128);
      notes.push(v);
    };
    let last = 0;
    for (const n of p.notes) {
      time(n.at - last);
      notes.push(n.key, n.velocity);
      time(n.length);
      last = n.at;
    }
    number(notes.length, 4);
    for (const b of notes) out.push(b);
  }
  return Uint8Array.from(out);
}

/** Whether what a slot holds is a play, not an instrument's bytecode. */
export const isPlay = (code: ArrayLike<number>): boolean => [...MAGIC].every((c, i) => code[i] === c.charCodeAt(0));

/** A play read back from its bytes, or why they are none. */
export function readPlay(code: Uint8Array): WholePlay | { readonly problem: string } {
  if (!isPlay(code)) return { problem: 'it is no play' };
  let at = MAGIC.length;
  let short = false;
  const next = () => (at < code.length ? code[at++]! : ((short = true), 0));
  const number = (size: number) => {
    let v = 0;
    for (let k = 0; k < size; k++) v += next() * 2 ** (8 * k);
    return v;
  };
  const text = () => {
    let s = '';
    for (let n = next(); n > 0 && !short; n--) s += String.fromCharCode(next());
    return s;
  };
  const time = () => {
    let v = 0;
    for (let k = 0; k < 4; k++) {
      const b = next();
      v += (b & 127) * 128 ** k;
      if (b < 128) return v;
    }
    short = true;
    return v;
  };
  const ticks = number(2);
  const bpm = number(2) / 100;
  const length = number(4);
  const loops = next() === 1;
  const parts: WholePart[] = [];
  for (let n = next(); n > 0 && !short; n--) {
    const channel = next();
    const level = next() / 255;
    const name = text();
    const knobs: Record<string, number> = {};
    for (let k = next(); k > 0 && !short; k--) {
      const knob = text();
      knobs[knob] = next() / 255;
    }
    const size = number(2);
    const piece = code.slice(at, (at += size));
    const end = number(4) + at;
    const notes: PlayNote[] = [];
    for (let start = 0; at < end && !short;) {
      start += time();
      notes.push({ at: start, key: next(), velocity: next(), length: time() });
    }
    short ||= at !== end || piece.length !== size;
    parts.push({ channel, level, name, knobs, code: piece, notes });
  }
  return short || at !== code.length ? { problem: 'it ends too soon, or goes on past its end' } : { ticks, bpm, length, loops, parts };
}

/** Its slots for whole plays as `slotFor` takes them; undefined for a device that keeps none. */
export const playSlots = (takes: Pick<ManifestCells, 'wholes'>): { readonly first: number; readonly last: number } | undefined =>
  takes.wholes && { first: takes.wholes.slot + 1, last: takes.wholes.slot + takes.wholes.count };

/** A play's number on the device by its slot, as `takes.wholes.control` chooses it; undefined for another slot. */
export function playNumber(takes: Pick<ManifestCells, 'wholes'>, slot: number): number | undefined {
  const range = playSlots(takes);
  return range && slot >= range.first && slot <= range.last ? slot - range.first + 1 : undefined;
}

/** What a slot is called: a play by its number, an instrument by its program. */
export const slotWords = (takes: Pick<ManifestCells, 'wholes'>, slot: number): string => {
  const play = playNumber(takes, slot);
  return play === undefined ? `program ${slot}` : `play ${play}`;
};

/** Of what a list says, the plays. */
export const playsAmong = (takes: Pick<ManifestCells, 'wholes'>, slots: readonly PieceSlot[]): readonly PieceSlot[] => slots.filter((s) => playNumber(takes, s.slot) !== undefined);
