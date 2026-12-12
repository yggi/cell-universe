/**
 * A device's pads as an atlas lays samples on them (decision 103): a grid of columns and rows, the gaps a person sees
 * between groups, each cell's word as the device prints it, and where a pack's or a crate's i-th sample stands. A
 * hardware fact its driver declares beside its face (decision 144), so the atlas names no driver. Pure.
 */
export interface PadGrid {
  readonly title: string;
  /** What the arrangement is, in a line, as a person picks it. */
  readonly hint: string;
  readonly columns: number;
  readonly rows: number;
  readonly gapsAfterColumns: readonly number[];
  readonly gapsAfterRows: readonly number[];
  /** Each cell's word, as the device prints it, by column and row (`7`, `ENTER`), where it has one. */
  readonly word?: (column: number, row: number) => string | undefined;
  readonly at: (i: number) => readonly [column: number, row: number] | undefined;
}
