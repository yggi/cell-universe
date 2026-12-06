/**
 * The Circuit Tracks' parameters as its MIDI implementation lists them: what a remote control offers beyond the device's
 * front panel (decision 021). Every row is from Novation's Circuit Tracks Programmer's Reference Guide v3 (2022-10-19,
 * read, not run here): the synths' parameters pp. 3–8 (on the synth's channel), the drums' p. 11 (on the drums'
 * channel), the project's p. 12 (on channel 16). An NRPN is written `msb:lsb` as the guide writes it; its value is
 * 7 bits, sent as Data Entry's coarse half (CC 6), so a control's 0 … 1 is `lo` … `hi` there.
 *
 * Left out, and why, in each remote control's `leftOut`: the audio inputs' table (p. 10 names no channel for it), the
 * patch and project select (program changes, p. 10), and the patch's SysEx (pp. 13–14).
 */

import { messagesOf, type Parameter, type Section } from '../parameter-panel';

export type { Parameter, Section };

const cc = (name: string, n: number, lo: number, hi: number, def: number, values?: readonly string[]): Parameter => ({
  name,
  cc: n,
  lo,
  hi,
  default: def,
  ...(values ? { values } : {}),
});
const nrpn = (name: string, msb: number, lsb: number, lo: number, hi: number, def: number, values?: readonly string[]): Parameter => ({
  name,
  nrpn: [msb, lsb],
  lo,
  hi,
  default: def,
  ...(values ? { values } : {}),
});
const flag = (name: string, msb: number, lsb: number, off: number): Parameter => ({ name, nrpn: [msb, lsb], lo: off, hi: off + 1, default: off, toggle: true });

/** p. 8, the Filter Table. */
const DRIVE_TYPES = ['diode', 'valve', 'clipper', 'cross-over', 'rectifier', 'bit reducer', 'rate reducer'];
const FILTER_TYPES = ['low pass 12 dB', 'low pass 24 dB', 'band pass 6/6 dB', 'band pass 12/12 dB', 'high pass 12 dB', 'high pass 24 dB'];
/** p. 3: routing. */
const ROUTINGS = ['normal', 'osc 1 bypasses the filter', 'osc 1 + osc 2 bypass the filter'];
const FADES = ['fade in', 'fade out', 'gate in', 'gate out'];

/** A synth's patch (pp. 3–4), in the guide's sections; its mod matrix and macro assignments follow (pp. 4–8). */
export const SYNTH_SECTIONS: readonly Section[] = [
  {
    id: 'voice',
    label: 'Voice',
    parameters: [cc('Polyphony', 3, 0, 2, 2, ['mono', 'mono AG', 'poly']), cc('Portamento', 5, 0, 127, 0), cc('Pre-glide', 9, 52, 76, 64), cc('Octave', 13, 58, 69, 64)],
  },
  ...[1, 2].map((o): Section => ({
    id: `osc${o}`,
    label: `Oscillator ${o}`,
    parameters: [
      cc('Wave', o === 1 ? 19 : 29, 0, 29, 2),
      cc('Interpolate', o === 1 ? 20 : 30, 0, 127, 0),
      cc('PW index', o === 1 ? 21 : 31, 0, 127, 127),
      cc('V-sync', o === 1 ? 22 : 33, 0, 127, 0),
      cc('Density', o === 1 ? 24 : 35, 0, 127, 0),
      cc('Detune', o === 1 ? 25 : 36, 0, 127, 0),
      cc('Semitones', o === 1 ? 26 : 37, 0, 127, 64),
      cc('Cents', o === 1 ? 27 : 39, 0, 127, 64),
      cc('Bend range', o === 1 ? 28 : 40, 52, 76, 76),
    ],
  })),
  {
    id: 'mixer',
    label: 'Mixer',
    parameters: [
      cc('Osc 1', 51, 0, 127, 127),
      cc('Osc 2', 52, 0, 127, 0),
      cc('Ring mod', 54, 0, 127, 0),
      cc('Noise', 56, 0, 127, 0),
      cc('Pre FX', 58, 52, 82, 64),
      cc('Post FX', 59, 52, 82, 64),
    ],
  },
  {
    id: 'filter',
    label: 'Filter',
    parameters: [
      cc('Routing', 60, 0, 2, 0, ROUTINGS),
      cc('Drive', 63, 0, 127, 0),
      cc('Drive type', 65, 0, 6, 0, DRIVE_TYPES),
      cc('Type', 68, 0, 5, 1, FILTER_TYPES),
      cc('Frequency', 74, 0, 127, 127),
      cc('Tracking', 69, 0, 127, 127),
      cc('Resonance', 71, 0, 127, 0),
      cc('Q normalise', 78, 0, 127, 64),
      cc('Env 2 → freq', 79, 0, 127, 64),
    ],
  },
  {
    id: 'env1',
    label: 'Envelope 1 (amp)',
    parameters: [cc('Velocity', 108, 0, 127, 64), cc('Attack', 73, 0, 127, 2), cc('Decay', 75, 0, 127, 90), cc('Sustain', 70, 0, 127, 127), cc('Release', 72, 0, 127, 40)],
  },
  {
    id: 'env2',
    label: 'Envelope 2 (filter)',
    parameters: [
      nrpn('Velocity', 0, 0, 0, 127, 64),
      nrpn('Attack', 0, 1, 0, 127, 2),
      nrpn('Decay', 0, 2, 0, 127, 75),
      nrpn('Sustain', 0, 3, 0, 127, 35),
      nrpn('Release', 0, 4, 0, 127, 45),
    ],
  },
  {
    id: 'env3',
    label: 'Envelope 3',
    parameters: [
      nrpn('Delay', 0, 14, 0, 127, 0),
      nrpn('Attack', 0, 15, 0, 127, 10),
      nrpn('Decay', 0, 16, 0, 127, 70),
      nrpn('Sustain', 0, 17, 0, 127, 64),
      nrpn('Release', 0, 18, 0, 127, 40),
    ],
  },
  ...[1, 2].map((l): Section => {
    const at = l === 1 ? 70 : 79;
    const flags = l === 1 ? 12 : 22;
    return {
      id: `lfo${l}`,
      label: `LFO ${l}`,
      parameters: [
        nrpn('Waveform', 0, at, 0, 37, 0),
        nrpn('Phase', 0, at + 1, 0, 119, 0),
        nrpn('Slew', 0, at + 2, 0, 127, 0),
        nrpn('Delay', 0, at + 4, 0, 127, 0),
        nrpn('Delay sync', 0, at + 5, 0, 35, 0),
        nrpn('Rate', 0, at + 6, 0, 127, 68),
        nrpn('Rate sync', 0, at + 7, 0, 35, 0),
        flag('One shot', 0, 122, flags),
        flag('Key sync', 0, 122, flags + 2),
        flag('Common sync', 0, 122, flags + 4),
        flag('Delay trigger', 0, 122, flags + 6),
        nrpn('Fade mode', 0, 123, l === 1 ? 0 : 4, l === 1 ? 3 : 7, l === 1 ? 0 : 4, FADES),
      ],
    };
  }),
  {
    id: 'fx',
    label: 'Effects and EQ',
    parameters: [
      cc('Distortion', 91, 0, 127, 0),
      nrpn('Dist type', 1, 0, 0, 6, 0, DRIVE_TYPES),
      nrpn('Dist comp', 1, 1, 0, 127, 100),
      cc('Chorus', 93, 0, 127, 0),
      nrpn('Chorus type', 1, 24, 0, 1, 1, ['phaser', 'chorus']),
      nrpn('Chorus rate', 1, 25, 0, 127, 84),
      nrpn('Rate sync', 1, 26, 0, 35, 0),
      nrpn('Feedback', 1, 27, 0, 127, 74),
      nrpn('Mod depth', 1, 28, 0, 127, 64),
      nrpn('Chorus delay', 1, 29, 0, 127, 64),
      nrpn('EQ bass freq', 0, 104, 0, 127, 64),
      nrpn('EQ bass', 0, 105, 0, 127, 64),
      nrpn('EQ mid freq', 0, 106, 0, 127, 64),
      nrpn('EQ mid', 0, 107, 0, 127, 64),
      nrpn('EQ treble freq', 0, 108, 0, 127, 125),
      nrpn('EQ treble', 0, 109, 0, 127, 64),
    ],
  },
];

/**
 * A mod matrix slot's four (pp. 4–5): source 1 and 2 (0–12), depth, destination (0–17); slot 1 from NRPN 1:83, each next
 * five on (source 1, source 2, a gap, depth, destination), slot 10 wrapping to 2:0. Slot 12's depth is 2:12, not the
 * pattern's 2:13, and its destination 2:13: as the guide writes them.
 */
export function modSlot(slot: number): Parameter[] {
  const at = (k: number): readonly [number, number] => {
    const n = 1 * 128 + 83 + (slot - 1) * 5 + k;
    return [n >> 7, n & 0x7f];
  };
  const depth = slot === 12 ? ([2, 12] as const) : at(3);
  const dest = slot === 12 ? ([2, 13] as const) : at(4);
  return [nrpn('Source 1', ...at(0), 0, 12, 0), nrpn('Source 2', ...at(1), 0, 12, 0), nrpn('Depth', ...depth, 0, 127, 64), nrpn('Destination', ...dest, 0, 17, 0)];
}

/** A macro knob's four assignments, A–D (pp. 5–8): destination (0–70), start, end, depth; knob 1 from NRPN 3:0, sixteen each. */
export function macroAssignments(knob: number): Parameter[] {
  return ['A', 'B', 'C', 'D'].flatMap((slot, s) => {
    const base = (knob - 1) * 16 + s * 4;
    return [
      nrpn(`${slot} destination`, 3, base, 0, 70, 0),
      nrpn(`${slot} start`, 3, base + 1, 0, 127, 0),
      nrpn(`${slot} end`, 3, base + 2, 0, 127, 127),
      nrpn(`${slot} depth`, 3, base + 3, 0, 127, 64),
    ];
  });
}

/** Drum 1–4's (p. 11), on the drums' channel: patch select, level, pitch, decay, distortion, EQ, pan. */
const DRUM_CCS = [
  [8, 12, 14, 15, 16, 17, 77],
  [18, 23, 34, 40, 42, 43, 78],
  [44, 45, 46, 47, 48, 49, 79],
  [50, 53, 55, 57, 61, 76, 80],
] as const;
export const DRUM_SECTIONS: readonly Section[] = DRUM_CCS.map((n, d) => ({
  id: `drum${d + 1}`,
  label: `Drum ${d + 1}`,
  parameters: [
    cc('Patch', n[0], 0, 63, 0),
    cc('Level', n[1], 0, 127, 0),
    cc('Pitch', n[2], 0, 127, 64),
    cc('Decay', n[3], 0, 127, 0),
    cc('Distortion', n[4], 0, 127, 0),
    cc('EQ', n[5], 0, 127, 64),
    cc('Pan', n[6], 0, 127, 64),
  ],
}));

const SENDS = ['Synth 1', 'Synth 2', 'Drum 1', 'Drum 2', 'Drum 3', 'Drum 4'];
const DRUMS = ['drum 1', 'drum 2', 'drum 3', 'drum 4', 'off'];

/** The project's (p. 12), on channel 16. Synth 2's sidechain depth is NRPN 1:69 as the guide writes it (its others are 2:6x). */
export const PROJECT_SECTIONS: readonly Section[] = [
  {
    id: 'reverb',
    label: 'Reverb',
    parameters: [
      ...[88, 89, 90, 106, 109, 110].map((n, i) => cc(`${SENDS[i]} send`, n, 0, 127, 0)),
      nrpn('Type', 1, 18, 0, 5, 2, ['chamber', 'small room', 'large room', 'small hall', 'large hall', 'great hall']),
      nrpn('Decay', 1, 19, 0, 127, 64),
      nrpn('Damping', 1, 20, 0, 127, 64),
    ],
  },
  {
    id: 'delay',
    label: 'Delay',
    parameters: [
      ...[111, 112, 113, 114, 115, 116].map((n, i) => cc(`${SENDS[i]} send`, n, 0, 127, 0)),
      nrpn('Time', 1, 6, 0, 127, 64),
      nrpn('Time sync', 1, 7, 0, 35, 20),
      nrpn('Feedback', 1, 8, 0, 127, 64),
      nrpn('Width', 1, 9, 0, 127, 127),
      nrpn('L-R ratio', 1, 10, 0, 12, 4, ['1:1', '4:3', '3:4', '3:2', '2:3', '2:1', '1:2', '3:1', '1:3', '4:1', '1:4', '1:off', 'off:1']),
      nrpn('Slew', 1, 11, 0, 127, 5),
    ],
  },
  {
    id: 'master',
    label: 'Master filter',
    parameters: [cc('Frequency', 74, 0, 127, 64), cc('Resonance', 71, 0, 127, 30)],
  },
  {
    id: 'sidechain',
    label: 'Sidechain',
    parameters: [
      nrpn('Synth 1 source', 2, 55, 0, 4, 0, DRUMS),
      nrpn('Synth 1 attack', 2, 56, 0, 127, 0),
      nrpn('Synth 1 hold', 2, 57, 0, 127, 50),
      nrpn('Synth 1 decay', 2, 58, 0, 127, 70),
      nrpn('Synth 1 depth', 2, 59, 0, 127, 0),
      nrpn('Synth 2 source', 2, 65, 0, 4, 0, DRUMS),
      nrpn('Synth 2 attack', 2, 66, 0, 127, 0),
      nrpn('Synth 2 hold', 2, 67, 0, 127, 50),
      nrpn('Synth 2 decay', 2, 68, 0, 127, 70),
      nrpn('Synth 2 depth', 1, 69, 0, 127, 0),
    ],
  },
  {
    id: 'mix',
    label: 'Mixer',
    parameters: [cc('Synth 1 level', 12, 0, 127, 100), cc('Synth 2 level', 14, 0, 127, 100), cc('Synth 1 pan', 117, 0, 127, 64), cc('Synth 2 pan', 118, 0, 127, 64)],
  },
  { id: 'bypass', label: 'FX bypass', parameters: [{ name: 'FX bypass', nrpn: [1, 21], lo: 0, hi: 1, default: 0, toggle: true }] },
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

/**
 * A patch's 340 bytes as the messages that would set what a remote control shows of it (on its synth's channel): every
 * section's parameters with a place in the patch, the twelve mod slots, the macros' assignments and their positions
 * (CC 80–87). A panel takes them in, and nothing is sent.
 */
export function patchMessages(body: Uint8Array, channel: number): number[][] {
  const out: number[][] = [];
  const take = (p: Parameter, at: number | undefined) => at !== undefined && at < body.length && out.push(...messagesOf(p, body[at]!, channel));
  for (const section of SYNTH_SECTIONS) for (const p of section.parameters) take(p, PATCH_AT[section.id]?.[p.name]);
  for (let slot = 1; slot <= 12; slot++) modSlot(slot).forEach((p, k) => take(p, modSlotAt(slot) + k));
  for (let knob = 1; knob <= 8; knob++) {
    take({ name: 'position', cc: 79 + knob, lo: 0, hi: 127, default: 0 }, macroAt(knob));
    macroAssignments(knob).forEach((p, k) => take(p, macroAt(knob) + 1 + k));
  }
  return out;
}
