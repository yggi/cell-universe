// What a page's changes bar shows (the owner's ask of 2026-12-23): one element for every editable page, its open changes
// listed, kept as the page keeps them or as a page of their own, reverted, and a restart a change waits for.

/** One change open on a page: what it is, where, and a word more. */
export interface OpenChange {
  /** Stable across redraws: where it is (`voice:0:1:cells/bass`). */
  readonly id: string;
  readonly label: string;
  readonly detail?: string | undefined;
  /** It waits for the transport to start again to be heard. */
  readonly waits?: boolean | undefined;
}

/** How the page keeps its changes: in place (a label and an action), or as a page of its own, named. */
export type KeepWay =
  | { readonly kind: 'here'; readonly label: string; readonly onkeep: () => void; readonly disabled?: boolean }
  | { readonly kind: 'as'; readonly label: string; readonly placeholder: string; readonly field?: string; readonly onkeep: (name: string) => void; readonly disabled?: boolean };

/** A page's open changes as the list of every page's shows them (decision 201). */
export interface ChangesGroup {
  /** Stable: the page and what of it (`melody#its stage`). */
  readonly key: string;
  readonly title: string;
  /** What of it changed: "its stage", "its notes". */
  readonly kind: string;
  /** Its page is open now. */
  readonly open: boolean;
  /** Its page is closed and its changes are held where they can be kept or reverted from here all the same; else only gone to. */
  readonly held?: boolean | undefined;
  /** Its page keeps its changes in place; else only as a page of its own, on its page. */
  readonly keeps: boolean;
  /** Listed alone: kept and reverted on its page, never from the list (what a device holds, edited live). */
  readonly listed?: boolean | undefined;
  readonly changes: readonly OpenChange[];
}
