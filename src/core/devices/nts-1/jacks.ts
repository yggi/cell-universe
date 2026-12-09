// The NTS-1 digital kit mkII's jacks (decision 053), as Korg's Owner's Manual E2 names them: its rear panel (p. 13),
// its MIDI connections (p. 9-10), its global parameters (p. 27-28) and its specifications (p. 30); read in docs, not
// yet seen on hardware (Korg's specifications page, korg.com/us/products/synthesizers/nts_1_mk2/specifications.php,
// read 2026-12-09, says the same). Its USB carries MIDI only: the manual names no USB audio (read 2026-12-09), so none
// is declared.
import { inp, jack, outp, streamKey, type Jack, type Through } from '../jacks';

const MANUAL = "Korg's NTS-1 digital kit mkII Owner's Manual E2";

export const NTS_1_JACKS: readonly Jack[] = [
  jack(
    'usb',
    'USB',
    'USB Type-C',
    [inp('midi'), outp('midi')],
    `${MANUAL}, specifications: "USB Type-C port"; MIDI in its connections ("Using MIDI data via the USB port"), no USB audio named`,
    { usb: true },
  ),
  jack('midi-in', 'MIDI In', '3.5 mm TRS (type A)', [inp('midi')], `${MANUAL}, p. 9-10: "MIDI IN jack … (3.5 mm TRS mini phone jack)", "use only a TRS MIDI A cable"`),
  jack('midi-out', 'MIDI Out', '3.5 mm TRS (type A)', [outp('midi')], `${MANUAL}, p. 9-10: "MIDI OUT jack … (3.5 mm TRS mini phone jack)", "use only a TRS MIDI A cable"`),
  jack(
    'audio-in',
    'Audio In',
    '3.5 mm stereo',
    [inp('audio', 2)],
    `${MANUAL}, specifications: "AUDIO IN jack (3.5 mm stereo mini-phone jack)"; a global parameter, Monaural, sets it stereo (0) or monaural (1)`,
  ),
  jack(
    'audio-out',
    'Audio Out (headphones)',
    '3.5 mm stereo',
    [outp('audio', 2)],
    `${MANUAL}, p. 13: "(Headphones jack)/AUDIO OUT jack … a speaker or a pair of headphones (stereo mini plug)"; its built-in speaker is silent while a plug is in`,
  ),
  jack(
    'sync-in',
    'Sync In',
    '3.5 mm TRS',
    [inp('clock')],
    `${MANUAL}, specifications: "SYNC IN jack (3.5 mm stereo TRS mini-phone jack, maximum input level: 20 V)"; its polarity is a global parameter`,
  ),
  jack(
    'sync-out',
    'Sync Out',
    '3.5 mm TRS',
    [outp('clock')],
    `${MANUAL}, p. 13: "A 15 ms pulse at 3.3 V is output at the beginning of each step"; its specifications say an output level of 5 V, the two not reconciled; its polarity is a global parameter`,
  ),
];

/**
 * What its audio in reaches: its audio out, through its effects, at the point its "Input route" global parameter names
 * (before the modulation effect, by default, to after the master; p. 27): so always, the route only choosing how much of
 * the chain it passes. Read in the manual's text; its block diagram (p. 14) is a picture, not read.
 */
export const NTS_1_THROUGH: readonly Through[] = [
  {
    from: streamKey('audio-in', inp('audio')),
    to: streamKey('audio-out', outp('audio')),
    seen: `${MANUAL}, global parameters: "Input route" sets the routing for AUDIO IN, 0 OSC mod to 7 after master (3, before mod, by default); not heard on hardware`,
  },
];
