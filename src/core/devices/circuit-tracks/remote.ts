/**
 * The Circuit Tracks' remote control (decisions 020, 021 and 045), made here: nothing open plays it from a browser. Every
 * number is from Novation's Circuit Tracks Programmer's Reference Guide v3 (2022-10-19, read) and its User Guide v3
 * (read), page by page in docs/devices.md; none is run on hardware yet.
 *
 * - The face (`face.ts`): eight tracks, chosen by their buttons as on the device; a synth's notes and its eight macros
 *   (CC 80–87, pp. 5–8), a MIDI track's notes on its channel, a drum's parameters on the knobs and the four drums' notes
 *   (60, 62, 64, 65, p. 11) on the pads; the Master Filter (CC 74 on 16, p. 12).
 * - Below the face, what it doesn't show: the drums' parameters and the project's. A synth's patch is the patch editor's
 *   (`editor.ts`), drawn beside the face rather than in it.
 * - The channels: Synth 1 on 1, Synth 2 on 2, MIDI 1 on 3, MIDI 2 on 4, the drums on 10 by default, each settable to 1–15,
 *   16 the project's (User Guide p. 103; Programmer's Reference Guide pp. 3 and 11).
 */
import type { NamedControl } from '../../midi/controls';
import { parameterPanel } from '../parameter-panel';
import { channelsOf, parameterControls, type MoreControl, type RemoteControl } from '../remote-control';
import { CIRCUIT_DRUM_NOTES, CIRCUIT_MACRO_CCS, CIRCUIT_PROJECT_CHANNEL, knobsPanel, MACRO_LEGENDS, padsPanel, TRACKS, wholePanel } from './face';
import { DRUM_SECTIONS, PROJECT_SECTIONS, SYNTH_SECTIONS } from './parameters';
import { CIRCUIT_PROGRAMS } from './programs';

const GUIDE = "Novation, Circuit Tracks Programmer's Reference Guide v3";
const USER_GUIDE = 'Novation, Circuit Tracks User Guide v3';
const CHANNELS = `${USER_GUIDE}, p. 103; ${GUIDE}, p. 3`;

/** What its MIDI offers beyond the front panel (decision 021): the drums' and the project's parameters. */
function more(given: Readonly<Record<string, number>>): MoreControl[] {
  const ch = channelsOf(CIRCUIT_TRACKS_CONTROL, given);
  return [
    {
      id: 'drums',
      label: `Drums · CH ${ch.drums}`,
      note: 'Each drum’s sample, level, pitch, decay, distortion, EQ and pan, in the project playing.',
      panel: parameterPanel('circuit-drums', 'Drums', ch.drums!, DRUM_SECTIONS),
    },
    {
      id: 'project',
      label: `Project · CH ${CIRCUIT_PROJECT_CHANNEL}`,
      note: 'Reverb, delay, the master filter, sidechain, the synths’ mix, FX bypass, in the project playing.',
      panel: parameterPanel('circuit-project', 'Project', CIRCUIT_PROJECT_CHANNEL, PROJECT_SECTIONS),
    },
  ];
}

export const CIRCUIT_TRACKS_CONTROL: RemoteControl = {
  parts: [
    { id: 'synth1', label: 'Synth 1', channel: 1, channels: [1, 15], seen: CHANNELS },
    { id: 'synth2', label: 'Synth 2', channel: 2, channels: [1, 15], seen: CHANNELS },
    { id: 'midi1', label: 'MIDI 1', channel: 3, channels: [1, 15], seen: `${USER_GUIDE}, p. 103` },
    { id: 'midi2', label: 'MIDI 2', channel: 4, channels: [1, 15], seen: `${USER_GUIDE}, p. 103` },
    { id: 'drums', label: 'Drums', channel: 10, channels: [1, 15], seen: `${USER_GUIDE}, p. 103; ${GUIDE}, p. 11` },
  ],
  controls(given) {
    const ch = channelsOf(CIRCUIT_TRACKS_CONTROL, given);
    const macros = (part: string, channel: number) =>
      CIRCUIT_MACRO_CCS.map((cc, i): NamedControl => ({ name: `Macro ${i + 1} · ${MACRO_LEGENDS[i]}`, part, channel, kind: 'cc', number: cc, source: 'driver' }));
    return [
      ...macros('Synth 1', ch.synth1!),
      ...macros('Synth 2', ch.synth2!),
      ...parameterControls('Synth 1', ch.synth1!, SYNTH_SECTIONS),
      ...parameterControls('Synth 2', ch.synth2!, SYNTH_SECTIONS),
      ...parameterControls('Drums', ch.drums!, DRUM_SECTIONS),
      ...CIRCUIT_DRUM_NOTES.map((n, i): NamedControl => ({ name: `Drum ${i + 1}`, part: 'Drums', channel: ch.drums!, kind: 'note', number: n, source: 'driver' })),
      ...parameterControls('Project', CIRCUIT_PROJECT_CHANNEL, PROJECT_SECTIONS),
      { name: 'Patch select', part: 'Synth 1', channel: ch.synth1!, kind: 'program', source: 'driver' },
      { name: 'Patch select', part: 'Synth 2', channel: ch.synth2!, kind: 'program', source: 'driver' },
      { name: 'Project select', part: 'Project', channel: CIRCUIT_PROJECT_CHANNEL, kind: 'program', source: 'driver' },
    ];
  },
  panel: (given) => wholePanel(channelsOf(CIRCUIT_TRACKS_CONTROL, given)),
  faces(given) {
    const ch = channelsOf(CIRCUIT_TRACKS_CONTROL, given);
    return Object.fromEntries(TRACKS.flatMap((t) => [[`${t.id}-knobs`, knobsPanel(t, ch[t.part]!)] as const, [`${t.id}-pads`, padsPanel(t, ch[t.part]!)] as const]));
  },
  more,
  programs: (given) => CIRCUIT_PROGRAMS.programs(channelsOf(CIRCUIT_TRACKS_CONTROL, given)),
  cautions: (given) => CIRCUIT_PROGRAMS.cautions(channelsOf(CIRCUIT_TRACKS_CONTROL, given)),
  leftOut: [
    {
      what: 'The audio inputs’ level, sends and pan (CC 13, 15, 31–36, the Audio Table, p. 10)',
      why: 'the guide names no channel for them, and on the synths’ channels CC 13 is the octave',
    },
    {
      what: 'A patch written to a flash slot (SysEx Replace Patch, p. 13)',
      why: 'writes what the device keeps: decision 004’s, not live control; a patch to a synth’s working memory is the patch editor’s',
    },
    {
      what: 'The MIDI tracks’ macros',
      why: 'they send what the track’s template says, set in Components (User Guide p. 57); the guides document no default to draw',
    },
    { what: 'The pads of a drum’s samples, and the steps', why: 'the device sequences them itself; the guides document no message for them' },
  ],
  sources: [
    `${GUIDE} (fael-downloads-prod.focusrite.com/customer/prod/downloads/circuit_tracks_programmer_s_reference_guide_v3.pdf)`,
    `${USER_GUIDE} (fael-downloads-prod.focusrite.com/customer/prod/downloads/circuit_tracks_user_guide_v3_en.pdf)`,
  ],
};
