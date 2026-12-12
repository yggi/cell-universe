/**
 * The Circuit Tracks' face, as data: its eight tracks and, for each, what its knobs and its pads play (decision 045).
 * Positions are the User Guide v3's Top View (p. 15, callouts 1–20, read; positions from its figure): Master Volume far
 * left, the eight macros in two staggered rows (2 4 6 8 over 1 3 5 7, half a step left), the Master Filter far right; a
 * row of buttons; Preset, the eight track buttons (Synth 1, Synth 2, MIDI 1, MIDI 2, Drum 1–4) and Patterns; then the
 * 4×8 pads between Note, Velocity, Gate, Pattern Settings and Mixer, FX, Record, Play. A control MIDI doesn't reach (no
 * CC, NRPN or note in the Programmer's Reference Guide) is drawn idle: there, dimmed, sending nothing.
 *
 * A track's knobs and pads are each a panel of its own (`knobsPanel`, `padsPanel`), stood where the device has them by
 * `circuitFace` (decision 047), the track buttons between; `wholePanel` is the same face in one panel, the tracks as
 * tabs, for anything that draws webmidi's panels as they come.
 */
import type { Panel, PanelNode } from '@yggi/webmidi/panels';
import { bindingOf, type DeviceFace, type FaceKey, type PadGrid } from '../sdk';
import { DRUM_SECTIONS } from './parameters';
import type { TrackId } from './sysex';

/** The macro knobs' positions, macro knob 1 to 8 (Programmer's Reference Guide pp. 5–8). */
export const CIRCUIT_MACRO_CCS = [80, 81, 82, 83, 84, 85, 86, 87] as const;
/** Drum 1 to 4's notes (p. 11). */
export const CIRCUIT_DRUM_NOTES = [60, 62, 64, 65] as const;
/** The project's channel, fixed (User Guide p. 103; Programmer's Reference Guide p. 12). */
export const CIRCUIT_PROJECT_CHANNEL = 16;

export interface Track {
  readonly id: TrackId;
  /** As printed on its button. */
  readonly label: string;
  readonly kind: 'synth' | 'midi' | 'drum';
  /** The remote control's part whose channel it plays on: a synth's, a MIDI track's, the drums' (all four share one). */
  readonly part: 'synth1' | 'synth2' | 'midi1' | 'midi2' | 'drums';
  /** For a drum, 0–3. */
  readonly drum?: number;
  /** Its colour: the guide's, approximately (p. 21), for the synths and drums; a light blue of our own for the MIDI tracks. */
  readonly tint: string;
}

export const TRACKS: readonly Track[] = [
  { id: 'synth1', label: 'Synth 1', kind: 'synth', part: 'synth1', tint: '#8a63ff' },
  { id: 'synth2', label: 'Synth 2', kind: 'synth', part: 'synth2', tint: '#94e49f' },
  { id: 'midi1', label: 'MIDI 1', kind: 'midi', part: 'midi1', tint: '#7cc4ff' },
  { id: 'midi2', label: 'MIDI 2', kind: 'midi', part: 'midi2', tint: '#7cc4ff' },
  { id: 'drum1', label: 'Drum 1', kind: 'drum', part: 'drums', drum: 0, tint: '#ff8a2a' },
  { id: 'drum2', label: 'Drum 2', kind: 'drum', part: 'drums', drum: 1, tint: '#ffd23f' },
  { id: 'drum3', label: 'Drum 3', kind: 'drum', part: 'drums', drum: 2, tint: '#b04dff' },
  { id: 'drum4', label: 'Drum 4', kind: 'drum', part: 'drums', drum: 3, tint: '#3fe0d0' },
];
export const trackOf = (id: string): Track | undefined => TRACKS.find((t) => t.id === id);

/** A button of the face MIDI doesn't reach: its name, and its second function printed small over it. */
export type FaceButton = FaceKey;
/**
 * The second functions, as webtracks.namirsab.dev draws the device (seen 2026-12-05) and the owner's photograph of it
 * shows (2026-12-06): Tap over Tempo, Click over Clear, Mutate over Duplicate, Setup over Save, Packs over Projects.
 */
export const FUNCTION_ROW: readonly FaceButton[] = [
  { label: 'Scales' },
  { label: '▼' },
  { label: '▲' },
  { label: '1-16 17-32' },
  { label: 'Tempo Swing', legend: 'Tap' },
  { label: 'Clear', legend: 'Click' },
  { label: 'Duplicate', legend: 'Mutate' },
  { label: 'Save', legend: 'Setup' },
  { label: 'Projects', legend: 'Packs' },
  { label: 'Shift' },
];
export const PRESET: FaceButton = { label: 'Preset' };
export const PATTERNS: FaceButton = { label: 'Patterns', legend: 'View lock' };
export const LEFT_COLUMN: readonly FaceButton[] = [
  { label: 'Note', legend: 'Expand' },
  { label: 'Velocity', legend: 'Fixed' },
  { label: 'Gate', legend: 'Micro step' },
  { label: 'Pattern Settings', legend: 'Probability' },
];
export const RIGHT_COLUMN: readonly FaceButton[] = [{ label: 'Mixer' }, { label: 'FX', legend: 'Side chain' }, { label: 'Record', legend: 'Rec quantise' }, { label: 'Play' }];

/** The macros' panel legends (p. 15), knob 1 to 8. */
export const MACRO_LEGENDS = ['Oscillator', 'Oscillator Mod', 'Amp Envelope', 'Filter Envelope', 'Filter Frequency', 'Resonance', 'Modulation', 'FX'];
const SHORT = ['Osc', 'Osc mod', 'Amp env', 'Filt env', 'Freq', 'Res', 'Mod', 'FX'];
/** Where knob i (0–7) stands on the ten columns: row 1 the even knobs, row 2 the odd. */
const macroCell = (i: number) => ({ column: i + 2, row: i % 2 === 0 ? 2 : 1 });

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const named = (n: number) => (n % 12 === 0 ? `C${n / 12 - 1}` : NAMES[n % 12]!);

/**
 * A synth track's two lower rows in Note View (pp. 25–28): a two-octave keyboard in the scale, ascending 25→32 then
 * 18→24, pad 17 the same note as pad 32. C major from middle C, taken as note 60: the root is C (p. 32) and middle C
 * (p. 26); major is the Scales View figure's (p. 30, inferred); the note number for middle C is not in the guide. A
 * note outside the device's scale snaps to it (p. 38). A MIDI track's are drawn the same, on its channel.
 */
export const CIRCUIT_SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84];

/** The knobs a track turns: the macros on a synth, the drum's parameters on a drum, none documented on a MIDI track. */
function knobs(t: Track): PanelNode[] {
  const idle = (i: number, label: string): PanelNode => ({ type: 'knob', id: `macro${i + 1}`, label, cell: macroCell(i) });
  const turned: PanelNode[] =
    t.kind === 'synth'
      ? CIRCUIT_MACRO_CCS.map((cc, i) => ({
          type: 'knob',
          id: `macro${i + 1}`,
          label: `${i + 1} ${SHORT[i]}`,
          cell: macroCell(i),
          tint: t.tint,
          bind: [{ kind: 'cc', number: cc }],
        }))
      : t.kind === 'drum'
        ? // the drum's parameters on the knobs in the guide's table order (p. 11); which knob the device gives each is not documented
          SHORT.map((_, i) => {
            const p = DRUM_SECTIONS[t.drum!]!.parameters[i];
            return p
              ? { type: 'knob', id: `macro${i + 1}`, label: p.name, cell: macroCell(i), tint: t.tint, value: (p.default - p.lo) / (p.hi - p.lo), bind: [bindingOf(p)] }
              : idle(i, `${i + 1}`);
          })
        : // a MIDI track's macros send what its template says (User Guide p. 57), set in Components, not documented here
          SHORT.map((_, i) => idle(i, `${i + 1}`));
  return [
    { type: 'knob', id: 'volume', label: 'Master Volume', cell: { column: 1, row: 1 } },
    ...turned,
    { type: 'knob', id: 'filter', label: 'Master Filter', value: 0.5, cell: { column: 10, row: 2 }, bind: [{ kind: 'cc', number: 74, channel: CIRCUIT_PROJECT_CHANNEL }] },
  ];
}

/** Pads the device sequences itself (steps, a kit's samples): drawn, idle. */
const idlePads = (prefix: string, from: number, count: number, row: number, column = 1): PanelNode[] =>
  Array.from({ length: count }, (_, i) => ({ type: 'button', id: `${prefix}${from + i}`, cell: { column: column + (i % 8), row: row + Math.floor(i / 8) } }));

/**
 * What a track's 32 pads play, on an 8-column grid from `column`, `row`: the top two rows its pattern's steps (idle);
 * then a synth's or a MIDI track's two octaves, or, for a drum, Expanded Drum View (p. 61): the kit's samples idle and
 * pads 29–32 drums 1–4 (left to right, inferred from the figure), notes 60, 62, 64, 65 (Programmer's Reference p. 11).
 */
function pads(t: Track, column = 1, row = 1): PanelNode[] {
  const steps = idlePads('step', 1, 16, row, column);
  if (t.kind === 'drum')
    return [
      ...steps,
      ...idlePads('sample', 17, 12, row + 2, column),
      ...CIRCUIT_DRUM_NOTES.map((n, i): PanelNode => ({
        type: 'pads',
        id: `drum${i + 1}`,
        label: `Drum ${i + 1}`,
        notes: [n],
        labels: [`${i + 1}`],
        tint: TRACKS[4 + i]!.tint,
        cell: { column: column + 4 + i, row: row + 3 },
      })),
    ];
  const keys = (id: 'upper' | 'lower', notes: number[], at: number): PanelNode => ({
    type: 'pads',
    id,
    label: `${t.label} ${id} octave`,
    notes,
    labels: notes.map(named),
    columns: 8,
    tint: t.tint,
    cell: { column, row: at, columns: 8 },
  });
  return [...steps, keys('upper', [72, ...CIRCUIT_SCALE.slice(8)], row + 2), keys('lower', CIRCUIT_SCALE.slice(0, 8), row + 3)];
}

/** A track's knobs as a panel of their own: ten columns, two rows, on its channel, no group around them (the view's face is). */
export const knobsPanel = (t: Track, channel: number): Panel => ({
  id: `circuit-${t.id}-knobs`,
  name: `${t.label} knobs`,
  channel,
  columns: 10,
  children: knobs(t),
});

/** A track's pads as a panel of their own: eight columns, four rows, on its channel. */
export const padsPanel = (t: Track, channel: number): Panel => ({
  id: `circuit-${t.id}-pads`,
  name: `${t.label} pads`,
  channel,
  columns: 8,
  children: pads(t),
});

const idleButton = (id: string, b: FaceButton, column: number, row: number): PanelNode => ({
  type: 'button',
  id,
  label: b.label,
  ...(b.legend ? { legend: b.legend } : {}),
  cell: { column, row },
});

/** The whole face in one panel, a track a tab: its knobs, its rows of buttons, its pads between their side columns. */
export function wholePanel(channels: Readonly<Record<string, number>>): Panel {
  const track = (t: Track): PanelNode => ({
    group: t.id,
    label: `${t.label.toUpperCase()} · CH ${channels[t.part]}`,
    channel: channels[t.part]!,
    tint: t.tint,
    columns: 10,
    children: [
      ...knobs(t),
      ...FUNCTION_ROW.map((b, i) => idleButton(`b${i + 1}`, b, i + 1, 3)),
      idleButton('preset', PRESET, 1, 4),
      idleButton('patterns', PATTERNS, 10, 4),
      ...LEFT_COLUMN.map((b, i) => idleButton(`l${i + 1}`, b, 1, 5 + i)),
      ...RIGHT_COLUMN.map((b, i) => idleButton(`r${i + 1}`, b, 10, 5 + i)),
      ...pads(t, 2, 5),
    ],
  });
  return { id: 'circuit-tracks-control', name: 'Circuit Tracks', children: [{ group: 'tracks', tabs: true, tint: '#2a2b2e', children: TRACKS.map(track) }] };
}

/**
 * The face as the device stands (decision 047): the screen, the chosen track's knobs, the row of buttons, Preset, the
 * eight track buttons and Patterns, then the chosen track's pads between the side columns. Its colours are the device's
 * dark grey face and black keys, as it looks.
 */
export function circuitFace(channels: Readonly<Record<string, number>>): DeviceFace {
  return {
    choices: TRACKS.map((t) => ({ id: t.id, label: t.label, tint: t.tint, title: `${t.label}, channel ${channels[t.part]}` })),
    chosen: 'synth1',
    columns: [1, 'auto', 1],
    areas: ['screen screen screen', 'knobs knobs knobs', 'row row row', 'tracks tracks tracks', 'left pads right'],
    cells: {
      screen: { kind: 'screen' },
      knobs: { kind: 'part', part: '{choice}-knobs' },
      row: { kind: 'keys', keys: FUNCTION_ROW, columns: 10 },
      tracks: { kind: 'keys', keys: [PRESET, ...TRACKS.map((t) => ({ choice: t.id })), PATTERNS], columns: 10 },
      left: { kind: 'keys', keys: LEFT_COLUMN, columns: 1, tall: true },
      pads: { kind: 'part', part: '{choice}-pads' },
      right: { kind: 'keys', keys: RIGHT_COLUMN, columns: 1, tall: true },
    },
    parts: Object.fromEntries(TRACKS.flatMap((t) => [[`${t.id}-knobs`, knobsPanel(t, channels[t.part]!)] as const, [`${t.id}-pads`, padsPanel(t, channels[t.part]!)] as const])),
    look: { face: '#1f2023', key: '#141517', ink: '#e9e9ec', line: '#3a3c42' },
  };
}

/** Its 4×8 pads as an atlas lays a pack's samples on them (decision 103), after the User Guide's top view (p. 15): 64 as two pages of 32, the second under the first. */
export const CIRCUIT_TRACKS_PADS: PadGrid = {
  title: 'Circuit Tracks pads',
  hint: 'two pages of 32, as its pads stand',
  columns: 8,
  rows: 8,
  gapsAfterColumns: [],
  gapsAfterRows: [3],
  at: (i) => (i < 64 ? [i % 8, Math.floor(i / 8)] : undefined),
};
