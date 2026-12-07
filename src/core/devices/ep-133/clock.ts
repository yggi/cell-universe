/**
 * The EP-133's clock (decision 080), as Teenage Engineering's EP-133 K.O. II guide (version 2.5,
 * teenage.engineering/guides/ep-133, fetched 2026-12-07) says: read in docs, not yet seen on hardware.
 * - System settings, 14: "100 mid clk off — MIDI Clock Off (default)", "101 … in — MIDI Clock in (receive only)", "102 …
 *   out — MIDI Clock Out (send only)"; one setting, no port of its own named (the how-to, 12.9, says "off, on or out").
 * - "201 syn in 16 — Sync In Rate 1/16th Note (default)", 200 the 1/8th note and 202 24 pulses per quarter note; the same
 *   for sync out, 210 to 212, 211 the default (14). A 1/16th note is 4 pulses a quarter, a 1/8th 2.
 * - "the usb-c port allows K.O. II to work as a midi device with clock and transport" (1.2).
 * The guide says nothing of Song Position, nor which source wins when two clocks come in.
 */
import type { DeviceClock } from '../clock';
import type { DeviceParameter } from '../state';

const GUIDE = "Teenage Engineering's EP-133 K.O. II guide, 2.5";
const RATES = {
  kind: 'choice',
  choices: [
    { from: 0, label: '1/8 (2 ppqn)' },
    { from: 1, label: '1/16 (4 ppqn)' },
    { from: 2, label: 'sync24 (24 ppqn)' },
  ],
} as const;

export const EP133_CLOCK_PARAMETERS: readonly DeviceParameter[] = [
  {
    id: 'midi-clock',
    name: 'MIDI clock',
    aspect: 'flow',
    domain: {
      kind: 'choice',
      choices: [
        { from: 0, label: 'off' },
        { from: 1, label: 'in' },
        { from: 2, label: 'out' },
      ],
    },
    address: { kind: 'menu', where: 'system settings (SHIFT + ERASE), 100–102' },
    initial: 0,
    seen: `${GUIDE}, 14: "100 mid clk off — MIDI Clock Off (default)", "101 … in (receive only)", "102 … out (send only)"`,
  },
  {
    id: 'sync-in-rate',
    name: 'Sync in rate',
    aspect: 'flow',
    domain: RATES,
    address: { kind: 'menu', where: 'system settings, 200–202' },
    initial: 1,
    seen: `${GUIDE}, 14: "201 syn in 16 — Sync In Rate 1/16th Note (default)"`,
  },
  {
    id: 'sync-out-rate',
    name: 'Sync out rate',
    aspect: 'flow',
    domain: RATES,
    address: { kind: 'menu', where: 'system settings, 210–212' },
    initial: 1,
    seen: `${GUIDE}, 14: "211 syn out 16 — Sync Out Rate 1/16th Note (default)"`,
  },
];

const PPQN = { 0: 2, 1: 4, 2: 24 };

export const EP133_CLOCK: DeviceClock = {
  takes: { jacks: ['usb', 'midi-in'], when: { parameter: 'midi-clock', on: [1, 1] }, seen: `${GUIDE}, 14 and 1.2` },
  sends: { jacks: ['usb', 'midi-out'], when: { parameter: 'midi-clock', on: [2, 2] }, passes: false, seen: `${GUIDE}, 14: "send only"` },
  pulses: [
    { jack: 'sync-in', rate: { parameter: 'sync-in-rate', ppqn: PPQN }, seen: `${GUIDE}, 14 and 1.2` },
    { jack: 'sync-out', rate: { parameter: 'sync-out-rate', ppqn: PPQN }, seen: `${GUIDE}, 14 and 1.2` },
  ],
};
