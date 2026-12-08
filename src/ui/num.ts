// Numbers as the ui layer bounds and says them (decision 107).

/** A value held within its bounds. */
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** A figure with its sign said, a true minus, nothing on zero: `+1.5`, `−3`, `0`. */
export function signed(n: number, digits = 0): string {
  const f = Math.abs(n).toFixed(digits);
  return `${Number(f) === 0 ? '' : n < 0 ? '−' : '+'}${f}`;
}
