// What the pick window shows (cell-universe decision 191), said by itself so the window imports nothing of an app: an
// app's finder (cell-universe's core/find) answers in these shapes.

/** A place what is picked may go: a slot of a play, a setting, a page to go to. */
export interface PickPlace {
  readonly id: string;
  readonly label: string;
}

/** What a row is. */
export interface PickItem {
  readonly kind: string;
  readonly title: string;
  readonly group?: string | undefined;
  readonly about?: string | undefined;
  readonly tags: readonly string[];
  readonly source?: string | undefined;
}

export interface PickRow {
  readonly key: string;
  readonly c: PickItem;
  /** How well it fits its first place; above 0 a hint said. */
  readonly fit: number;
  /** Where it may go, its best first. */
  readonly places: readonly PickPlace[];
}

export interface PickGroup {
  readonly id: string;
  readonly label: string;
  readonly rows: readonly PickRow[];
  /** Rows not shown, found by typing more. */
  readonly more: number;
}

export interface PickCount {
  readonly value: string;
  readonly label: string;
  readonly count: number;
}

export interface PickChip {
  readonly text: string;
  /** A facet ticked, taken off by its ✕; a query's condition has none (it is the field's text). */
  readonly facet?: string | undefined;
  readonly value?: string | undefined;
}

/** What a finder answers for the field's text and the facets ticked. */
export interface PickFound {
  readonly chips: readonly PickChip[];
  readonly problem?: string | undefined;
  readonly facets: Readonly<Record<string, readonly PickCount[]>>;
  readonly groups: readonly PickGroup[];
}

/** Where what is picked goes; its ✕ widens it one step. */
export interface PickScope {
  readonly id: string;
  readonly label: string;
  readonly wider?: PickScope | undefined;
}

/** The facets ticked: each facet's values. */
export type PickFacets = Readonly<Record<string, readonly string[]>>;
