// The EP-133 K.O. II's jacks (decision 053), as TE's guide names them: its hardware overview, 1.1 and 1.2, and what's new
// in OS 2.0.1 and 2.5 (teenage.engineering/guides/ep-133); read in docs, not yet seen on hardware. Whether sync and MIDI
// are one jack each way or shared is not stated, nor how many channels its USB audio carries.
import { inp, jack, outp, type Jack } from '../jacks';

const OVERVIEW = "TE's EP-133 guide, hardware overview";

export const EP_133_JACKS: readonly Jack[] = [
  jack(
    'usb',
    'USB',
    'USB-C',
    [inp('midi'), outp('midi'), inp('audio'), outp('audio')],
    `${OVERVIEW}: "work as a midi device with clock and transport", samples "to and from your EP"; what's new, os 2.5: "USB audio with any class compliant USB audio host … send audio in and out"`,
    { usb: true },
  ),
  jack('input', 'Input', '3.5 mm stereo', [inp('audio', 2)], `${OVERVIEW}, 1.1: "use the 3.5 mm stereo input to connect external instruments"`),
  jack('output', 'Output', '3.5 mm stereo', [outp('audio', 2)], `${OVERVIEW}, 1.1: "a stereo 3.5 mm cable to your sound system, mixer/soundcard or headphones"`),
  jack('sync-in', 'Sync in', '3.5 mm', [inp('clock')], `${OVERVIEW}, 1.2: "sync in and out"`),
  jack('sync-out', 'Sync out', '3.5 mm', [outp('clock')], `${OVERVIEW}, 1.2: "sync in and out"`),
  jack('midi-in', 'MIDI in', '3.5 mm TRS', [inp('midi')], `${OVERVIEW}: "use midi-in and out"; what's new, os 2.5: "over TRS MIDI"`),
  jack('midi-out', 'MIDI out', '3.5 mm TRS', [outp('midi')], `${OVERVIEW}: "use midi-in and out"; what's new, os 2.0.1: "TRS MIDI OUT"`),
];
