/**
 * The Circuit Tracks' patch editor, as data (decision 045): a patch's 340 bytes as fields, each where it stands in the
 * patch, its range and default, the names of its values, and how it is sent while the synth plays it (its CC or NRPN,
 * from `parameters.ts`). The same fields edit a patch kept as a page (its bytes) and a synth's working memory (its bytes,
 * and each change sent live); a field with no live message reaches a playing synth only with the whole patch (Replace
 * Current Patch, p. 13).
 *
 * The pages follow NC Editor's workflow (the oscillators, filter and amp envelope first, then what modulates them, the
 * mod matrix, the macros, the effects), as its manual lays them out (read 2026-12-06). Where each field stands in the
 * patch is `PATCH_AT` (lifted from namirsab/circuit-tracks-tools, MIT), the mod matrix's twenty slots and the macros' four
 * assignments as the Programmer's Reference Guide v3 lays out the patch (pp. 13–15) and NC Editor's script reads them.
 * The values' names are as NC Editor shows them (its Lua tables, read, not checked against the device's screen).
 */
import { messagesOf, type Parameter } from '../parameter-panel';
import { macroAssignments, macroAt, modSlot, modSlotAt, PATCH_AT, SYNTH_SECTIONS } from './parameters';
import { PATCH_BYTES, patchOf, patchSysex } from '../../circuit/patch';
import { slug, type LibraryFile, type Sha256, pageHash } from '../../format/names';
import { linkTo } from '../../format/library';
import { writePage } from '../../format/page';
import { CIRCUIT_ENGINE } from '../../circuit/pack';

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
  /** How it is sent while the synth plays it; absent, only with the whole patch. */
  readonly live?: Parameter;
}

export interface PatchFieldGroup {
  readonly id: string;
  readonly label: string;
  readonly fields: readonly PatchField[];
}

export interface PatchEditorPage {
  readonly id: string;
  readonly label: string;
  /** What it is for, in a line. */
  readonly note: string;
  readonly groups: readonly PatchFieldGroup[];
}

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

/** Fields shown signed around 64, by their parameter's name. */
const CENTRED = new Set(['Octave', 'Semitones', 'Cents', 'Pre-glide', 'Bend range', 'Pre FX', 'Post FX', 'Env 2 → freq', 'Q normalise']);
const NAMED: Readonly<Record<string, readonly string[]>> = { Wave: OSC_WAVES, Waveform: LFO_WAVES, 'Delay sync': SYNC_RATES, 'Rate sync': SYNC_RATES };

const fromParameter = (section: string, p: Parameter): PatchField | null => {
  const at = PATCH_AT[section]?.[p.name];
  if (at === undefined) return null;
  const values = p.values ?? NAMED[p.name];
  return {
    id: `${section}.${p.name}`,
    label: p.name,
    at,
    lo: p.lo,
    hi: p.hi,
    default: p.default,
    ...(values ? { values } : {}),
    ...(CENTRED.has(p.name) ? { centre: 64 } : {}),
    live: p,
  };
};

const sectionGroup = (id: string): PatchFieldGroup => {
  const s = SYNTH_SECTIONS.find((x) => x.id === id)!;
  return { id, label: s.label, fields: s.parameters.flatMap((p) => fromParameter(id, p) ?? []) };
};

/** The mod matrix's slots, 1–20: the patch holds twenty (bytes 124–203), the guide's NRPNs reach the first twelve. */
export const MOD_SLOTS = 20;
function modGroup(slot: number): PatchFieldGroup {
  const live = slot <= 12 ? modSlot(slot) : [];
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
    ...(live[k] ? { live: live[k] } : {}),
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

/** A macro knob: its position (CC 80–87), then its four assignments A–D, each a destination, a start, an end and a depth. */
function macroGroup(knob: number): PatchFieldGroup {
  const live = macroAssignments(knob);
  const at = macroAt(knob);
  const position: PatchField = {
    id: `macro${knob}.position`,
    label: 'Position',
    at,
    lo: 0,
    hi: 127,
    default: 0,
    live: { name: 'Position', cc: 79 + knob, lo: 0, hi: 127, default: 0 },
  };
  const slots = ['A', 'B', 'C', 'D'].flatMap((slot, s): PatchField[] => {
    const k = (n: number) => live[s * 4 + n]!;
    const id = `macro${knob}.${slot.toLowerCase()}`;
    return [
      { id: `${id}.destination`, label: `${slot} destination`, at: at + 1 + s * 4, lo: 0, hi: 70, default: 0, values: MACRO_DESTINATIONS, live: k(0) },
      { id: `${id}.start`, label: `${slot} start`, at: at + 2 + s * 4, lo: 0, hi: 127, default: 0, live: k(1) },
      { id: `${id}.end`, label: `${slot} end`, at: at + 3 + s * 4, lo: 0, hi: 127, default: 127, live: k(2) },
      { id: `${id}.depth`, label: `${slot} depth`, at: at + 4 + s * 4, lo: 0, hi: 127, default: 64, centre: 64, live: k(3) },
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
    note: 'Which source moves which destination, and how far: twenty slots; slots 13–20 reach a playing synth with the whole patch.',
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

/**
 * What reaches a playing synth and has no byte of its own in the patch: the LFOs' flags and fade mode, which share one
 * byte of bits there (its bits' order not read). Sent live only, and not shown on a patch's page.
 */
export const LIVE_ONLY: readonly { readonly id: string; readonly label: string; readonly parameters: readonly Parameter[] }[] = (['lfo1', 'lfo2'] as const).map((id) => {
  const s = SYNTH_SECTIONS.find((x) => x.id === id)!;
  return { id, label: s.label, parameters: s.parameters.filter((p) => PATCH_AT[id]?.[p.name] === undefined) };
});

export const PATCH_FIELDS: readonly PatchField[] = PATCH_EDITOR.flatMap((p) => p.groups.flatMap((g) => g.fields));
const BY_ID = new Map(PATCH_FIELDS.map((f) => [f.id, f]));
export const fieldById = (id: string): PatchField | undefined => BY_ID.get(id);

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

/** The messages that set a field on a playing synth (channel 1–16), or none when only the whole patch reaches it. */
export const liveMessages = (f: PatchField, value: number, channel: number): number[][] => (f.live ? messagesOf(f.live, value, channel) : []);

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

/**
 * What a CC or an NRPN heard on a synth's channel sets, so a patch follows the knobs turned on the device: a key, `cc:74`
 * or `nrpn:0:1`, to its field.
 */
export const FOLLOWED: ReadonlyMap<string, PatchField> = new Map(
  PATCH_FIELDS.flatMap((f): [string, PatchField][] => {
    if (!f.live) return [];
    if (f.live.cc !== undefined) return [[`cc:${f.live.cc}`, f]];
    // a flag shares its NRPN with others (the LFOs'), so it is not followed by its number
    return f.live.nrpn && !f.live.toggle ? [[`nrpn:${f.live.nrpn[0]}:${f.live.nrpn[1]}`, f]] : [];
  }),
);

/**
 * A synth's channel's control changes read into what they set in a patch: a CC by its number, an NRPN by CC 99 and 98
 * then Data Entry (CC 6). Fed each message in order; `take` returns the field and value a message completes, or null.
 */
export function patchFollower(): (data: ArrayLike<number>) => { readonly field: PatchField; readonly value: number } | null {
  let msb = -1;
  let lsb = -1;
  return (d) => {
    if (d.length !== 3 || (d[0]! & 0xf0) !== 0xb0) return null;
    const [n, v] = [d[1]!, d[2]!];
    if (n === 99) return (void (msb = v), null);
    if (n === 98) return (void (lsb = v), null);
    const field = n === 6 ? FOLLOWED.get(`nrpn:${msb}:${lsb}`) : FOLLOWED.get(`cc:${n}`);
    return field ? { field, value: Math.min(field.hi, Math.max(field.lo, v)) } : null;
  };
}

/**
 * A patch kept as an instrument page (decision 019's clone: a new page beside where it came from): its 350-byte file in
 * `instruments/circuit-tracks/`, named by its title and hash, and its page, `source` the page or device it came from.
 */
export async function patchPageFiles(
  body: Uint8Array,
  o: { readonly title?: string; readonly source?: string; readonly taken: string; readonly sha256: Sha256; readonly tags?: readonly string[]; readonly says: string },
): Promise<{ readonly files: readonly LibraryFile[]; readonly name: string; readonly hash: string }> {
  const patch = patchOf(body);
  if ('problem' in patch) throw new Error(patch.problem);
  const bytes = patchSysex(body);
  const hash = await pageHash(o.sha256, bytes);
  const title = o.title || patch.name || 'Patch';
  const base = `${slug(title, 'patch')}-${hash.slice(7, 15)}`;
  const name = `instruments/circuit-tracks/${base}`;
  return {
    name,
    hash,
    files: [
      { path: `${name}.syx`, data: bytes },
      {
        path: `${name}.md`,
        data: writePage({
          frontmatter: {
            kind: 'instrument',
            title,
            tags: [...(o.tags ?? ['circuit-tracks'])],
            added: o.taken,
            ...(o.source ? { source: linkTo(o.source) } : {}),
            engine: CIRCUIT_ENGINE,
            category: patch.category,
            genre: patch.genre,
            format: 'syx',
            attachment: `${base}.syx`,
            hash,
          },
          body: `${o.says}\n`,
        }),
      },
    ],
  };
}
