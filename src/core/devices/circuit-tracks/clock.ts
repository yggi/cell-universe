/**
 * The Circuit Tracks' clock (decision 077), as Novation's Circuit Tracks User Guide v3 (fael-downloads.focusrite.com,
 * fetched 2026-12-07) says: read in docs, not yet seen on hardware.
 * - Setup View's pads 31 and 32, "MIDI Clock Rx on/off" and "MIDI Clock Tx on/off"; "By default, both MIDI Rx and MIDI
 *   Tx are ON" (p. 104).
 * - "When Clock Rx is ON, Circuit Tracks is in AUTO mode and the BPM will be set by an externally applied MIDI clock at
 *   either the MIDI In or the USB ports if a valid one is applied; if this is not the case, Circuit Tracks will
 *   automatically switch to its internal clock" (p. 105).
 * - "If Clock Tx is ON … its clock – whatever the source – will be available as MIDI Clock at the rear panel USB and
 *   MIDI Out connectors" (p. 105).
 * - It "will synchronise to any external clock rates – including fractional values – in the range 30 to 300 BPM"; "If
 *   an external clock is removed (or goes out of range), Circuit Tracks will stop playing" (p. 85).
 * - Sync Out: "1, 2, 4, 8 or 24 ppqn … The default value is 2 ppqn", pads 17–21 of Setup View (p. 105).
 * The guide says nothing of MIDI Start, Stop or Song Position.
 */
import type { DeviceClock } from '../clock';
import type { DeviceParameter } from '../state';

const GUIDE = "Novation's Circuit Tracks User Guide v3";
const ON_OFF = {
  kind: 'choice',
  choices: [
    { from: 0, label: 'off' },
    { from: 1, label: 'on' },
  ],
} as const;

export const CIRCUIT_TRACKS_CLOCK_PARAMETERS: readonly DeviceParameter[] = [
  {
    id: 'clock-rx',
    name: 'MIDI Clock Rx',
    aspect: 'flow',
    domain: ON_OFF,
    address: { kind: 'menu', where: 'Setup View, pad 31' },
    initial: 1,
    seen: `${GUIDE}, p. 104: "MIDI Clock Rx on/off"; "By default, both MIDI Rx and MIDI Tx are ON"`,
  },
  {
    id: 'clock-tx',
    name: 'MIDI Clock Tx',
    aspect: 'flow',
    domain: ON_OFF,
    address: { kind: 'menu', where: 'Setup View, pad 32' },
    initial: 1,
    seen: `${GUIDE}, p. 104: "MIDI Clock Tx on/off"; on by default`,
  },
  {
    id: 'sync-out-rate',
    name: 'Sync Out rate',
    aspect: 'flow',
    domain: {
      kind: 'choice',
      choices: [
        { from: 0, label: '1 ppqn' },
        { from: 1, label: '2 ppqn' },
        { from: 2, label: '4 ppqn' },
        { from: 3, label: '8 ppqn' },
        { from: 4, label: '24 ppqn' },
      ],
    },
    address: { kind: 'menu', where: 'Setup View, pads 17–21' },
    initial: 1,
    seen: `${GUIDE}, p. 105: "1, 2, 4, 8 or 24 ppqn … The default value is 2 ppqn"`,
  },
];

export const CIRCUIT_TRACKS_CLOCK: DeviceClock = {
  takes: { jacks: ['usb', 'midi-in'], when: { parameter: 'clock-rx', on: [1, 1] }, range: [30, 300], seen: `${GUIDE}, pp. 85 and 105` },
  sends: { jacks: ['usb', 'midi-out'], when: { parameter: 'clock-tx', on: [1, 1] }, passes: true, seen: `${GUIDE}, p. 105: "its clock – whatever the source"` },
  pulses: [{ jack: 'sync', rate: { parameter: 'sync-out-rate', ppqn: { 0: 1, 1: 2, 2: 4, 3: 8, 4: 24 } }, seen: `${GUIDE}, p. 105` }],
};
