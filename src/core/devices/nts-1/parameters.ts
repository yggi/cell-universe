/**
 * The NTS-1 digital kit mkII's controls as Korg documents them (cell-universe#107): every CC its MIDI implementation lists
 * as both transmitted and recognised, each section a logue engine's or the voice's, the coarse half (MSB) alone, the
 * fine half (LSB) left as the unit takes it ("assumed 0"). A type's choices are numbered as received (*5-1 … *5-8),
 * each from its value up. Korg documents no default for any, so a knob starts centred and a type at its first, not at
 * what the unit holds [read: KORG NTS-1 mkII digital kit MIDI Implementation, Version 1.00 (2024.03.18), 1-1 and 2-1,
 * cdn.korg.com, 2026-12-08]. Every one is recognised only with the global parameter "MIDI RX/short messages" on, its
 * default [read: Owner's Manual E2, its global parameters, 2026-12-08]. Pure.
 */
import type { Parameter, Section } from '../parameter-panel';
import type { DeviceParameter } from '../state';

export const NTS_1_MIDI = 'KORG NTS-1 mkII digital kit MIDI Implementation 1.00 (2024.03.18)';
export const NTS_1_MANUAL = "NTS-1 digital kit mkII Owner's Manual E2";

/** Its one part: the channel set in its global parameters, 1 by default (16 to choose from). */
export const NTS_1_PART = { id: 'nts-1', label: 'NTS-1', channel: 1, channels: [1, 16] as const, seen: `${NTS_1_MANUAL}: global parameter "MIDI Channel", 1ch by default` };

/** A type's choices, each from the value Korg's receive table starts it at. */
interface Choices {
  readonly names: readonly string[];
  readonly from: readonly number[];
  readonly note: string;
}

const choices = (note: string, names: string, from: readonly number[]): Choices => ({ names: names.split(', '), from, note });

/** The types, as the receive table's notes give them. */
export const NTS_1_TYPES = {
  eg: choices('*5-1', 'ADSR, AHR, AR, AR LOOP, OPEN', [0, 25, 50, 75, 100]),
  filter: choices('*5-2', 'LP2, LP4, BP2, BP4, HP2, HP4, OFF', [0, 18, 36, 54, 72, 90, 108]),
  osc: choices('*5-3', 'OFF, SAW, TRI, SQR, VPM, NOISE, WAVES', [0, 18, 36, 54, 72, 90, 107]),
  mod: choices('*5-4', 'OFF, CHORUS, ENSEMBLE, PHASER, FLANGER, SOFT CLIP, HARD CLIP, SINE FOLD, FUZZ', [0, 14, 28, 42, 56, 70, 84, 98, 112]),
  // 13 values for what Korg lists as 12 names: its last, "TAPE BPM DOUBLING", read as two, TAPE BPM and DOUBLING
  delay: choices(
    '*5-5',
    'OFF, STEREO, MONO, PING PONG, HIGHPASS, TAPE, ONE, STEREO BPM, MONO BPM, PING PONG BPM, HIGH BPM, TAPE BPM, DOUBLING',
    [0, 9, 18, 27, 36, 45, 54, 63, 72, 81, 90, 99, 108],
  ),
  reverb: choices('*5-6', 'OFF, HALL, SMOOTH, ARENA, PLATE, ROOM, EARLY, SPACE, RISER, SUBMARINE, HORROR', [0, 11, 22, 33, 44, 55, 66, 77, 88, 99, 110]),
  arpPattern: choices('*5-7', 'UP, DOWN, UP-DOWN, DOWN-UP, CONV, DIV, CONV-DIV, DIV-CONV, RAND, STOCH', [0, 12, 24, 36, 48, 60, 72, 84, 96, 108]),
  arpIntervals: choices('*5-8', 'OCT, MAJ, SUS, AUG, MIN, DIM', [0, 21, 42, 63, 84, 105]),
} as const;

/** A knob of 0–127, centred, Korg giving no default. */
const knob = (name: string, cc: number): Parameter => ({ name, cc, lo: 0, hi: 127, default: 64 });
/** A type: a knob over 0–127 whose value falls in one choice's span; it starts at its first. */
const type = (name: string, cc: number): Parameter => ({ name, cc, lo: 0, hi: 127, default: 0 });

/** Its sections, by engine: the CC table of 1-1 and 2-1, MSB numbers. */
export const NTS_1_SECTIONS: readonly Section[] = [
  {
    id: 'osc',
    label: 'Oscillator',
    parameters: [type('OSC TYPE', 53), knob('OSC A', 54), knob('OSC B', 55), knob('OSC LFO RATE', 24), knob('OSC LFO DEPTH', 26)],
  },
  {
    id: 'filter',
    label: 'Filter',
    parameters: [type('FILTER TYPE', 42), knob('CUTOFF', 43), knob('RESONANCE', 44), knob('SWEEP DEPTH', 45), knob('SWEEP RATE', 46)],
  },
  {
    id: 'eg',
    label: 'Envelope',
    parameters: [type('EG TYPE', 14), knob('ATTACK', 16), knob('RELEASE', 19), knob('TREMOLO DEPTH', 20), knob('TREMOLO RATE', 21)],
  },
  { id: 'mod', label: 'Mod FX', parameters: [type('MOD TYPE', 88), knob('MOD A', 28), knob('MOD B', 29)] },
  { id: 'delay', label: 'Delay', parameters: [type('DELAY TYPE', 89), knob('DELAY A', 30), knob('DELAY B', 31), knob('DELAY MIX', 33)] },
  { id: 'reverb', label: 'Reverb', parameters: [type('REVERB TYPE', 90), knob('REVERB A', 34), knob('REVERB B', 35), knob('REVERB MIX', 36)] },
  { id: 'arp', label: 'Arpeggiator', parameters: [type('ARP PATTERN', 117), type('ARP INTERVALS', 118), knob('ARP LENGTH', 119)] },
  { id: 'master', label: 'Master', parameters: [{ name: 'MASTER VOLUME', cc: 7, lo: 0, hi: 127, default: 100 }] },
];

/** Each type's choices by its CC. */
const TYPE_OF: Readonly<Record<number, Choices>> = {
  14: NTS_1_TYPES.eg,
  42: NTS_1_TYPES.filter,
  53: NTS_1_TYPES.osc,
  88: NTS_1_TYPES.mod,
  89: NTS_1_TYPES.delay,
  90: NTS_1_TYPES.reverb,
  117: NTS_1_TYPES.arpPattern,
  118: NTS_1_TYPES.arpIntervals,
};

const idOf = (section: string, name: string) =>
  `${section}.${name
    .toLowerCase()
    .replace(/^(osc|filter|eg|mod|delay|reverb|arp) /, '')
    .replace(/[^a-z0-9]+/g, '-')}`;

/** Its parameters (decision 074): each sets the sound of the program playing, by its CC on its part's channel. */
export const NTS_1_PARAMETERS: readonly DeviceParameter[] = NTS_1_SECTIONS.flatMap((s) =>
  s.parameters.map((p): DeviceParameter => {
    const t = TYPE_OF[p.cc!];
    return {
      id: idOf(s.id, p.name),
      name: `${s.label} · ${p.name}`,
      aspect: 'sound',
      domain: t ? { kind: 'choice', choices: t.names.map((label, i) => ({ from: t.from[i]!, label })) } : { kind: 'range', lo: 0, hi: 127 },
      address: { kind: 'cc', part: NTS_1_PART.id, number: p.cc! },
      seen: `${NTS_1_MIDI}, 2-1: CC ${p.cc}${t ? `, its values ${t.note}` : ''}`,
    };
  }),
);
