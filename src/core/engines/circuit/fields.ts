/**
 * The Circuit engine's patch as fields (decisions 045 and 155): a patch's 340 bytes, each field where it stands, its
 * range and default, the names of its values, grouped into the pages NC Editor's workflow lays out (the oscillators,
 * filter and amp envelope first, then what modulates them, the mod matrix, the macros, the effects; its manual, read
 * 2026-12-06). Nothing here says how a field reaches a playing synth: that is a device's binding (the Circuit Tracks'
 * CCs and NRPNs, `circuit-tracks/editor.ts`).
 *
 * Where each field stands is `PATCH_AT`, lifted from namirsab/circuit-tracks-tools webapp/js/patch.js @ f064cee (MIT,
 * Namir Sayed-Ahmad Baraza; its offsets from Novation's Circuit Tracks Programmer's Reference Guide v3's patch format,
 * pp. 13–15): read, not yet run against a device. The ranges and defaults are the guide's (pp. 3–8), the mod matrix's
 * twenty slots and the macros' four assignments as it lays out the patch. The values' names are as NC Editor shows them
 * (its Lua tables, read, not checked against the device's screen). The LFOs' flags and fade mode share one byte of bits,
 * their order not read, and are left out.
 */
import { PATCH_BYTES } from './patch';

export interface PatchField {
  /** Unique among the editor's: `osc1.Wave`, `mod3.depth`, `macro2.a.destination`. */
  readonly id: string;
  readonly label: string;
  /** Its byte in the patch's 340. */
  readonly at: number;
  readonly lo: number;
  readonly hi: number;
  readonly default: number;
  /** The names of its values, from `lo`. */
  readonly values?: readonly string[];
  /** Shown signed around this value (semitones, cents, a depth). */
  readonly centre?: number;
}

export interface PatchFieldGroup<F extends PatchField = PatchField> {
  readonly id: string;
  readonly label: string;
  readonly fields: readonly F[];
}

export interface PatchEditorPage<F extends PatchField = PatchField> {
  readonly id: string;
  readonly label: string;
  /** What it is for, in a line. */
  readonly note: string;
  readonly groups: readonly PatchFieldGroup<F>[];
}

/** p. 8, the Filter Table. */
export const DRIVE_TYPES = ['diode', 'valve', 'clipper', 'cross-over', 'rectifier', 'bit reducer', 'rate reducer'];
export const FILTER_TYPES = ['low pass 12 dB', 'low pass 24 dB', 'band pass 6/6 dB', 'band pass 12/12 dB', 'high pass 12 dB', 'high pass 24 dB'];
/** p. 3: routing. */
export const ROUTINGS = ['normal', 'osc 1 bypasses the filter', 'osc 1 + osc 2 bypass the filter'];
export const FADES = ['fade in', 'fade out', 'gate in', 'gate out'];
export const OSC_WAVES = [
  'sine',
  'triangle',
  'sawtooth',
  'saw 9:1 PW',
  'saw 8:2 PW',
  'saw 7:3 PW',
  'saw 6:4 PW',
  'saw 5:5 PW',
  'saw 4:6 PW',
  'saw 3:7 PW',
  'saw 2:8 PW',
  'saw 1:9 PW',
  'pulse width',
  'square',
  'sine table',
  'analogue pulse',
  'analogue sync',
  'triangle-saw blend',
  'digital nasty 1',
  'digital nasty 2',
  'digital saw-square',
  'digital vocal 1',
  'digital vocal 2',
  'digital vocal 3',
  'digital vocal 4',
  'digital vocal 5',
  'digital vocal 6',
  'random collection 1',
  'random collection 2',
  'random collection 3',
];
export const LFO_WAVES = [
  'sine',
  'triangle',
  'sawtooth',
  'square',
  'random S/H',
  'time S/H',
  'piano envelope',
  ...[1, 2, 3, 4, 5, 6, 7].map((n) => `sequence ${n}`),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `alternative ${n}`),
  'chromatic',
  'chromatic 16',
  'major',
  'major 7',
  'minor 7',
  'min arp 1',
  'min arp 2',
  'diminished',
  'dec minor',
  'minor 3rd',
  'pedal',
  '4ths',
  '4ths ×12',
  '1625 maj',
  '1625 min',
  '2511',
];
/** A synced rate's names, value 1 on; 0 is free (not synced). */
export const SYNC_RATES = [
  'free',
  ...['1/32 T', '1/32', '1/16 T', '1/16', '1/8 T', '1/16 D', '1/8', '1/4 T', '1/8 D', '1/4', '1 1/3', '1/4 D', '1/2', '2 2/3', '3 bt', '4 bt', '5 1/3'],
  ...['6 bt', '8 bt', '10 2/3', '12 bt', '13 1/3', '16 bt', '18 bt', '18 2/3', '20 bt', '21 1/3', '24 bt', '28 bt', '30 bt', '32 bt', '36 bt', '42 bt', '48 bt', '64 bt'],
];
/** A mod slot's sources, 0–12; 1–3 are named by nothing read. */
export const MOD_SOURCES = ['direct', '—', '—', '—', 'velocity', 'keyboard', 'LFO 1 +', 'LFO 1 ±', 'LFO 2 +', 'LFO 2 ±', 'env 1 (amp)', 'env 2 (filter)', 'env 3'];
export const MOD_DESTINATIONS = [
  'osc 1 & 2 pitch',
  'osc 1 pitch',
  'osc 2 pitch',
  'osc 1 v-sync',
  'osc 2 v-sync',
  'osc 1 index',
  'osc 2 index',
  'osc 1 level',
  'osc 2 level',
  'noise level',
  'ring mod level',
  'filter drive',
  'filter frequency',
  'filter resonance',
  'LFO 1 rate',
  'LFO 2 rate',
  'amp env decay',
  'filter env decay',
];
export const MACRO_DESTINATIONS = [
  'none',
  'portamento rate',
  'post FX level',
  ...['interpolate', 'index', 'v-sync', 'density', 'detune', 'semitones', 'cents'].map((p) => `osc 1 ${p}`),
  ...['interpolate', 'index', 'v-sync', 'density', 'detune', 'semitones', 'cents'].map((p) => `osc 2 ${p}`),
  'osc 1 level',
  'osc 2 level',
  'ring mod level',
  'noise level',
  'filter frequency',
  'filter resonance',
  'filter drive',
  'filter tracking',
  'filter env 2 amount',
  ...['attack', 'decay', 'sustain', 'release'].map((p) => `env 1 ${p}`),
  ...['attack', 'decay', 'sustain', 'release'].map((p) => `env 2 ${p}`),
  ...['delay', 'attack', 'decay', 'sustain', 'release'].map((p) => `env 3 ${p}`),
  ...['rate', 'sync rate', 'slew'].map((p) => `LFO 1 ${p}`),
  ...['rate', 'sync rate', 'slew'].map((p) => `LFO 2 ${p}`),
  'distortion level',
  'chorus level',
  'chorus rate',
  'chorus feedback',
  'chorus depth',
  'chorus delay',
  ...Array.from({ length: 20 }, (_, i) => `mod matrix ${i + 1}`),
];

/** A field of a section as the guide lists it: its name, range, default and the names of its values. */
type Row = readonly [name: string, lo: number, hi: number, def: number, values?: readonly string[]];

const OSC: readonly Row[] = [
  ['Wave', 0, 29, 2],
  ['Interpolate', 0, 127, 0],
  ['PW index', 0, 127, 127],
  ['V-sync', 0, 127, 0],
  ['Density', 0, 127, 0],
  ['Detune', 0, 127, 0],
  ['Semitones', 0, 127, 64],
  ['Cents', 0, 127, 64],
  ['Bend range', 52, 76, 76],
];
const LFO: readonly Row[] = [
  ['Waveform', 0, 37, 0],
  ['Phase', 0, 119, 0],
  ['Slew', 0, 127, 0],
  ['Delay', 0, 127, 0],
  ['Delay sync', 0, 35, 0],
  ['Rate', 0, 127, 68],
  ['Rate sync', 0, 35, 0],
];

/** A synth patch's sections, each its fields in the guide's order (pp. 3–8). */
export const PATCH_SECTIONS: readonly { readonly id: string; readonly label: string; readonly rows: readonly Row[] }[] = [
  {
    id: 'voice',
    label: 'Voice',
    rows: [
      ['Polyphony', 0, 2, 2, ['mono', 'mono AG', 'poly']],
      ['Portamento', 0, 127, 0],
      ['Pre-glide', 52, 76, 64],
      ['Octave', 58, 69, 64],
    ],
  },
  { id: 'osc1', label: 'Oscillator 1', rows: OSC },
  { id: 'osc2', label: 'Oscillator 2', rows: OSC },
  {
    id: 'mixer',
    label: 'Mixer',
    rows: [
      ['Osc 1', 0, 127, 127],
      ['Osc 2', 0, 127, 0],
      ['Ring mod', 0, 127, 0],
      ['Noise', 0, 127, 0],
      ['Pre FX', 52, 82, 64],
      ['Post FX', 52, 82, 64],
    ],
  },
  {
    id: 'filter',
    label: 'Filter',
    rows: [
      ['Routing', 0, 2, 0, ROUTINGS],
      ['Drive', 0, 127, 0],
      ['Drive type', 0, 6, 0, DRIVE_TYPES],
      ['Type', 0, 5, 1, FILTER_TYPES],
      ['Frequency', 0, 127, 127],
      ['Tracking', 0, 127, 127],
      ['Resonance', 0, 127, 0],
      ['Q normalise', 0, 127, 64],
      ['Env 2 → freq', 0, 127, 64],
    ],
  },
  {
    id: 'env1',
    label: 'Envelope 1 (amp)',
    rows: [
      ['Velocity', 0, 127, 64],
      ['Attack', 0, 127, 2],
      ['Decay', 0, 127, 90],
      ['Sustain', 0, 127, 127],
      ['Release', 0, 127, 40],
    ],
  },
  {
    id: 'env2',
    label: 'Envelope 2 (filter)',
    rows: [
      ['Velocity', 0, 127, 64],
      ['Attack', 0, 127, 2],
      ['Decay', 0, 127, 75],
      ['Sustain', 0, 127, 35],
      ['Release', 0, 127, 45],
    ],
  },
  {
    id: 'env3',
    label: 'Envelope 3',
    rows: [
      ['Delay', 0, 127, 0],
      ['Attack', 0, 127, 10],
      ['Decay', 0, 127, 70],
      ['Sustain', 0, 127, 64],
      ['Release', 0, 127, 40],
    ],
  },
  { id: 'lfo1', label: 'LFO 1', rows: LFO },
  { id: 'lfo2', label: 'LFO 2', rows: LFO },
  {
    id: 'fx',
    label: 'Effects and EQ',
    rows: [
      ['Distortion', 0, 127, 0],
      ['Dist type', 0, 6, 0, DRIVE_TYPES],
      ['Dist comp', 0, 127, 100],
      ['Chorus', 0, 127, 0],
      ['Chorus type', 0, 1, 1, ['phaser', 'chorus']],
      ['Chorus rate', 0, 127, 84],
      ['Rate sync', 0, 35, 0],
      ['Feedback', 0, 127, 74],
      ['Mod depth', 0, 127, 64],
      ['Chorus delay', 0, 127, 64],
      ['EQ bass freq', 0, 127, 64],
      ['EQ bass', 0, 127, 64],
      ['EQ mid freq', 0, 127, 64],
      ['EQ mid', 0, 127, 64],
      ['EQ treble freq', 0, 127, 125],
      ['EQ treble', 0, 127, 64],
    ],
  },
];

/**
 * Where each parameter stands in a patch's 340 bytes, by section and name. Lifted from namirsab/circuit-tracks-tools
 * webapp/js/patch.js @ f064cee (MIT, Namir Sayed-Ahmad Baraza; its offsets from the Programmer's Reference Guide v3's
 * patch format): read, not yet run against a device. The LFOs' flags and fade mode share one byte of bits there, and
 * are left out.
 */
const VOICE_AT = { Polyphony: 32, Portamento: 33, 'Pre-glide': 34, Octave: 35 };
const OSC_AT = ['Wave', 'Interpolate', 'PW index', 'V-sync', 'Density', 'Detune', 'Semitones', 'Cents', 'Bend range'];
const MIXER_AT = ['Osc 1', 'Osc 2', 'Ring mod', 'Noise', 'Pre FX', 'Post FX'];
const FILTER_AT = ['Routing', 'Drive', 'Drive type', 'Type', 'Frequency', 'Tracking', 'Resonance', 'Q normalise', 'Env 2 → freq'];
const ENV_AT = ['Velocity', 'Attack', 'Decay', 'Sustain', 'Release'];
const ENV3_AT = ['Delay', 'Attack', 'Decay', 'Sustain', 'Release'];
const LFO_AT = ['Waveform', 'Phase', 'Slew', 'Delay', 'Delay sync', 'Rate', 'Rate sync'];
const FX_AT: Record<string, number> = {
  Distortion: 100,
  Chorus: 102,
  'EQ bass freq': 105,
  'EQ bass': 106,
  'EQ mid freq': 107,
  'EQ mid': 108,
  'EQ treble freq': 109,
  'EQ treble': 110,
  'Dist type': 116,
  'Dist comp': 117,
  'Chorus type': 118,
  'Chorus rate': 119,
  'Rate sync': 120,
  Feedback: 121,
  'Mod depth': 122,
  'Chorus delay': 123,
};
const run = (names: readonly string[], from: number): Record<string, number> => Object.fromEntries(names.map((n, i) => [n, from + i]));
export const PATCH_AT: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  voice: VOICE_AT,
  osc1: run(OSC_AT, 36),
  osc2: run(OSC_AT, 45),
  mixer: run(MIXER_AT, 54),
  filter: run(FILTER_AT, 60),
  env1: run(ENV_AT, 69),
  env2: run(ENV_AT, 74),
  env3: run(ENV3_AT, 79),
  lfo1: run(LFO_AT, 84),
  lfo2: run(LFO_AT, 92),
  fx: FX_AT,
};
/** A mod slot's four from byte 124, four to a slot; a macro's position from byte 204, then its four assignments, seventeen to a macro. */
export const modSlotAt = (slot: number) => 124 + (slot - 1) * 4;
export const macroAt = (knob: number) => 204 + (knob - 1) * 17;

/** Fields shown signed around 64, by their name. */
const CENTRED = new Set(['Octave', 'Semitones', 'Cents', 'Pre-glide', 'Bend range', 'Pre FX', 'Post FX', 'Env 2 → freq', 'Q normalise']);
const NAMED: Readonly<Record<string, readonly string[]>> = { Wave: OSC_WAVES, Waveform: LFO_WAVES, 'Delay sync': SYNC_RATES, 'Rate sync': SYNC_RATES };

const sectionGroup = (id: string): PatchFieldGroup => {
  const s = PATCH_SECTIONS.find((x) => x.id === id)!;
  return {
    id,
    label: s.label,
    fields: s.rows.map(([name, lo, hi, def, given]): PatchField => {
      const values = given ?? NAMED[name];
      return {
        id: `${id}.${name}`,
        label: name,
        at: PATCH_AT[id]![name]!,
        lo,
        hi,
        default: def,
        ...(values ? { values } : {}),
        ...(CENTRED.has(name) ? { centre: 64 } : {}),
      };
    }),
  };
};

/** The mod matrix's slots, 1–20: the patch holds twenty (bytes 124–203). */
export const MOD_SLOTS = 20;
function modGroup(slot: number): PatchFieldGroup {
  const at = modSlotAt(slot);
  const f = (k: number, id: string, label: string, hi: number, def: number, values?: readonly string[], centre?: number): PatchField => ({
    id: `mod${slot}.${id}`,
    label,
    at: at + k,
    lo: 0,
    hi,
    default: def,
    ...(values ? { values } : {}),
    ...(centre !== undefined ? { centre } : {}),
  });
  return {
    id: `mod${slot}`,
    label: `${slot}`,
    fields: [
      f(0, 'source1', 'Source 1', 12, 0, MOD_SOURCES),
      f(1, 'source2', 'Source 2', 12, 0, MOD_SOURCES),
      f(2, 'depth', 'Depth', 127, 64, undefined, 64),
      f(3, 'destination', 'Destination', 17, 0, MOD_DESTINATIONS),
    ],
  };
}

/** A macro knob: its position, then its four assignments A–D, each a destination, a start, an end and a depth. */
function macroGroup(knob: number): PatchFieldGroup {
  const at = macroAt(knob);
  const position: PatchField = { id: `macro${knob}.position`, label: 'Position', at, lo: 0, hi: 127, default: 0 };
  const slots = ['A', 'B', 'C', 'D'].flatMap((slot, s): PatchField[] => {
    const id = `macro${knob}.${slot.toLowerCase()}`;
    return [
      { id: `${id}.destination`, label: `${slot} destination`, at: at + 1 + s * 4, lo: 0, hi: 70, default: 0, values: MACRO_DESTINATIONS },
      { id: `${id}.start`, label: `${slot} start`, at: at + 2 + s * 4, lo: 0, hi: 127, default: 0 },
      { id: `${id}.end`, label: `${slot} end`, at: at + 3 + s * 4, lo: 0, hi: 127, default: 127 },
      { id: `${id}.depth`, label: `${slot} depth`, at: at + 4 + s * 4, lo: 0, hi: 127, default: 64, centre: 64 },
    ];
  });
  return { id: `macro${knob}`, label: `Macro ${knob}`, fields: [position, ...slots] };
}

export const PATCH_EDITOR: readonly PatchEditorPage[] = [
  {
    id: 'basic',
    label: 'Basic',
    note: 'What the sound is: the two oscillators, their mix, the filter and the amp envelope.',
    groups: ['osc1', 'osc2', 'mixer', 'filter', 'env1'].map(sectionGroup),
  },
  {
    id: 'motion',
    label: 'Env & LFO',
    note: 'What moves it: the filter envelope, the third envelope and the two LFOs (their flags and fade only live, below).',
    groups: ['env2', 'env3', 'lfo1', 'lfo2'].map(sectionGroup),
  },
  {
    id: 'matrix',
    label: 'Mod matrix',
    note: 'Which source moves which destination, and how far: twenty slots; a device may reach only some of them while it plays.',
    groups: Array.from({ length: MOD_SLOTS }, (_, i) => modGroup(i + 1)),
  },
  {
    id: 'macros',
    label: 'Macros',
    note: 'What each of the eight macro knobs turns: up to four destinations, each over its own range.',
    groups: Array.from({ length: 8 }, (_, i) => macroGroup(i + 1)),
  },
  { id: 'fx', label: 'Effects', note: 'The patch’s own distortion, chorus and EQ.', groups: [sectionGroup('fx')] },
  { id: 'voice', label: 'Voice', note: 'How it is played: polyphony, glide and octave.', groups: [sectionGroup('voice')] },
];

export const PATCH_FIELDS: readonly PatchField[] = PATCH_EDITOR.flatMap((p) => p.groups.flatMap((g) => g.fields));

/** A field's value in a patch, within its range. */
export const fieldValue = (body: Uint8Array, f: PatchField): number => Math.min(f.hi, Math.max(f.lo, body[f.at] ?? f.default));

/** A patch with a field changed: a copy, the value kept within the field's range. */
export function withField(body: Uint8Array, f: PatchField, value: number): Uint8Array {
  const out = body.slice();
  out[f.at] = Math.min(f.hi, Math.max(f.lo, Math.round(value)));
  return out;
}

/** A value as the editor says it: its name, signed around its centre, or its number. */
export function shownValue(f: PatchField, value: number): string {
  const name = f.values?.[value - f.lo];
  if (name !== undefined) return name;
  if (f.centre !== undefined) return value === f.centre ? '0' : `${value > f.centre ? '+' : ''}${value - f.centre}`;
  return String(value);
}

/** The fields where two patches differ. */
export const changedFields = (a: Uint8Array, b: Uint8Array): PatchField[] => PATCH_FIELDS.filter((f) => a[f.at] !== b[f.at]);

/** A patch renamed: its first 16 bytes, printable ASCII padded with spaces. */
export function renamedPatch(body: Uint8Array, name: string): Uint8Array {
  const out = body.slice();
  const ascii = [...name].map((c) => c.charCodeAt(0)).map((c) => (c >= 0x20 && c < 0x7f ? c : 0x3f));
  for (let i = 0; i < 16; i++) out[i] = ascii[i] ?? 0x20;
  return out;
}

/** A patch with its category (byte 16) set. */
export function withCategory(body: Uint8Array, category: number): Uint8Array {
  const out = body.slice();
  out[16] = category & 0x7f;
  return out;
}

/**
 * A patch from the guide's defaults: every field at its default, the name given, category and genre 0. The LFOs'
 * flags byte and the reserved bytes are 0. A start from nothing, as NC Editor's "Initial" is.
 */
export function initialPatch(name = 'Initial'): Uint8Array {
  const body = new Uint8Array(PATCH_BYTES);
  for (const f of PATCH_FIELDS) body[f.at] = f.default;
  return renamedPatch(body, name);
}
