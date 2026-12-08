/**
 * The L6max's mixer as it stands, followed (decision 055): its state can't be read, since Zoom documents no request it
 * answers and the editor's own dump holds its settings, not its faders, so each control is known from when it is first
 * heard moving. The mixer sends "Control change output when operating the mixer" and a program change when a scene is
 * switched [read: Zoom's MIDI chart in the L6max operation manual, and "MIDI capabilities of the LiveTrak L6",
 * zoomcorp.com, 2026-12-06]. Its default CC numbers are midi.guide's (`Zoom/LiveTrak L6max.csv`, pencilresearch/midi,
 * contributed by benjaminfox, CC BY-SA 4.0, read 2026-12-06), the same as the CC map in the dump Zoom's L6 Editor was
 * recorded reading from an L6max (philmillman/zoom-l6-companion `editor-captures.json`, `maxA-connect`, @ d97fb14); the
 * person may map them otherwise in L6 Editor. What is sent to it, a control set, a preset or a scene, is built here and
 * asked first in the app (decision 056).
 */
import type { NamedControl } from '../../midi/controls';
import type { ControlPart } from '../remote-control';
import type { YamlValue } from '../../format/yaml';
import type { MixerSpec } from '../mixer';

/** What a control of a channel's strip sets. */
export type StripParam = 'level' | 'pan' | 'mute' | 'eq-hi' | 'eq-mid-freq' | 'eq-mid' | 'eq-lo' | 'aux-1' | 'aux-2' | 'efx' | 'sub-mix';

export interface MixerControl {
  readonly id: string;
  readonly name: string;
  /** The channel strip it belongs to, 1–8; none for the mixer's own. */
  readonly strip?: number;
  readonly param: StripParam | 'mono' | 'usb-1-2' | 'usb-3-4' | 'efx-type' | 'compressor';
  readonly cc: number;
  /** A switch: off below 64, on from it (inferred: midi.guide gives every row 0–127). */
  readonly toggle?: boolean;
}

const STRIP: readonly { readonly param: StripParam; readonly name: string; readonly ccs: readonly number[]; readonly toggle?: boolean }[] = [
  { param: 'eq-hi', name: 'EQ HI LEVEL', ccs: [1, 2, 3, 4, 5, 6, 7, 8] },
  { param: 'eq-mid-freq', name: 'EQ MID FREQ', ccs: [11, 12, 13, 14, 15, 16, 17, 18] },
  { param: 'eq-mid', name: 'EQ MID LEVEL', ccs: [21, 22, 23, 24, 25, 26, 27, 28] },
  { param: 'eq-lo', name: 'EQ LO LEVEL', ccs: [33, 34, 35, 36, 37, 38, 39, 40] },
  { param: 'sub-mix', name: 'SUB MIX SEND', ccs: [41, 42, 43, 44, 45, 46, 47, 48] },
  { param: 'aux-1', name: 'AUX1 SEND', ccs: [49, 50, 51, 52, 53, 54, 55, 56] },
  { param: 'aux-2', name: 'AUX2 SEND', ccs: [57, 58, 59, 60, 61, 62, 63, 64] },
  { param: 'efx', name: 'EFX SEND', ccs: [65, 66, 67, 68, 69, 70, 71, 72] },
  { param: 'pan', name: 'PAN', ccs: [73, 74, 75, 76, 77, 78, 79, 80] },
  { param: 'level', name: 'LEVEL', ccs: [81, 82, 83, 84, 85, 86, 87, 88] },
  { param: 'mute', name: 'MUTE', ccs: [93, 94, 95, 102, 103, 104, 105, 106], toggle: true },
];

/** The L6max's controls by their default CC numbers. */
export const L6MAX_CONTROLS: readonly MixerControl[] = [
  ...STRIP.flatMap((p) =>
    p.ccs.map((cc, i) => ({ id: `${p.param}-${i + 1}`, name: `${p.name} CH ${i + 1}`, strip: i + 1, param: p.param, cc, ...(p.toggle ? { toggle: true } : {}) })),
  ),
  { id: 'mono-5', name: 'MONO x2 CH 5', strip: 5, param: 'mono', cc: 109, toggle: true },
  { id: 'mono-6', name: 'MONO x2 CH 6', strip: 6, param: 'mono', cc: 110, toggle: true },
  { id: 'usb-1-2', name: 'USB 1/2', strip: 7, param: 'usb-1-2', cc: 113, toggle: true },
  { id: 'usb-3-4', name: 'USB 3/4', strip: 8, param: 'usb-3-4', cc: 114, toggle: true },
  { id: 'efx-type', name: 'EFX TYPE', param: 'efx-type', cc: 117 },
  { id: 'compressor', name: 'COMPRESSOR', param: 'compressor', cc: 119, toggle: true },
];

/** EFX TYPE's values, by midi.guide's usage: each type's lowest value. */
export const L6MAX_EFFECTS: readonly { readonly from: number; readonly name: string }[] = [
  { from: 0, name: 'AI Noise Reduction' },
  { from: 21, name: 'Hall' },
  { from: 43, name: 'Room' },
  { from: 64, name: 'Spring' },
  { from: 85, name: 'Delay' },
  { from: 107, name: 'Echo' },
];
export const effectOf = (value: number): string => [...L6MAX_EFFECTS].reverse().find((e) => value >= e.from)?.name ?? '';

/** The mixer as a part on one MIDI channel, set in L6 Editor: 1 until said otherwise (decision 055). */
export const L6MAX_MIXER: ControlPart = {
  id: 'mixer',
  label: 'Mixer',
  channel: 1,
  channels: [1, 16],
  seen: 'the MIDI channel ZOOM L6 Editor sets; its default not stated, 1 assumed (decision 055)',
};

/** The controls as the MIDI log names them (decision 027), on the channel set in L6 Editor. */
export const mixerControls = (channel: number): NamedControl[] => [
  ...L6MAX_CONTROLS.map((c): NamedControl => ({ name: c.name, part: c.strip ? `CH ${c.strip}` : 'Mixer', channel, kind: 'cc', number: c.cc, source: 'driver' })),
  // a scene switched on it, or recalled here: its program change, A from 0
  { name: 'SCENE', part: 'Mixer', channel, kind: 'program', source: 'driver', values: ['A', 'B', 'C', 'D'] },
];

/** What is known of the mixer: each control's value since it was heard, and the scene last switched to (0 is A). */
export interface MixerState {
  readonly values: Readonly<Record<string, number>>;
  readonly scene?: number;
}

export const UNHEARD: MixerState = { values: {} };

const BY_CC = new Map(L6MAX_CONTROLS.map((c) => [c.cc, c]));

/**
 * The state after a message from the mixer's control port: a control change of one of its controls sets it; a program
 * change, a scene switched, sets every control anew, so nothing is known again until heard; anything else leaves it.
 */
export function followMixer(state: MixerState, data: ArrayLike<number>, channel: number): MixerState {
  const status = data[0] ?? 0;
  if ((status & 0x0f) !== channel - 1) return state;
  if ((status & 0xf0) === 0xb0 && data.length >= 3) {
    const c = BY_CC.get(data[1]!);
    return c ? { ...state, values: { ...state.values, [c.id]: data[2]! } } : state;
  }
  if ((status & 0xf0) === 0xc0 && data.length >= 2) return { values: {}, scene: data[1]! };
  return state;
}

/** A control change that sets a control, on the mixer's channel. */
export const setMessage = (c: MixerControl, value: number, channel: number): number[] => [0xb0 | (channel - 1), c.cc, Math.max(0, Math.min(127, Math.round(value)))];

const BY_ID = new Map(L6MAX_CONTROLS.map((c) => [c.id, c]));
export const controlById = (id: string): MixerControl | undefined => BY_ID.get(id);

/** The messages that set the values given, in the map's order; ids it doesn't know are passed by. */
export function setMessages(values: Readonly<Record<string, number>>, channel: number): number[][] {
  return L6MAX_CONTROLS.filter((c) => values[c.id] !== undefined).map((c) => setMessage(c, values[c.id]!, channel));
}

/** What sending the values would do to what is known: the controls heard before (their values, the way back) and those never heard (no way back). */
export function overwrites(state: MixerState, values: Readonly<Record<string, number>>): { readonly back: Readonly<Record<string, number>>; readonly unheard: readonly string[] } {
  const back: Record<string, number> = {};
  const unheard: string[] = [];
  for (const id of Object.keys(values)) {
    if (!BY_ID.has(id)) continue;
    if (state.values[id] === undefined) unheard.push(id);
    else back[id] = state.values[id]!;
  }
  return { back, unheard };
}

/** The state once the values were sent: each now known as sent. */
export const sent = (state: MixerState, values: Readonly<Record<string, number>>): MixerState => ({
  ...state,
  values: { ...state.values, ...Object.fromEntries(Object.entries(values).filter(([id]) => BY_ID.has(id))) },
});

/** The parts a preset may hold, chosen when it is saved: a channel's strip, or the mixer's own (effect, compressor). */
export type MixerPart = `ch-${number}` | 'mixer';
export const partOf = (c: MixerControl): MixerPart => (c.strip ? `ch-${c.strip}` : 'mixer');

/** The engine a mixer preset's page names: the processor its values set. */
export const L6MAX_ENGINE = 'livetrak-l6max';

/** A preset's values from its page's `parameters`: each a control of the map, an integer 0–127; anything else passed by. */
export function presetValues(meta: Readonly<Record<string, unknown>>): Record<string, number> {
  const given = meta.parameters;
  if (!given || typeof given !== 'object' || Array.isArray(given)) return {};
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(given as Record<string, unknown>)) if (BY_ID.has(id) && typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 127) out[id] = v;
  return out;
}

/** The values of the parts chosen, of those heard: what a preset saved now holds. */
export function presetOf(state: MixerState, parts: readonly MixerPart[]): Record<string, number> {
  return Object.fromEntries(L6MAX_CONTROLS.filter((c) => parts.includes(partOf(c)) && state.values[c.id] !== undefined).map((c) => [c.id, state.values[c.id]!]));
}

/** A preset's page: a processor of audio, the mixer, its values by control id (decision 056). */
export function presetFrontmatter(title: string, added: string, values: Readonly<Record<string, number>>, device?: string): { [key: string]: YamlValue } {
  return {
    kind: 'processor',
    title,
    tags: ['mixer-preset'],
    added,
    engine: L6MAX_ENGINE,
    stream: 'audio',
    ...(device ? { source: `[[${device}]]` } : {}),
    parameters: Object.fromEntries(L6MAX_CONTROLS.filter((c) => values[c.id] !== undefined).map((c) => [c.id, values[c.id]!])),
  };
}

/**
 * Its scenes as Program Change numbers: A to C 0–2 by its MIDI chart; D the next, 3, as a third party sends it
 * (philmillman/zoom-l6-companion), not stated by Zoom, and seen recalling D on the owner's unit (2026-12-07, cell-universe#109).
 */
export const L6MAX_SCENES: readonly { readonly label: string; readonly program: number; readonly stated: boolean; readonly seen?: string }[] = [
  { label: 'A', program: 0, stated: true },
  { label: 'B', program: 1, stated: true },
  { label: 'C', program: 2, stated: true },
  { label: 'D', program: 3, stated: false, seen: 'seen recalling D on the owner’s unit, 2026-12-07' },
];
export const recallMessage = (program: number, channel: number): number[] => [0xc0 | (channel - 1), program];

/**
 * The L6max's mixer as a probe sees it (decision 099): its eight strips, each heard on the USB track of its input jack
 * (`liveTrakTracks`), its level, mute and three sends by the default CC map; its scenes recalled by program change. Its
 * master, its sends' masters, its monitor, its GAIN and its sends' pre or post are reached on the unit alone. The values'
 * curve in dB is undocumented: `hear` (100) and `probe` (90) are chosen to be heard well under full scale, and its EQ
 * centred at 64, as its pans are [read: the map, as above; EQ centred at 64 inferred].
 */
export const L6MAX_MIXER_SPEC: MixerSpec = {
  part: L6MAX_MIXER.id,
  strips: Array.from({ length: 8 }, (_, i) => {
    const n = i + 1;
    return { n, label: `CH ${n}`, jack: `input-${n}`, level: `level-${n}`, mute: `mute-${n}`, sends: { 'aux-1': `aux-1-${n}`, 'aux-2': `aux-2-${n}`, 'sub-mix': `sub-mix-${n}` } };
  }),
  sends: [
    { id: 'aux-1', label: 'AUX 1', jack: 'aux-1' },
    { id: 'aux-2', label: 'AUX 2', jack: 'aux-2' },
    { id: 'sub-mix', label: 'SUB MIX', jack: 'sub-out' },
  ],
  // the CC curve of a level and a send is not documented: 100 taken as about unity (a fader's mark), 64 as well under it,
  // decision 098's −20 dB at most until a send's level is measured on the unit (cell-universe#60)
  off: 0,
  hear: 100,
  probe: 64,
  neutral: Object.fromEntries(
    L6MAX_CONTROLS.flatMap((c) =>
      c.param === 'eq-hi' || c.param === 'eq-mid' || c.param === 'eq-lo' || c.param === 'pan' ? [[c.id, 64]] : c.param === 'mute' || c.param === 'efx' ? [[c.id, 0]] : [],
    ),
  ),
  messages: (values, channel) => setMessages(values, channel),
  recall: (scene, channel) => recallMessage(scene, channel),
  scenes: ['A', 'B', 'C', 'D'],
  seen: "midi.guide's default CC map, the same as L6 Editor's recorded dump (decision 055); its channels on USB by its manual (decision 088)",
};
