// The one spacing scale (cell-universe decision 107): 0 none, 1 a hairline (0.15rem), 2 tight (0.25), 3 a control's
// (0.4), 4 a group's (0.6), 5 a section's (1), 6 a page's (1.5), each a `--cell-ui-space-*` token.
export type Space = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const STEPS = [
  '0',
  'var(--cell-ui-space-1)',
  'var(--cell-ui-space-2)',
  'var(--cell-ui-space-3)',
  'var(--cell-ui-space-4)',
  'var(--cell-ui-space-5)',
  'var(--cell-ui-space-6)',
] as const;

/** A step of the scale as CSS, for a layout's `--lay-gap`. */
export const space = (s: Space | undefined): string | undefined => (s === undefined ? undefined : STEPS[s]);
