/**
 * The NTS-1 mkII's current program, read (decision 013): its CURRENT PROGRAM DATA DUMP REQUEST (`F0 42 3g 00 01 73 10
 * F7`, g its channel less one) answered by CURRENT PROGRAM DATA DUMP (`… 40`, 576 bytes of 7-bit data, 505 of 8-bit,
 * NOTE 1), its edit buffer as TABLE 2 lays it out: the program's name, each engine's unit by name, and its knobs' 10-bit
 * values, each read as the CC (2-1) that sets it, its top seven bits, so a remote control shows what the unit holds.
 * A ten-bit value is read high byte first, as TABLE 2 writes it (`H` at the lower offset) [read: KORG NTS-1 mkII MIDI
 * Implementation 1.00, 1-4, (1), (3), NOTE 1 and TABLE 2, 2026-12-12]; not yet seen on the unit (cell-universe#60).
 * Nothing is written: the dump request is a read, and the program dump the unit takes is never sent. Pure.
 */
import type { Link } from '../sdk';
import { NTS_1_TYPES } from './parameters';

/** The request, on the unit's channel (1–16). */
export const programRequest = (channel: number): Uint8Array => Uint8Array.from([0xf0, 0x42, 0x30 | ((channel - 1) & 0x0f), 0x00, 0x01, 0x73, 0x10, 0xf7]);

/** Whether a message is a current program's dump from an NTS-1 mkII, on any channel. */
export const isProgramDump = (b: ArrayLike<number>): boolean =>
  b[0] === 0xf0 && b[1] === 0x42 && ((b[2] ?? 0) & 0xf0) === 0x30 && b[3] === 0x00 && b[4] === 0x01 && b[5] === 0x73 && b[6] === 0x40;

/** Korg's 7-bit data to bytes (NOTE 1): each set of eight, its first byte the top bits of the seven after it, bit n the n-th's. */
export function decode7(data: ArrayLike<number>): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < data.length; i += 8) {
    const top = data[i]!;
    for (let j = 1; j < 8 && i + j < data.length; j++) out.push(data[i + j]! | (((top >> (j - 1)) & 1) << 7));
  }
  return Uint8Array.from(out);
}

/** Bytes to Korg's 7-bit data (NOTE 1): what a model sends back. */
export function encode7(bytes: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let i = 0; i < bytes.length; i += 7) {
    const set = Array.from({ length: Math.min(7, bytes.length - i) }, (_, j) => bytes[i + j]!);
    out.push(
      set.reduce((top, b, j) => top | (((b >> 7) & 1) << j), 0),
      ...set.map((b) => b & 0x7f),
    );
  }
  return out;
}

/** The program's bytes in TABLE 2's length. */
export const PROGRAM_BYTES = 505;

/** Each knob's 10-bit value by its offset in TABLE 2, and the CC (2-1) that sets it. */
export const KNOB_AT: readonly (readonly [offset: number, cc: number])[] = [
  [60, 54], // OSC A
  [62, 55], // OSC B
  [64, 24], // OSC LFO RATE
  [66, 26], // OSC LFO DEPTH
  [90, 16], // EG ATTACK
  [92, 19], // EG RELEASE
  [94, 21], // TREMOLO RATE
  [96, 20], // TREMOLO DEPTH
  [102, 43], // FILTER CUTOFF
  [104, 44], // FILTER RESONANCE
  [106, 46], // FILTER SWEEP RATE
  [108, 45], // FILTER SWEEP DEPTH
  [144, 28], // MOD FX A
  [146, 29], // MOD FX B
  [200, 30], // DELAY FX A
  [202, 31], // DELAY FX B
  [204, 33], // DELAY FX MIX
  [256, 34], // REVERB FX A
  [258, 35], // REVERB FX B
  [260, 36], // REVERB FX MIX
];

/** Each engine's unit by the offset of its name (20 ASCII characters), its type's CC and choices. */
export const UNIT_AT = [
  { at: 40, cc: 53, types: NTS_1_TYPES.osc },
  { at: 124, cc: 88, types: NTS_1_TYPES.mod },
  { at: 180, cc: 89, types: NTS_1_TYPES.delay },
  { at: 236, cc: 90, types: NTS_1_TYPES.reverb },
] as const;

/** A type kept as a number in TABLE 2, its offset and how wide, and the CC and choices it is sent by. */
export const CHOICE_AT = [
  { at: 88, width: 1, cc: 14, types: NTS_1_TYPES.eg },
  { at: 100, width: 1, cc: 42, types: NTS_1_TYPES.filter },
  { at: 322, width: 2, cc: 117, types: NTS_1_TYPES.arpPattern },
  { at: 324, width: 2, cc: 118, types: NTS_1_TYPES.arpIntervals },
] as const;

const text = (b: Uint8Array, at: number, n: number) =>
  String.fromCharCode(...b.slice(at, at + n))
    .replace(/\0.*$/s, '')
    .trim();

/** A name as the type knob's choices spell it (`SAW`, `PING PONG`), or none. */
const choiceOf = (names: readonly string[], name: string) => names.findIndex((n) => n.replace(/[^A-Z0-9]/g, '') === name.toUpperCase().replace(/[^A-Z0-9]/g, ''));

export interface NtsProgram {
  readonly name: string;
  /** Each engine's unit by name, as the unit holds it: `SAW`, or a user unit's own. */
  readonly units: Readonly<Record<'osc' | 'mod' | 'delay' | 'reverb', string>>;
  /** What the remote control's knobs show, each a CC and its value: the knobs' top seven bits, the types by their spans. */
  readonly controls: readonly (readonly [cc: number, value: number])[];
  /** What could not be shown: a user unit no type knob names, a value past its range. */
  readonly problems: readonly string[];
}

/** A program's bytes, as TABLE 2 lays them out; a problem where they are not one ('PROG' … 'PRED'). */
export function readProgram(b: Uint8Array): NtsProgram | { readonly problem: string } {
  if (b.length < PROGRAM_BYTES || text(b, 0, 4) !== 'PROG' || text(b, 501, 4) !== 'PRED') return { problem: 'not a program as TABLE 2 lays one out' };
  const problems: string[] = [];
  const controls: [number, number][] = [];
  for (const [at, cc] of KNOB_AT) {
    const v = (b[at]! << 8) | b[at + 1]!;
    if (v > 1023) problems.push(`CC ${cc}: ${v} is past 1023`);
    else controls.push([cc, v >> 3]);
  }
  const units = {} as Record<'osc' | 'mod' | 'delay' | 'reverb', string>;
  const keys = ['osc', 'mod', 'delay', 'reverb'] as const;
  UNIT_AT.forEach((u, i) => {
    const name = text(b, u.at, 20);
    units[keys[i]!] = name;
    const at = choiceOf(u.types.names, name);
    if (at < 0) problems.push(`its ${keys[i]} unit, ${name || 'unnamed'}, is none of the type knob's`);
    else controls.push([u.cc, u.types.from[at]!]);
  });
  for (const c of CHOICE_AT) {
    // a two-byte number whose other byte is 0: either order reads the same
    const v = c.width === 2 ? b[c.at]! || b[c.at + 1]! : b[c.at]!;
    if (v >= c.types.from.length) problems.push(`CC ${c.cc}: ${v} is none of its ${c.types.names.length} choices`);
    else controls.push([c.cc, c.types.from[v]!]);
  }
  return { name: text(b, 12, 16), units, controls, problems };
}

/** The program a unit on `channel` plays now, by its dump; why not, in words. */
export async function readNtsProgram(link: Link, channel: number): Promise<NtsProgram | { readonly problem: string }> {
  const dump = await link.request(programRequest(channel), isProgramDump, 1000);
  return dump ? readProgram(decode7(dump.slice(7, -1))) : { problem: 'no program dump in answer to its request in a second' };
}

/** The user units a program plays, by engine: those its type knob can't name, so no CC says them. */
export const userUnits = (p: NtsProgram): Partial<NtsProgram['units']> =>
  Object.fromEntries(Object.entries(p.units).filter(([engine, name]) => name && choiceOf(NTS_1_TYPES[engine as keyof NtsProgram['units']].names, name) < 0));
