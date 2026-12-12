/**
 * How recordings are arranged on an atlas (decision 103): by their sound (length down, tone across), as an album (a
 * stack of pieces in their order or by length, each as wide as it is long, shifted by its tone or held at the centre
 * or the left), or as a device's pads (a pack's or a crate's samples where the device would play them). Each gives a
 * recording, by its place in the list, where it stands: a place on the unit square for `sound`, a row for `album`, a
 * cell of a grid for `pads`. Pure.
 */
import { EP133_PAD_LABELS, EP133_PAD_OFFSETS } from '../devices/ep-133/index';
import { downOf, toneOf } from './atlas';
import type { Features } from './features';

/** Where an album's pieces stand across: shifted by their tone, at the centre, or held at the left. */
export type Across = 'tone' | 'centre' | 'left';
export type PadDevice = 'ep-133' | 'circuit-tracks';

export type Arrangement =
  { readonly kind: 'sound' } | { readonly kind: 'album'; readonly by: 'order' | 'length'; readonly across: Across } | { readonly kind: 'pads'; readonly device: PadDevice };

/** A grid of pads: its columns and rows, the columns and rows after which a gap stands, and where the i-th sample sits. */
export interface PadGrid {
  readonly title: string;
  readonly columns: number;
  readonly rows: number;
  readonly gapsAfterColumns: readonly number[];
  readonly gapsAfterRows: readonly number[];
  /** Each cell's word, as the device prints it, by column and row (`7`, `ENTER`), where it has one. */
  readonly word?: (column: number, row: number) => string | undefined;
  readonly at: (i: number) => readonly [column: number, row: number] | undefined;
}

// the EP-133's pads, top row first: 7 8 9 / 4 5 6 / 1 2 3 / . 0 ENTER (its face, `src/core/devices/ep-133/face.ts`, from
// ep133-sysex's padLabel at v0.3.0); a group's twelve samples by their note above its lowest (14.2), groups A to D side by side
const EP133_CELL_OF_OFFSET = Object.fromEntries(Object.entries(EP133_PAD_OFFSETS).map(([label, o]) => [o, EP133_PAD_LABELS.indexOf(label)]));

/** The devices' pads as an atlas lays samples on them. */
export const PAD_GRIDS: Readonly<Record<PadDevice, PadGrid>> = {
  'ep-133': {
    title: 'EP-133 pads',
    columns: 12,
    rows: 4,
    gapsAfterColumns: [2, 5, 8],
    gapsAfterRows: [],
    word: (c, r) => EP133_PAD_LABELS[r * 3 + (c % 3)],
    at: (i) => {
      if (i >= 48) return undefined;
      const cell = EP133_CELL_OF_OFFSET[i % 12]!;
      return [Math.floor(i / 12) * 3 + (cell % 3), Math.floor(cell / 3)];
    },
  },
  // the Circuit Tracks' 4×8 pads (its face, `src/core/devices/circuit-tracks/face.ts`, after the User Guide's top view,
  // p. 15); a pack's 64 samples as two pages of 32, the second under the first
  'circuit-tracks': {
    title: 'Circuit Tracks pads',
    columns: 8,
    rows: 8,
    gapsAfterColumns: [],
    gapsAfterRows: [3],
    at: (i) => (i < 64 ? [i % 8, Math.floor(i / 8)] : undefined),
  },
};

/** The arrangements a person picks from, with a word each. */
export const ARRANGEMENTS: readonly { readonly id: string; readonly label: string; readonly hint: string; readonly arrangement: Arrangement }[] = [
  { id: 'sound', label: 'By sound', hint: 'length down, noise to sine across', arrangement: { kind: 'sound' } },
  { id: 'album', label: 'Album', hint: 'in their order, as long as they last, shifted by tone', arrangement: { kind: 'album', by: 'order', across: 'tone' } },
  { id: 'album-left', label: 'Album, left', hint: 'in their order, each from the left: a record’s grooves', arrangement: { kind: 'album', by: 'order', across: 'left' } },
  { id: 'album-length', label: 'Album by length', hint: 'shortest first, centred', arrangement: { kind: 'album', by: 'length', across: 'centre' } },
  { id: 'ep-133', label: 'EP-133 pads', hint: 'four groups of twelve, as its pads stand', arrangement: { kind: 'pads', device: 'ep-133' } },
  { id: 'circuit-tracks', label: 'Circuit Tracks pads', hint: 'two pages of 32, as its pads stand', arrangement: { kind: 'pads', device: 'circuit-tracks' } },
];

/** An arrangement by its id, `sound` when it is unknown. */
export const arrangementOf = (id: string | undefined): Arrangement => ARRANGEMENTS.find((a) => a.id === id)?.arrangement ?? { kind: 'sound' };

/** Where a recording stands, by its place in the list (its order) and its features. */
export interface AtlasStanding {
  /** Across: tone 0–1 (`sound`, `album`), a column (`pads`). */
  readonly u: number;
  /** Down: length 0–1 (`sound`), a row (`album`, `pads`). */
  readonly v: number;
}

/**
 * Where each recording stands in an arrangement, given in the list's order (a pack's slots, a gap where one is empty),
 * undefined where it has none (a gap, a pad past the grid's last). An album's rows are its recordings, by length
 * shortest first or in the list's order; pads keep each slot's place, gaps and all.
 */
export function standings(list: readonly (Features | undefined)[], a: Arrangement): (AtlasStanding | undefined)[] {
  if (a.kind === 'sound') return list.map((f) => f && { u: toneOf(f), v: downOf(f.seconds) });
  if (a.kind === 'album') {
    const rows = list.flatMap((f, i) => (f ? [i] : []));
    if (a.by === 'length') rows.sort((x, y) => list[x]!.seconds - list[y]!.seconds || x - y);
    const row = new Map(rows.map((i, r) => [i, r]));
    return list.map((f, i) => f && { u: toneOf(f), v: row.get(i)! });
  }
  const grid = PAD_GRIDS[a.device];
  return list.map((f, i) => {
    const at = f && grid.at(i);
    return at && { u: at[0], v: at[1] };
  });
}
