/**
 * An original MultiStomp's patch, as its edit buffer's dump holds it (`F0 52 00 <model> 28 … F7`, the answer to `29`):
 * 8-bit bytes packed seven to eight MIDI bytes, a byte of their high bits before each seven [shooking/ZoomPedalFun wiki
 * "De re MS 70 CDR", "Unpacking Zoom Sysex", with a dump of the author's 2.x unit]; unpacked, 18 bytes an effect slot,
 * then the slots used, the tap tempo and the name. The bits are g200kg/zoom-ms-utility's table (`midimessage.md`,
 * "Patch Data Format", and `js/apatch.js` @ 5bf930c), written in the unpacked bytes: 146 MIDI bytes there and "122 patch
 * size" on the wiki are one format, not two. Only the six-slot dump (MS-50G, MS-70CDR) is read here. Pure; nothing here
 * writes one. Read, and checked against that one dump; not run on the owner's unit (cell-universe#60).
 */
import EFFECTS_FILE from './effects.json';

/** How a value reads on the pedal: by name; as milliseconds from `ms[0]` to `ms[1]`, past which it is a length synced to the tempo; or from `from` by `step`. */
type Shown = readonly string[] | { readonly ms: readonly [number, number] } | { readonly from: number; readonly step?: number };

/** An effect as the pedal names it: its group (`DELAY`, `REVERB`, `MOD`, …) and its parameters in the order of its pages' knobs, each its name, its highest value and how its value reads. */
export interface MsEffect {
  readonly name: string;
  readonly group: string;
  readonly params: readonly (readonly [name: string, max?: number, shown?: Shown])[];
}

/**
 * The originals' effects by id, eight hexadecimal digits (`effects.json`): lifted from g200kg/zoom-ms-utility
 * `js/effectslist.js` @ 5bf930c (MIT, Copyright (c) 2017), its names, groups, ranges and choices alone. Those of the
 * MS-70CDR agree with what shooking/ZoomPedalFun reads out of Zoom's 2.10 firmware (`MS70CDR/DerivedData/2.10` @
 * 9e6f04a) but for a few labels.
 */
export const MS_EFFECTS = EFFECTS_FILE as unknown as Readonly<Record<string, MsEffect>>;

/** A slot of a patch: which effect stands in it, whether it is on, and its nine values as the pedal stores them. */
export interface MsSlot {
  readonly id: string;
  readonly on: boolean;
  readonly values: readonly number[];
}

export interface MsPatch {
  readonly name: string;
  /** The slots in use, from the first: one to six. */
  readonly slots: readonly MsSlot[];
}

const SLOTS = 6;
const SLOT_BYTES = 18;
/** A six-slot patch unpacked, as the pedal states its size (`07` answered with 7A). */
export const MS_PATCH_BYTES = 122;
/** Its dump's length on the wire: a header of 5, the patch packed, F7. */
export const MS_DUMP_BYTES = 146;

/** Seven bytes from every eight: the first holds their high bits, its bit 6 the first's. */
function unpacked(packed: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let i = 0; i < packed.length; i += 8) for (let j = 1; j < 8 && i + j < packed.length; j++) out.push(packed[i + j]! | (((packed[i]! >> (7 - j)) & 1) << 7));
  return out;
}

/** The nine values: each its first bit in the slot and how many it has. */
const VALUES = [
  [29, 12],
  [42, 11],
  [55, 11],
  [68, 8],
  [76, 8],
  [84, 8],
  [92, 8],
  [100, 9],
  [128, 8],
] as const;

function slotOf(b: readonly number[]): MsSlot {
  const bit = (n: number) => (b[n >> 3]! >> (n & 7)) & 1;
  const id = ((b[0]! & 0x7e) << 16) | ((b[0]! & 0x80) << 23) | ((b[1]! & 7) << 8) | (b[3]! & 0x1f);
  return {
    id: (id >>> 0).toString(16).padStart(8, '0'),
    on: (b[0]! & 1) === 1,
    values: VALUES.map(([at, bits]) => Array.from({ length: bits }, (_, i) => bit(at + i) << i).reduce((s, x) => s + x, 0)),
  };
}

/** The patch a dump holds, or what is wrong with it in words. */
export function readMsPatch(dump: ArrayLike<number>, model: number): MsPatch | { readonly problem: string } {
  const b = Array.from(dump);
  if (b[0] !== 0xf0 || b[1] !== 0x52 || b[3] !== model || b[4] !== 0x28) return { problem: 'not a patch of this pedal' };
  if (b.length !== MS_DUMP_BYTES || b.at(-1) !== 0xf7) return { problem: `a patch of ${b.length} bytes, not ${MS_DUMP_BYTES}` };
  const p = unpacked(b.slice(5, -1));
  // after the slots: the DSP bits, then the count over three bits, the tempo and, from 111, ten characters of name
  const used = (p[109]! >> 2) & 7;
  if (used < 1 || used > SLOTS) return { problem: `a patch of ${used} effects, not one to ${SLOTS}` };
  return {
    name: String.fromCharCode(...p.slice(111, 121)).trimEnd(),
    slots: Array.from({ length: used }, (_, i) => slotOf(p.slice(i * SLOT_BYTES, (i + 1) * SLOT_BYTES))),
  };
}

/** A slot's effect by name; one no list here has (a later release's, a community's) by its id. */
export const msEffectName = (slot: Pick<MsSlot, 'id'>): string => MS_EFFECTS[slot.id]?.name ?? `effect ${slot.id}`;

/** A slot's values as the pedal shows them, by its effect's parameters; none for an effect not known here. */
export function msValues(slot: MsSlot): { readonly label: string; readonly value: string }[] {
  return (MS_EFFECTS[slot.id]?.params ?? []).map(([label, , shown], i) => {
    const v = slot.values[i] ?? 0;
    if (!shown) return { label, value: String(v) };
    if ('ms' in shown) return { label, value: v + shown.ms[0] < shown.ms[1] ? `${v + shown.ms[0]} ms` : 'synced to the tempo' };
    if ('from' in shown) return { label, value: String(Number((shown.from + v * (shown.step ?? 1)).toFixed(2))) };
    return { label, value: shown[v] ?? String(v) };
  });
}
