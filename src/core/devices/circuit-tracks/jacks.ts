// The Circuit Tracks' jacks (decision 053), as Novation's Circuit Tracks User Guide (2020) names them on its rear panel,
// p. 19, and its MIDI Thru's two modes, p. 107: read in docs, not yet seen on hardware.
import type { Mix } from '../flows';
import { inp, jack, outp, streamKey, type Jack, type Through } from '../jacks';

const GUIDE = "Novation's Circuit Tracks User Guide (2020), p. 19";

export const CIRCUIT_TRACKS_JACKS: readonly Jack[] = [
  jack('usb', 'USB', 'USB-C', [inp('midi'), outp('midi')], `${GUIDE}: "The port is MIDI class compliant … Circuit Tracks' USB port does not carry audio."`, { usb: true }),
  jack('midi-in', 'MIDI In', '5-pin DIN', [inp('midi')], `${GUIDE}: "standard set of three MIDI connectors on 5-pin DIN sockets"`),
  jack('midi-out', 'MIDI Out', '5-pin DIN', [outp('midi')], GUIDE),
  {
    id: 'midi-thru',
    label: 'MIDI Thru',
    connector: '5-pin DIN',
    modes: [
      {
        id: 'thru',
        label: 'Thru',
        streams: [outp('midi')],
        through: [{ from: streamKey('midi-in', inp('midi')), to: streamKey('midi-thru', outp('midi')), seen: 'p. 107: "act as a regular MIDI Thru port (this is the default)"' }],
      },
      { id: 'duplicate', label: 'Duplicate', streams: [outp('midi')] },
    ],
    seen: `${GUIDE}; p. 107: "duplicate the output of the MIDI Out port", chosen in Advanced Setup View`,
  },
  jack(
    'inputs',
    'Inputs 1 and 2',
    '¼″ TS ×2, unbalanced',
    [{ ...inp('audio', 2), names: ['1', '2'] }],
    `${GUIDE}: "two external audio inputs: line level signals … mixed with the internally-generated sounds"`,
  ),
  jack('outputs', 'Outputs L/Mono and R', '¼″ TS ×2', [outp('audio', 2)], `${GUIDE}: "main audio outputs on two ¼" TS jack sockets"`),
  jack('headphones', 'Headphones', 'stereo jack', [outp('audio', 2)], `${GUIDE}: "connect a pair of stereo headphones here"`),
  jack('sync', 'Sync', '3.5 mm TRS', [outp('clock')], `${GUIDE}: "a clock signal of 5 V amplitude … two pulses per quarter note" by default`),
  jack('microsd', 'microSD', 'microSD card', [inp('storage'), outp('storage')], `${GUIDE}: "save or import Packs of Projects"`),
];

/** What its inputs reach: its mix, so its outputs and its headphones (p. 19); its MIDI Thru's, in its mode. */
export const CIRCUIT_TRACKS_THROUGH: readonly Through[] = ['outputs', 'headphones'].map((to) => ({
  from: streamKey('inputs', inp('audio')),
  to: streamKey(to, outp('audio')),
  seen: `${GUIDE}: Inputs 1 and 2 "can be mixed with the internally-generated sounds"`,
}));

/**
 * Its mix (decision 141): "an eight-channel mixer to let you adjust the volume of each track relative to the others",
 * each panned "anywhere in the stereo image", its MIDI tracks' levels those of Inputs 1 and 2 (User Guide v3, "Mixer",
 * pp. 88-89); to its outputs and headphones (p. 19). Its synths' and drums' level and pan by the controls its driver
 * names (Programmer's Reference Guide v3, pp. 11-12); the inputs' level and pan (CC 13, 15, 31-36) are left out of its
 * remote control, the guide naming no channel for them. Read, not run.
 */
const SOUND = (part: string, level: string, pan: string) => ({ level: { part, name: level }, pan: { part, name: pan } });
export const CIRCUIT_TRACKS_MIX: Mix = {
  tracks: [
    { label: 'Synth 1', voice: 'synth1', ...SOUND('Project', 'Mixer · Synth 1 level', 'Mixer · Synth 1 pan') },
    { label: 'Synth 2', voice: 'synth2', ...SOUND('Project', 'Mixer · Synth 2 level', 'Mixer · Synth 2 pan') },
    { label: 'MIDI 1 (Input 1)', stream: streamKey('inputs', inp('audio')), channel: 0 },
    { label: 'MIDI 2 (Input 2)', stream: streamKey('inputs', inp('audio')), channel: 1 },
    ...[1, 2, 3, 4].map((n) => ({ label: `Drum ${n}`, voice: 'drums', ...SOUND('Drums', `Drum ${n} · Level`, `Drum ${n} · Pan`) })),
  ],
  to: ['outputs', 'headphones'].map((j) => streamKey(j, outp('audio'))),
  seen: 'Novation\'s Circuit Tracks User Guide v3, "Mixer", pp. 88-89: eight tracks, each its level and pan; read, not run',
};
