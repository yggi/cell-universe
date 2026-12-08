// The ui layer's tokens (decision 061), named once: the controls' look (`controls.css`) and every component here read
// them, each with its dark default in `controls.css`; an app maps its own, as cell-universe's theme.css does. Staged
// for cell-ui's `src/ui/`, beside its views' tokens (its decision 003), which they do not repeat.
export const UI_TOKENS = [
  '--cell-ui-field',
  '--cell-ui-panel',
  '--cell-ui-raise',
  '--cell-ui-hover',
  '--cell-ui-line',
  '--cell-ui-line-strong',
  '--cell-ui-text',
  '--cell-ui-soft',
  '--cell-ui-faint',
  '--cell-ui-accent',
  '--cell-ui-accent-ink',
  '--cell-ui-accent-soft',
  '--cell-ui-cool',
  '--cell-ui-ok',
  '--cell-ui-look',
  '--cell-ui-spectrum',
  '--cell-ui-danger',
  '--cell-ui-shadow',
  '--cell-ui-radius',
  '--cell-ui-ctl',
  '--cell-ui-ctl-s',
  '--cell-ui-space-1',
  '--cell-ui-space-2',
  '--cell-ui-space-3',
  '--cell-ui-space-4',
  '--cell-ui-space-5',
  '--cell-ui-space-6',
  '--cell-ui-ease',
  '--cell-ui-sans',
  '--cell-ui-mono',
  '--cell-ui-chevron',
] as const;

export type UiToken = (typeof UI_TOKENS)[number];
