/**
 * The NTS-1 mkII's clock (decision 080), as Korg's MIDI Implementation 1.00 and Owner's Manual E2 say: read in docs
 * (2026-12-09), not yet seen on hardware.
 * - MIDI implementation, 1-2 and 2-2: it transmits Timing Clock, Start and Stop, and recognises Timing Clock, Start,
 *   Continue and Stop "when the 'Clock' is set to '1' (Auto)".
 * - Manual, global parameters: "MIDI Clock Source", internal (0) or auto (1, the default): "synchronizes to the external
 *   clock when there is external clock input from the USB or MIDI IN jack"; USB wins when both bring one; "If a cable is
 *   connected to the SYNC IN jack, the unit synchronizes to the SYNC IN input, regardless of the clock settings".
 * - Manual: "Tempo Range", narrow 56.0–240.0 (default) or wide 10.0–600.0; the range it follows is taken as the one set.
 * - Manual: "SYNC IN/OUT Unit", 1 pulse = 2 steps (default) or 1 step; what a step is in quarter notes is not stated, so
 *   its pulses' rate is not known and a setup's check says so.
 * Not stated: whether it passes on the clock it follows (taken as not), and whether its MIDI route, set to USB only,
 * silences its MIDI Out's clock too (the manual says "both kinds are transmitted from these two jacks", of messages).
 */
import type { DeviceClock } from '../clock';
import type { DeviceParameter } from '../state';

const MANUAL = "Korg's NTS-1 digital kit mkII Owner's Manual E2, global parameters";
const MIDI = 'Korg NTS-1 mkII MIDI Implementation 1.00';

export const NTS_1_CLOCK_PARAMETERS: readonly DeviceParameter[] = [
  {
    id: 'clock-source',
    name: 'MIDI Clock Source',
    aspect: 'flow',
    domain: {
      kind: 'choice',
      choices: [
        { from: 0, label: 'internal' },
        { from: 1, label: 'auto' },
      ],
    },
    address: { kind: 'menu', where: 'global parameters, TYPE knob: MIDI Clock Source' },
    initial: 1,
    seen: `${MANUAL}: "0: Internal", "1*: Auto"`,
  },
  {
    id: 'sync-unit',
    name: 'SYNC IN/OUT Unit',
    aspect: 'flow',
    domain: {
      kind: 'choice',
      choices: [
        { from: 0, label: '1 pulse = 2 steps' },
        { from: 1, label: '1 pulse = 1 step' },
      ],
    },
    address: { kind: 'menu', where: 'global parameters, TYPE knob: SYNC IN/OUT Unit' },
    initial: 0,
    seen: `${MANUAL}: "0*: 1 pulse = 2 steps", "1: 1 pulse = 1 step"`,
  },
];

export const NTS_1_CLOCK: DeviceClock = {
  takes: { jacks: ['usb', 'midi-in'], when: { parameter: 'clock-source', on: [1, 1] }, range: [56, 240], seen: `${MIDI}, 2-2 (*6); ${MANUAL}, MIDI Clock Source, Tempo Range` },
  sends: { jacks: ['usb', 'midi-out'], passes: false, seen: `${MIDI}, 1-2: Timing Clock, Start, Stop; the manual says nothing of passing on a clock it follows` },
  // a step's length in quarter notes is not stated, so no rate is known
  pulses: [
    { jack: 'sync-in', rate: { parameter: 'sync-unit', ppqn: {} }, seen: `${MANUAL}: SYNC IN/OUT Unit, a pulse is 1 or 2 arpeggiator steps` },
    { jack: 'sync-out', rate: { parameter: 'sync-unit', ppqn: {} }, seen: `${MANUAL}: SYNC IN/OUT Unit, a pulse is 1 or 2 arpeggiator steps` },
  ],
  runs: { follows: true, seen: `${MIDI}, 2-2: Start, Continue and Stop recognised with the clock source on Auto` },
};
