/**
 * How recordings are arranged on an atlas (decision 103): by their sound (length down, tone across), as an album (a
 * stack of pieces in their order or by length, each as wide as it is long, shifted by its tone or held at the centre
 * or the left), or as a device's pads (a pack's or a crate's samples where the device would play them). Each gives a
 * recording, by its place in the list, where it stands: a place on the unit square for `sound`, a row for `album`, a
 * cell of a grid for `pads`. Pure.
 */
import { DRIVER_PACKAGES } from '../devices/packages';
import type { PadGrid } from '../devices/pads';
import { downOf, toneOf } from './atlas';
import type { Features } from './features';

/** Where an album's pieces stand across: shifted by their tone, at the centre, or held at the left. */
export type Across = 'tone' | 'centre' | 'left';
/** A device's pads, by its driver's id: one whose driver declares them (`Driver.padGrid`, decision 144). */
export type PadDevice = string;

export type Arrangement =
  { readonly kind: 'sound' } | { readonly kind: 'album'; readonly by: 'order' | 'length'; readonly across: Across } | { readonly kind: 'pads'; readonly device: PadDevice };

export type { PadGrid } from '../devices/pads';

/** The devices' pads as an atlas lays samples on them, by driver: each package's drivers that declare theirs (`padGrid`). */
export const PAD_GRIDS: Readonly<Record<PadDevice, PadGrid>> = Object.fromEntries(
  DRIVER_PACKAGES.flatMap((p) => p.drivers).flatMap((d) => (d.padGrid ? [[d.id, d.padGrid] as const] : [])),
);

/** The arrangements a person picks from, with a word each. */
export const ARRANGEMENTS: readonly { readonly id: string; readonly label: string; readonly hint: string; readonly arrangement: Arrangement }[] = [
  { id: 'sound', label: 'By sound', hint: 'length down, noise to sine across', arrangement: { kind: 'sound' } },
  { id: 'album', label: 'Album', hint: 'in their order, as long as they last, shifted by tone', arrangement: { kind: 'album', by: 'order', across: 'tone' } },
  { id: 'album-left', label: 'Album, left', hint: 'in their order, each from the left: a record’s grooves', arrangement: { kind: 'album', by: 'order', across: 'left' } },
  { id: 'album-length', label: 'Album by length', hint: 'shortest first, centred', arrangement: { kind: 'album', by: 'length', across: 'centre' } },
  ...Object.entries(PAD_GRIDS).map(([device, g]) => ({ id: device, label: g.title, hint: g.hint, arrangement: { kind: 'pads', device } as const })),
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
    const at = f && grid?.at(i);
    return at && { u: at[0], v: at[1] };
  });
}
