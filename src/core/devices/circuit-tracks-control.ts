/**
 * The Circuit Tracks' remote control (decision 020), made here: nothing open plays it from a browser. Every number is from
 * Novation's Circuit Tracks Programmer's Reference Guide v3 (2022-10-19, read) and its User Guide v3 (read), page by page
 * in docs/devices.md; none is run on hardware yet.
 *
 * - Synth 1 and 2: notes on the synth's channel (User Guide p. 38: "MIDI note data Receive is ON", out-of-scale notes
 *   snap to the scale), and the eight macro knobs' positions, CC 80–87, 0–127 (Programmer's Reference Guide pp. 5–8).
 * - Drums 1–4: notes 60, 62, 64, 65 on the drums' channel (p. 11, the Drum Notes Table).
 * - The channels: Synth 1 on 1, Synth 2 on 2, the drums on 10 by default, each settable to 1–15, 16 the project's
 *   (User Guide p. 103; Programmer's Reference Guide pp. 3 and 11).
 */
import type { Panel, PanelNode } from '@yggi/webmidi/panels';
import { readPatchSysex } from '../circuit/patch';
import { currentPatch } from './circuit-tracks-patch';
import { DRUM_SECTIONS, macroAssignments, modSlot, patchMessages, PROJECT_SECTIONS, SYNTH_SECTIONS } from './circuit-tracks-parameters';
import { parameterPanel, type Section } from './parameter-panel';
import type { NamedControl } from '../midi/controls';
import { channelsOf, parameterControls, type MoreControl, type RemoteControl } from './remote-control';
import { CIRCUIT_PROGRAMS } from './circuit-tracks-programs';

const GUIDE = "Novation, Circuit Tracks Programmer's Reference Guide v3";
const USER_GUIDE = 'Novation, Circuit Tracks User Guide v3';

/** The macro knobs' positions, macro knob 1 to 8 (pp. 5–8). */
export const CIRCUIT_MACRO_CCS = [80, 81, 82, 83, 84, 85, 86, 87] as const;
/** Drum 1 to 4's notes (p. 11). */
export const CIRCUIT_DRUM_NOTES = [60, 62, 64, 65] as const;

/** The project's channel, fixed (User Guide p. 103; Programmer's Reference Guide p. 12). */
export const CIRCUIT_PROJECT_CHANNEL = 16;

/** A synth's whole patch: its sections, its mod matrix's twelve slots, its eight macro knobs' assignments. */
const synthSections = (): Section[] => [
  ...SYNTH_SECTIONS,
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => ({ id: `mod${n}`, label: `Mod ${n}`, parameters: modSlot(n) })),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: `macro${n}`, label: `M${n} assign`, parameters: macroAssignments(n) })),
];

/** What its MIDI offers beyond the front panel (decision 021): the patches', the drums', the project's parameters. */
function more(given: Readonly<Record<string, number>>): MoreControl[] {
  const ch = channelsOf(CIRCUIT_TRACKS_CONTROL, given);
  const patch = 'Edits the patch playing; the device keeps it only when it is saved there.';
  return [
    { id: 'synth1', label: `Synth 1 patch · CH ${ch.synth1}`, note: patch, panel: parameterPanel('circuit-synth1', 'Synth 1 patch', ch.synth1!, synthSections()) },
    { id: 'synth2', label: `Synth 2 patch · CH ${ch.synth2}`, note: patch, panel: parameterPanel('circuit-synth2', 'Synth 2 patch', ch.synth2!, synthSections()) },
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

/**
 * The face, as the User Guide's Top View draws it (p. 15, callouts 1–20, read; positions from its figure): a grid of ten
 * columns. Master Volume far left, the eight macros in two staggered rows (2 4 6 8 over 1 3 5 7, half a step left), the
 * Master Filter far right; a row of buttons (Scales, the octave pair, 1-16/17-32, Tempo, Clear, Duplicate, Save,
 * Projects, Shift); Preset and Patterns either side of the track buttons, which are the tabs here; then the 4×8 pads
 * between Note, Velocity, Gate, Pattern Settings at the left and Mixer, FX, Record, Play at the right. A control MIDI
 * doesn't reach (no CC or NRPN in the Programmer's Reference Guide) is drawn idle: there, dimmed, sending nothing.
 */
const idle = (id: string, label: string, column: number, row: number, type: 'button' | 'knob' = 'button', legend?: string): PanelNode => ({
  type,
  id,
  label,
  ...(legend ? { legend } : {}),
  cell: { column, row },
});
/**
 * The buttons' second functions, printed small over their names, as webtracks.namirsab.dev draws the device (seen
 * 2026-12-05); not yet checked against the User Guide's figure or the hardware.
 */
const SHIFTED: Record<string, string> = {
  Tempo: 'Tap',
  Clear: 'Click',
  Duplicate: 'Mutate',
  Projects: 'Packs',
  Patterns: 'View lock',
  Note: 'Expand',
  Velocity: 'Fixed',
  Gate: 'Micro step',
  Settings: 'Probability',
  FX: 'Side chain',
  Record: 'Rec quantise',
};
const button = (id: string, label: string, column: number, row: number) => idle(id, label, column, row, 'button', SHIFTED[label]);
/** Pads the device sequences itself (steps, a kit's samples): drawn, idle. */
const steps = (prefix: string, from: number, count: number, row: number): PanelNode[] =>
  Array.from({ length: count }, (_, i) => ({ type: 'button', id: `${prefix}${from + i}`, cell: { column: 2 + (i % 8), row: row + Math.floor(i / 8) } }));

/** The macros' panel legends (p. 15), knob 1 to 8, and where each stands on the ten columns: row 1 the even, row 2 the odd. */
const MACRO_LEGENDS = ['Osc', 'Osc mod', 'Amp env', 'Filt env', 'Freq', 'Res', 'Mod', 'FX'];
const macroCell = (i: number) => ({ column: i + 2, row: i % 2 === 0 ? 2 : 1 });

/** The tracks' colours, as the guide says approximately (p. 21): Synth 1 violet, Synth 2 pale green, Drum 1–4 orange, yellow, purple, aqua. */
const TRACK_TINTS = { synth1: '#8a63ff', synth2: '#94e49f', drums: ['#ff8a2a', '#ffd23f', '#b04dff', '#3fe0d0'] } as const;

/** The rows every track shares: Volume, the Master Filter (CC 74 on 16, p. 12), the two button rows, the side columns. */
function common(prefix: string): PanelNode[] {
  return [
    idle(`${prefix}_volume`, 'Volume', 1, 1, 'knob'),
    {
      type: 'knob',
      id: `${prefix}_filter`,
      label: 'Filter',
      value: 0.5,
      cell: { column: 10, row: 2 },
      bind: [{ kind: 'cc', number: 74, channel: CIRCUIT_PROJECT_CHANNEL }],
    },
    ...['Scales', '▼', '▲', '1-16', 'Tempo', 'Clear', 'Duplicate', 'Save', 'Projects', 'Shift'].map((t, i) => button(`${prefix}_b${i + 1}`, t, i + 1, 3)),
    button(`${prefix}_preset`, 'Preset', 1, 4),
    button(`${prefix}_patterns`, 'Patterns', 10, 4),
    ...['Note', 'Velocity', 'Gate', 'Settings'].map((t, i) => button(`${prefix}_l${i + 1}`, t, 1, 5 + i)),
    ...['Mixer', 'FX', 'Record', 'Play'].map((t, i) => button(`${prefix}_r${i + 1}`, t, 10, 5 + i)),
  ];
}

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const named = (n: number) => (n % 12 === 0 ? `C${n / 12 - 1}` : NAMES[n % 12]!);

/**
 * A synth track in Note View (pp. 25–28): pads 1–16 its pattern's steps, pads 17–32 a two-octave keyboard in the scale,
 * ascending 25→32 then 18→24, pad 17 the same note as pad 32. Its scale is C major from middle C, taken as note 60: the
 * root is C (p. 32) and middle C (p. 26); major is the Scales View figure's (p. 30, inferred); the note number for middle
 * C is not in the guide. A note outside the device's scale snaps to it (p. 38).
 */
export const CIRCUIT_SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84];
function synthFace(id: string, label: string, channel: number, tint: string): PanelNode {
  const upper = [72, ...CIRCUIT_SCALE.slice(8)];
  const lower = CIRCUIT_SCALE.slice(0, 8);
  const pads = (row: string, notes: number[], at: number): PanelNode => ({
    type: 'pads',
    id: row,
    label: `${label} ${row === 'upper' ? 'upper' : 'lower'} octave`,
    notes,
    labels: notes.map(named),
    columns: 8,
    tint,
    cell: { column: 2, row: at, columns: 8 },
  });
  return {
    group: id,
    label: `${label} · CH ${channel}`,
    channel,
    tint,
    columns: 10,
    children: [
      ...CIRCUIT_MACRO_CCS.map((cc, i): PanelNode => ({
        type: 'knob',
        id: `macro${i + 1}`,
        label: `${i + 1} ${MACRO_LEGENDS[i]}`,
        cell: macroCell(i),
        tint,
        bind: [{ kind: 'cc', number: cc }],
      })),
      ...common(id),
      ...steps('step', 1, 16, 5),
      pads('upper', upper, 7),
      pads('lower', lower, 8),
    ],
  };
}

/**
 * The drum tracks, as Expanded Drum View plays them (p. 61): pads 29–32 drums 1–4 (left to right, inferred from the
 * figure), notes 60, 62, 64, 65 (Programmer's Reference Guide p. 11). The rest of the grid is the steps and the kit's
 * samples, chosen on the device. Which drum parameters the even macros drive is not documented: they are drawn, not wired.
 */
function drumFace(channel: number): PanelNode {
  return {
    group: 'drums',
    label: `DRUM 1–4 · CH ${channel}`,
    channel,
    tint: TRACK_TINTS.drums[0],
    columns: 10,
    children: [
      ...MACRO_LEGENDS.map((legend, i) => idle(`macro${i + 1}`, `${i + 1} ${legend}`, macroCell(i).column, macroCell(i).row, 'knob')),
      ...common('drums'),
      ...steps('step', 1, 16, 5),
      ...steps('sample', 17, 12, 7),
      ...CIRCUIT_DRUM_NOTES.map((n, i): PanelNode => ({
        type: 'pads',
        id: `drum${i + 1}`,
        label: `Drum ${i + 1}`,
        notes: [n],
        labels: [`${i + 1}`],
        tint: TRACK_TINTS.drums[i]!,
        cell: { column: 6 + i, row: 8 },
      })),
    ],
  };
}

export const CIRCUIT_TRACKS_CONTROL: RemoteControl = {
  parts: [
    { id: 'synth1', label: 'Synth 1', channel: 1, channels: [1, 15], seen: `${USER_GUIDE}, p. 103; ${GUIDE}, p. 3` },
    { id: 'synth2', label: 'Synth 2', channel: 2, channels: [1, 15], seen: `${USER_GUIDE}, p. 103; ${GUIDE}, p. 3` },
    { id: 'drums', label: 'Drums', channel: 10, channels: [1, 15], seen: `${USER_GUIDE}, p. 103; ${GUIDE}, p. 11` },
  ],
  controls(given) {
    const ch = channelsOf(CIRCUIT_TRACKS_CONTROL, given);
    const macros = (part: string, channel: number) =>
      CIRCUIT_MACRO_CCS.map((cc, i): NamedControl => ({ name: `Macro ${i + 1} · ${MACRO_LEGENDS[i]}`, part, channel, message: 'cc', number: cc, source: 'driver' }));
    return [
      ...macros('Synth 1', ch.synth1!),
      ...macros('Synth 2', ch.synth2!),
      ...parameterControls('Synth 1', ch.synth1!, SYNTH_SECTIONS),
      ...parameterControls('Synth 2', ch.synth2!, SYNTH_SECTIONS),
      ...parameterControls('Drums', ch.drums!, DRUM_SECTIONS),
      ...CIRCUIT_DRUM_NOTES.map((n, i): NamedControl => ({ name: `Drum ${i + 1}`, part: 'Drums', channel: ch.drums!, message: 'note', number: n, source: 'driver' })),
      ...parameterControls('Project', CIRCUIT_PROJECT_CHANNEL, PROJECT_SECTIONS),
      { name: 'Patch select', part: 'Synth 1', channel: ch.synth1!, message: 'program', source: 'driver' },
      { name: 'Patch select', part: 'Synth 2', channel: ch.synth2!, message: 'program', source: 'driver' },
      { name: 'Project select', part: 'Project', channel: CIRCUIT_PROJECT_CHANNEL, message: 'program', source: 'driver' },
    ];
  },
  panel(given): Panel {
    const ch = channelsOf(CIRCUIT_TRACKS_CONTROL, given);
    return {
      id: 'circuit-tracks-control',
      name: 'Circuit Tracks',
      children: [
        {
          group: 'tracks',
          tabs: true,
          tint: '#2a2b2e',
          children: [synthFace('synth1', 'SYNTH 1', ch.synth1!, TRACK_TINTS.synth1), synthFace('synth2', 'SYNTH 2', ch.synth2!, TRACK_TINTS.synth2), drumFace(ch.drums!)],
        },
      ],
    };
  },
  more,
  programs: (given) => CIRCUIT_PROGRAMS.programs(channelsOf(CIRCUIT_TRACKS_CONTROL, given)),
  cautions: (given) => CIRCUIT_PROGRAMS.cautions(channelsOf(CIRCUIT_TRACKS_CONTROL, given)),
  /** Both synths' current patches, asked for in turn (p. 14), as what their blocks and macros show; the drums' and the project's have no read. */
  async recall(link, given) {
    const ch = channelsOf(CIRCUIT_TRACKS_CONTROL, given);
    const messages: number[][] = [];
    const problems: string[] = [];
    for (const synth of [0, 1] as const) {
      if (synth) await link.pause(20);
      const reply = await currentPatch(link, synth);
      const patch = reply ? readPatchSysex(reply) : { problem: 'no patch came back within a second' };
      if ('problem' in patch) problems.push(`synth ${synth + 1}: ${patch.problem}`);
      else messages.push(...patchMessages(patch.body, synth ? ch.synth2! : ch.synth1!));
    }
    return { messages, problems };
  },
  leftOut: [
    {
      what: 'The audio inputs’ level, sends and pan (CC 13, 15, 31–36, the Audio Table, p. 10)',
      why: 'the guide names no channel for them, and on the synths’ channels CC 13 is the octave',
    },
    { what: 'A patch sent whole, or written to a slot (SysEx Replace Current Patch and Replace Patch, pp. 13–14)', why: 'writes a patch: decision 004’s, not live control' },
    {
      what: 'The MIDI tracks (channels 3 and 4 by default, User Guide p. 103)',
      why: 'they sequence other gear (User Guide p. 57); the guides document no sound of the Circuit Tracks on them to play',
    },
  ],
  sources: [
    `${GUIDE} (fael-downloads-prod.focusrite.com/customer/prod/downloads/circuit_tracks_programmer_s_reference_guide_v3.pdf)`,
    `${USER_GUIDE} (fael-downloads-prod.focusrite.com/customer/prod/downloads/circuit_tracks_user_guide_v3_en.pdf)`,
  ],
};
