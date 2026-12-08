// The keys the ui layer's controls share (decision 107): moving along a row of choices, and nudging a mark.

/** Where a key moves a choice among `n`: the arrows one on (around the ends where `wrap`), Home and End to the ends. */
export function stepIndex(key: string, at: number, n: number, { wrap = true, axis = 'x' }: { wrap?: boolean; axis?: 'x' | 'y' | 'both' } = {}): number | undefined {
  if (n <= 0) return undefined;
  const back = axis === 'y' ? ['ArrowUp'] : axis === 'both' ? ['ArrowLeft', 'ArrowUp'] : ['ArrowLeft'];
  const on = axis === 'y' ? ['ArrowDown'] : axis === 'both' ? ['ArrowRight', 'ArrowDown'] : ['ArrowRight'];
  const to = back.includes(key) ? at - 1 : on.includes(key) ? at + 1 : key === 'Home' ? 0 : key === 'End' ? n - 1 : undefined;
  if (to === undefined) return undefined;
  return wrap ? (to + n) % n : Math.min(n - 1, Math.max(0, to));
}

/** What a key does to a focused mark: moves it a little or (with Shift) more, or takes it away. */
export function nudgeOf(e: KeyboardEvent): { by: -1 | 1; big: boolean } | 'remove' | undefined {
  if (e.key === 'Delete' || e.key === 'Backspace') return 'remove';
  const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : undefined;
  return by === undefined ? undefined : { by, big: e.shiftKey };
}
