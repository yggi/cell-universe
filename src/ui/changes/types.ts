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
