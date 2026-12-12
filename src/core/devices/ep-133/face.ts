/**
 * The EP-133's face, as data (decisions 021 and 047). Positions are the guide's hardware overview (§1, its labelled front
 * figure, read): under the display a row of VOLUME, SOUND, MAIN, TEMPO and the knobs X and Y; then KEYS, FADER, the fader
 * and SHIFT at the left, the group buttons A–D in a column, the twelve pads 7 8 9 / 4 5 6 / 1 2 3 / . 0 ENTER (ep133-sysex's
 * `padLabel` order, at its tag v0.3.0), and at the right SAMPLE and TIMING, FX and ERASE, − and +, RECORD and PLAY.
 * MIDI reaches the pads (14.1, 14.2) and the knobs X and Y (CC 12 and 13, 14.5, asked first: decision 022); the rest is
 * drawn idle, there and sending nothing. Its colours are the device's light grey and its X knob's orange, as it looks,
 * not a vendor's value.
 *
 * A group's pads are a panel of their own (`groupPads`), chosen by the group buttons where the device has them
 * (`ep133Face`); `ep133Panel` is the same face in one panel, the groups as tabs, for anything that draws webmidi's
 * panels as they come.
 */
import { padLabel, padNum } from '@yggi/ep133-sysex';
import type { Panel, PanelNode } from '@yggi/webmidi/panels';
import type { DeviceFace, PadGrid } from '../sdk';

/** Each group's lowest note (14.1). */
export const EP133_GROUP_NOTES = { A: 36, B: 48, C: 60, D: 72 } as const;
export type Ep133Group = keyof typeof EP133_GROUP_NOTES;
export const EP133_GROUPS = Object.keys(EP133_GROUP_NOTES) as Ep133Group[];
/** A pad's note above its group's lowest, by the label printed on it (14.2). */
export const EP133_PAD_OFFSETS: Readonly<Record<string, number>> = { '.': 0, '0': 1, ENTER: 2, '1': 3, '2': 4, '3': 5, '4': 6, '5': 7, '6': 8, '7': 9, '8': 10, '9': 11 };
/** The CCs it takes (14.5): its number, its range as the map writes it. */
export const EP133_CCS = { vibrato: { cc: 1, range: [1, 127] }, x: { cc: 12, range: [1, 127] }, y: { cc: 13, range: [1, 127] }, sustain: { cc: 64, range: [1, 127] } } as const;

/** The pads as they sit on the device, top row first: 7 8 9 / 4 5 6 / 1 2 3 / . 0 ENTER (ep133-sysex's order). */
export const EP133_PAD_LABELS = Array.from({ length: 12 }, (_, i) => padLabel(padNum(i + 1)));

const GREY = '#b9bab5';
const ORANGE = '#ff5a1f';

const idle = (id: string, label: string, type: 'button' | 'knob' | 'fader' = 'button'): PanelNode => ({ type, id, label });

/** Knob X or Y, the FX parameter (14.5): CC 12 or 13, 1–127 as the map writes it; the device keeps what it is set to. */
const fxKnob = (id: 'x' | 'y', label: string, tint?: string): PanelNode => ({
  type: 'knob',
  id,
  label,
  ...(tint ? { tint } : {}),
  bind: [{ kind: 'cc', number: EP133_CCS[id].cc, range: [...EP133_CCS[id].range] }],
});

const TOP: readonly PanelNode[] = [
  idle('volume', 'Volume', 'knob'),
  idle('sound', 'Sound'),
  idle('main', 'Main'),
  idle('tempo', 'Tempo'),
  fxKnob('x', 'X', ORANGE),
  fxKnob('y', 'Y'),
];
const LEFT: readonly PanelNode[] = [idle('keys', 'Keys'), idle('fader_button', 'Fader'), idle('fader', 'Fader', 'fader'), idle('shift', 'Shift')];
const RIGHT = ['Sample', 'Timing', 'FX', 'Erase', '−', '+', 'Record', 'Play'];

const pads = (g: Ep133Group): PanelNode => ({
  type: 'pads',
  id: 'pads',
  label: `Group ${g}`,
  notes: EP133_PAD_LABELS.map((l) => EP133_GROUP_NOTES[g] + EP133_PAD_OFFSETS[l]!),
  labels: EP133_PAD_LABELS,
  columns: 3,
  size: 1.25,
});

/** A group's twelve pads as a panel of their own, on the channel given. */
export const groupPads = (g: Ep133Group, channel: number): Panel => ({ id: `ep-133-${g}-pads`, name: `Group ${g}`, channel, children: [pads(g)] });

/** The face as the device stands (decision 047): the top row, then the left column, the groups, the pads and the right. */
export function ep133Face(channel: number): DeviceFace {
  return {
    choices: EP133_GROUPS.map((g) => ({ id: g, label: g, title: `Group ${g}: notes ${EP133_GROUP_NOTES[g]}–${EP133_GROUP_NOTES[g] + 11}, channel ${channel}` })),
    chosen: 'A',
    columns: ['auto', 'auto', 'auto', 'auto'],
    areas: ['top top top top', 'left groups pads right'],
    cells: {
      top: { kind: 'part', part: 'top' },
      left: { kind: 'part', part: 'left' },
      groups: { kind: 'keys', keys: EP133_GROUPS.map((g) => ({ choice: g })), columns: 1, tall: true },
      pads: { kind: 'part', part: '{choice}-pads' },
      right: { kind: 'keys', keys: RIGHT.map((label) => ({ label })), columns: 2, tall: true },
    },
    parts: {
      top: { id: 'ep-133-top', name: 'EP-133', channel, children: [...TOP] },
      left: { id: 'ep-133-left', name: 'EP-133', channel, columns: 1, children: [...LEFT] },
      ...Object.fromEntries(EP133_GROUPS.map((g) => [`${g}-pads`, groupPads(g, channel)])),
    },
    look: { face: GREY, key: '#e4e4df', ink: '#1d1d1b', line: '#8f908b', accent: ORANGE },
  };
}

/** The whole face in one panel, the groups as tabs beside the pads. */
export function ep133Panel(channel: number): Panel {
  return {
    id: 'ep-133-control',
    name: `EP-133 · CH ${channel}`,
    channel,
    columns: 1,
    children: [
      { group: 'top', tint: GREY, children: [...TOP] },
      {
        group: 'main',
        tint: GREY,
        children: [
          { group: 'left', columns: 1, children: [...LEFT] },
          { group: 'pads', tabs: 'left', children: EP133_GROUPS.map((g): PanelNode => ({ group: g, label: g, children: [pads(g)] })) },
          { group: 'right', columns: 2, children: RIGHT.map((t, i) => idle(`r${i + 1}`, t)) },
        ],
      },
    ],
  };
}

// its pads as an atlas lays a group's samples on them (decision 103), top row first: 7 8 9 / 4 5 6 / 1 2 3 / . 0 ENTER, a
// group's twelve samples by their note above its lowest (14.2), groups A to D side by side
const CELL_OF_OFFSET = Object.fromEntries(Object.entries(EP133_PAD_OFFSETS).map(([label, o]) => [o, EP133_PAD_LABELS.indexOf(label)]));

export const EP133_PADS: PadGrid = {
  title: 'EP-133 pads',
  hint: 'four groups of twelve, as its pads stand',
  columns: 12,
  rows: 4,
  gapsAfterColumns: [2, 5, 8],
  gapsAfterRows: [],
  word: (c, r) => EP133_PAD_LABELS[r * 3 + (c % 3)],
  at: (i) => {
    if (i >= 48) return undefined;
    const cell = CELL_OF_OFFSET[i % 12]!;
    return [Math.floor(i / 12) * 3 + (cell % 3), Math.floor(cell / 3)];
  },
};
