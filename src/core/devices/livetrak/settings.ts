/**
 * The LiveTraks' settings as parameters (decision 227): what its menus or ZOOM L6 Editor set, none reached by a CC. Each
 * is a menu's here, never sent; the ones L6 Editor's dump was seen to hold are read from it (`dump.ts`). The command L6
 * Editor writes each with is in its `seen`, for a write a later decision may allow. Where a setting is on the unit by the
 * L6max's operation manual (pp. 54-86 and 114-141, read 2027-01-01); the commands by philmillman/zoom-l6-companion
 * `docs/PROTOCOL.md` and `params.ts` @ d97fb14, recorded from L6 Editor. Read, not run.
 */
import type { DeviceParameter, ParameterDomain } from '../sdk';
import { L6MAX, L6MAX_PAGES, liveTrakChannels, type LiveTrak } from './jacks';

export const COMPANION = 'philmillman/zoom-l6-companion docs/PROTOCOL.md @ d97fb14';
const EDITOR = 'ZOOM L6 Editor';
const written = (command: string, m: LiveTrak) =>
  `${m.model === 'L6max' ? L6MAX_PAGES : m.manual}; L6 Editor writes it by F0 52 00 00 31 ${command} … F7 (${COMPANION}), not sent here`;

const choices = (...labels: string[]): ParameterDomain => ({ kind: 'choice', choices: labels.map((label, from) => ({ from, label })) });
const percent: ParameterDomain = { kind: 'range', lo: 0, hi: 100 };

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** A pad's note as L6 Editor names it, C3 = 60. */
export const padNoteName = (n: number): string => `${NOTES[n % 12]}${Math.floor(n / 12) - 2} (${n})`;
/** A pad that no note plays: past the last note. */
export const PAD_NOT_MAPPED = 128;
const padNotes: ParameterDomain = {
  kind: 'choice',
  choices: [...Array.from({ length: 128 }, (_, from) => ({ from, label: padNoteName(from) })), { from: PAD_NOT_MAPPED, label: 'Not Mapped' }],
};
/** A pad's level, 0 to 59: −∞, then −48 to +10 dB. */
const padLevels: ParameterDomain = {
  kind: 'choice',
  choices: Array.from({ length: 60 }, (_, from) => ({ from, label: from ? `${from > 49 ? '+' : from < 49 ? '−' : ''}${Math.abs(from - 49)} dB` : '−∞' })),
};

/** The internal effects' two knobs each, in the order of L6 Editor's command and dump: its effect, then its parameter. */
export const EFFECT_SETTINGS: readonly { readonly id: string; readonly effect: string; readonly name: string; readonly ms?: true }[] = [
  { id: 'hall-decay', effect: 'Hall', name: 'Decay' },
  { id: 'hall-tone', effect: 'Hall', name: 'Tone' },
  { id: 'room-decay', effect: 'Room', name: 'Decay' },
  { id: 'room-tone', effect: 'Room', name: 'Tone' },
  { id: 'spring-dwell', effect: 'Spring', name: 'Dwell' },
  { id: 'spring-tone', effect: 'Spring', name: 'Tone' },
  { id: 'delay-time', effect: 'Delay', name: 'Time', ms: true },
  { id: 'delay-feedback', effect: 'Delay', name: 'Feedback' },
  { id: 'echo-time', effect: 'Echo', name: 'Time', ms: true },
  { id: 'echo-repeat', effect: 'Echo', name: 'Repeat' },
];
export const PADS = [1, 2, 3, 4] as const;
export const AUXES = [1, 2] as const;

const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
const menu = (where: string) => ({ kind: 'menu', where }) as const;

/** What both models are set by: MIDI, the recorder, power, the effects' knobs, where each AUX send is taken, and the sound pads. */
export function liveTrakSettings(m: LiveTrak): DeviceParameter[] {
  const on = (path: string) => menu(m.model === 'L6max' ? `${path}, or ${EDITOR}` : EDITOR);
  return [
    {
      id: 'midi-out-mode',
      name: 'MIDI OUT mode',
      aspect: 'flow',
      domain: choices('Out', 'Thru'),
      address: menu(EDITOR),
      selects: [
        { jack: 'midi-out', mode: 'out', at: [0, 0] },
        { jack: 'midi-out', mode: 'thru', at: [1, 1] },
      ],
      seen: `${written('0C', m)}; MIDI OUT mode, Out or Thru ("MIDI signals input through the MIDI IN are output as is")`,
    },
    {
      id: 'mixer-control-via-midi',
      name: 'Mixer Control via MIDI',
      aspect: 'reach',
      domain: { kind: 'switch', on: 1 },
      address: on('Menu > Mixer > Mixer Control via MIDI'),
      seen: `${written('03', m)}; on for the MIDI jacks to control the mixer; whether the USB control port needs it is not stated (cell-universe#60)`,
    },
    { id: 'midi-channel', name: 'Mixer MIDI channel', aspect: 'reach', domain: { kind: 'range', lo: 1, hi: 16 }, address: menu(EDITOR), seen: written('0D', m) },
    { id: 'recorder-mode', name: 'Recorder Mode', aspect: 'flow', domain: choices('Multi Track', 'Master Only'), address: on('Menu > Recorder Mode'), seen: written('04', m) },
    { id: 'battery-type', name: 'Battery type', aspect: 'reach', domain: choices('Alkaline', 'Ni-MH', 'Lithium'), address: on('Menu, its battery type'), seen: written('01', m) },
    { id: 'auto-power-off', name: 'Auto Power Off', aspect: 'reach', domain: choices('10 Hours', 'Never'), address: on('Menu, Auto Power Off'), seen: written('02', m) },
    ...EFFECT_SETTINGS.map((e, i): DeviceParameter => ({
      id: e.id,
      name: `${e.effect} · ${e.name}`,
      word: `${e.effect} ${e.name.toLowerCase()}`,
      aspect: 'sound',
      domain: e.ms ? { kind: 'range', lo: 10, hi: 2000 } : percent,
      ...(e.ms ? { reads: { lo: 10, hi: 2000, unit: 'ms', step: 1 } } : {}),
      address: on('Menu > Mixer > Effect Parameter'),
      seen: written(`13 ${hex(i >> 1)} ${hex(i & 1)}`, m),
    })),
    ...AUXES.flatMap((aux) =>
      liveTrakChannels(m).map((ch): DeviceParameter => ({
        id: `aux-${aux}-point-${ch}`,
        name: `AUX ${aux} send point CH ${ch}`,
        word: `AUX ${aux} taken`,
        aspect: 'flow',
        domain: choices('Pre Fader', 'Post Fader'),
        address: menu(EDITOR),
        seen: written(`14 ${hex(ch - 1)} ${hex(aux - 1)}`, m),
      })),
    ),
    ...PADS.flatMap((n): DeviceParameter[] => [
      {
        id: `pad-${n}-mode`,
        name: `SOUND PAD ${n} play mode`,
        aspect: 'sound',
        domain: choices('One-shot', 'Loop', 'Hold'),
        address: on('Menu > Sound Pad > Play Mode'),
        seen: written(`06 ${hex(n - 1)}`, m),
      },
      { id: `pad-${n}-level`, name: `SOUND PAD ${n} level`, aspect: 'sound', domain: padLevels, address: on('Menu > Sound Pad > Level'), seen: written(`07 ${hex(n - 1)}`, m) },
      { id: `pad-${n}-note`, name: `SOUND PAD ${n} MIDI note`, aspect: 'reach', domain: padNotes, address: menu(EDITOR), seen: written(`0F ${hex(n - 1)}`, m) },
    ]),
  ];
}

const POINTS = choices('Pre Master Fader', 'Pre Master Fader + Comp', 'Post Master Fader');

/** What the L6max alone is set by: its USB audio, where MONITOR and SUB OUT are taken, and its pads in time. */
export const L6MAX_SETTINGS: readonly DeviceParameter[] = [
  {
    id: 'usb-audio-mode',
    name: 'USB Audio Interface mode',
    aspect: 'flow',
    // (numbered as kept in snapshots since decision 074; L6 Editor's command and dump count them the other way)
    domain: choices('Multi Track', 'Stereo mix'),
    address: menu('Menu > USB Audio Interface > Mode, or ZOOM L6 Editor'),
    selects: [
      { jack: 'usb', mode: 'interface', at: [0, 0] },
      { jack: 'usb', mode: 'stereo-mix', at: [1, 1] },
    ],
    seen: `${written('18', L6MAX)}; 14 channels to the computer in Multi Track, a stereo mix otherwise`,
  },
  {
    id: 'usb-mix-minus',
    name: 'USB Mix Minus',
    aspect: 'flow',
    domain: { kind: 'switch', on: 1 },
    address: menu('Menu > USB Audio Interface > Mix Minus, or ZOOM L6 Editor'),
    seen: `${written('15', L6MAX)}; on, what the computer plays is not sent back to it`,
  },
  {
    id: 'monitor-point',
    name: 'Monitor Point',
    word: 'taken',
    aspect: 'flow',
    domain: POINTS,
    address: menu('Menu > Mixer > Monitor Point, or ZOOM L6 Editor'),
    seen: written('19', L6MAX),
  },
  {
    id: 'sub-out-point',
    name: 'Sub-Out Point',
    word: 'master taken',
    aspect: 'flow',
    domain: POINTS,
    address: menu('Menu > Mixer > Sub-Out Point, or ZOOM L6 Editor'),
    seen: written('1A', L6MAX),
  },
  ...PADS.map((n): DeviceParameter => ({
    id: `pad-${n}-clock-sync`,
    name: `SOUND PAD ${n} MIDI Clock Sync`,
    aspect: 'sound',
    domain: { kind: 'switch', on: 1 },
    address: menu('Menu > Sound Pad > MIDI Clock Sync, or ZOOM L6 Editor'),
    seen: written(`17 ${hex(n - 1)}`, L6MAX),
  })),
  {
    id: 'pad-clock-source',
    name: 'Sound pads’ MIDI Clock Source',
    aspect: 'flow',
    domain: choices('Auto', 'MIDI IN', 'USB MIDI'),
    address: menu('Menu > Sound Pad > MIDI Clock Source'),
    seen: `${L6MAX_PAGES}, pp. 85-86: on the unit alone`,
  },
];
