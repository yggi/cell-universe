/**
 * The L6max's parameters with their aspect (cell-universe#62, step 1). Its 94 controls come from the default CC map
 * (`mixer.ts`, decision 055): what each sets is sound, except the USB 1/2 and 3/4 buttons, which change flow. Lit, a
 * button puts the computer's two channels in place of INPUT 7's or 8's jack, which is that jack's mode in a setup
 * (`jacks.ts`). Its scene is a program change that recalls a set. Its menus are set only on the unit or in ZOOM L6
 * Editor, so nothing here sends them or hears them [read: Zoom L6max operation manual, zoomcorp.com/manuals/l6max-en,
 * 2026-12-06; docs/devices.md].
 */
import type { DeviceParameter } from '../state';
import { L6MAX, type LiveTrak } from './jacks';
import { L6MAX_CONTROLS, L6MAX_EFFECTS, L6MAX_MIXER, L6MAX_SCENES } from './mixer';

const M = 'Zoom L6max operation manual, read 2026-12-06';
const MAP = "midi.guide's default CC map, the same as L6 Editor's recorded dump (decision 055)";

/** INPUT n's jack mode the USB buttons select: lit, the computer's pair in its place; off, its own jack. */
const usbFeed = (m: LiveTrak, param: 'usb-1-2' | 'usb-3-4') => {
  const n = m.usbFeeds[param === 'usb-1-2' ? 0 : 1];
  return [
    { jack: `input-${n}`, mode: param, at: [64, 127] as const },
    { jack: `input-${n}`, mode: 'input', at: [0, 63] as const },
  ];
};

export const L6MAX_PARAMETERS: readonly DeviceParameter[] = [
  ...L6MAX_CONTROLS.map((c): DeviceParameter => {
    const flow = c.param === 'usb-1-2' || c.param === 'usb-3-4';
    return {
      id: c.id,
      name: c.name,
      aspect: flow ? 'flow' : 'sound',
      domain: c.toggle
        ? { kind: 'switch', on: 64 }
        : c.param === 'efx-type'
          ? { kind: 'choice', choices: L6MAX_EFFECTS.map((e) => ({ from: e.from, label: e.name })) }
          : { kind: 'range', lo: 0, hi: 127 },
      address: { kind: 'cc', part: L6MAX_MIXER.id, number: c.cc },
      ...(flow ? { selects: usbFeed(L6MAX, c.param as 'usb-1-2' | 'usb-3-4') } : {}),
      seen: `${MAP}${flow ? `; ${M}: "USB 1/2" and "USB 3/4" buttons` : ''}`,
    };
  }),
  {
    id: 'scene',
    name: 'SCENE',
    aspect: 'sound',
    domain: { kind: 'choice', choices: L6MAX_SCENES.filter((s) => s.program !== undefined).map((s) => ({ from: s.program!, label: s.label })) },
    address: { kind: 'program', part: L6MAX_MIXER.id },
    recalls: true,
    seen: `${M}: MIDI implementation chart, Program Change for scenes; D's number not stated (decision 056)`,
  },
  {
    id: 'usb-audio-mode',
    name: 'USB Audio Interface mode',
    aspect: 'flow',
    domain: {
      kind: 'choice',
      choices: [
        { from: 0, label: 'Multi Track' },
        { from: 1, label: 'Stereo mix' },
      ],
    },
    address: { kind: 'menu', where: 'Menu > USB Audio Interface > Mode, on the unit' },
    selects: [
      { jack: 'usb', mode: 'interface', at: [0, 0] },
      { jack: 'usb', mode: 'stereo-mix', at: [1, 1] },
    ],
    seen: `${M}: 14 channels to the computer in Multi Track, a stereo mix otherwise`,
  },
  {
    id: 'midi-out-mode',
    name: 'MIDI OUT mode',
    aspect: 'flow',
    domain: {
      kind: 'choice',
      choices: [
        { from: 0, label: 'Out' },
        { from: 1, label: 'Thru' },
      ],
    },
    address: { kind: 'menu', where: 'the MIDI OUT mode setting, on the unit' },
    selects: [
      { jack: 'midi-out', mode: 'out', at: [0, 0] },
      { jack: 'midi-out', mode: 'thru', at: [1, 1] },
    ],
    seen: `${M}: MIDI OUT mode, Out or Thru ("MIDI signals input through the MIDI IN are output as is")`,
  },
  {
    id: 'mixer-control-via-midi',
    name: 'Mixer Control via MIDI',
    aspect: 'reach',
    domain: { kind: 'switch', on: 1 },
    address: { kind: 'menu', where: 'Mixer Control via MIDI, on the unit' },
    seen: `${M}: on for the MIDI jacks to control the mixer; whether the USB control port needs it is not stated (cell-universe#60)`,
  },
  {
    id: 'midi-channel',
    name: 'Mixer MIDI channel',
    aspect: 'reach',
    domain: { kind: 'range', lo: 1, hi: 16 },
    address: { kind: 'menu', where: 'ZOOM L6 Editor' },
    seen: `${L6MAX_MIXER.seen}`,
  },
];
