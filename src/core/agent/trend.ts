// Whether a measure moves in step with what was changed (decision 065): a sweep's takes, each a recording measured, its
// spectral centroid falling as a low-pass cutoff falls. Spearman's rank correlation of the measure against what was set
// (or the takes' order), so a step's size doesn't matter, only its direction. Pure: numbers in, a verdict out.

/** At least this many values are needed to say a trend. */
export const MIN_TREND = 3;
/** |ρ| at or past this is a trend; under it, mixed. */
export const TREND_RHO = 0.8;
/** A spread under this share of the values' mean magnitude is flat. */
export const FLAT_SHARE = 0.02;

export type Trend = 'rising' | 'falling' | 'flat' | 'mixed';

const ranks = (xs: readonly number[]): number[] => {
  const order = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(xs.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && order[j + 1]![0] === order[i]![0]) j++;
    for (let k = i; k <= j; k++) r[order[k]![1]] = (i + j) / 2;
    i = j + 1;
  }
  return r;
};

/** Spearman's ρ between two series of the same length; 0 where either doesn't vary. */
export function spearman(a: readonly number[], b: readonly number[]): number {
  const ra = ranks(a);
  const rb = ranks(b);
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const [ma, mb] = [mean(ra), mean(rb)];
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < ra.length; i++) {
    num += (ra[i]! - ma) * (rb[i]! - mb);
    da += (ra[i]! - ma) ** 2;
    db += (rb[i]! - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** How `values` move against `against` (the order they came in, if not given): rising, falling, flat or mixed, with ρ. */
export function trendOf(values: readonly number[], against?: readonly number[]): { readonly trend: Trend; readonly rho: number } | { readonly problem: string } {
  const xs = values.filter(Number.isFinite);
  if (xs.length !== values.length) return { problem: 'a value isn’t a number' };
  if (values.length < MIN_TREND) return { problem: `${values.length} values: at least ${MIN_TREND} make a trend` };
  if (against && against.length !== values.length) return { problem: `${against.length} values to set against ${values.length}` };
  const by = against ?? values.map((_, i) => i);
  const scale = values.reduce((s, x) => s + Math.abs(x), 0) / values.length;
  const spread = Math.max(...values) - Math.min(...values);
  const rho = Math.round(spearman(by, values) * 1000) / 1000;
  if (spread <= FLAT_SHARE * scale) return { trend: 'flat', rho };
  return { trend: rho >= TREND_RHO ? 'rising' : rho <= -TREND_RHO ? 'falling' : 'mixed', rho };
}
