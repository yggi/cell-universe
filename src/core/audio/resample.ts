/**
 * A pure resampler: band-limited interpolation by a windowed sinc, polyphase over the rates' ratio reduced (46,875 → 48,000
 * is 125 → 128, 128 phases; 44,100 → 48,000 is 147 → 160). The filter, named so a vector can hold it (decision 006):
 * a sinc of `zeros` zero crossings each side, its cutoff `rolloff` × the lower rate's Nyquist frequency, under a Kaiser
 * window of `beta`; each phase's taps scaled to sum to 1, so silence and a constant pass exactly. Samples before the start
 * and past the end are taken as 0. Double precision throughout; the output is as many frames as the input's duration holds
 * at the new rate, rounded.
 */

export interface Filter {
  readonly zeros: number;
  readonly rolloff: number;
  readonly beta: number;
}

/** The filter renditions use: 32 zero crossings, 0.95 of Nyquist, Kaiser β 9 (about 90 dB down past the band). */
export const FILTER: Filter = { zeros: 32, rolloff: 0.95, beta: 9 };

/** Phases cached past this many are computed again for each sample: a ratio of two odd rates (46,875 → 44,100 is 1,764). */
const CACHE_PHASES = 8192;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

function besselI0(x: number): number {
  let sum = 1;
  let term = 1;
  const q = (x / 2) * (x / 2);
  for (let k = 1; k < 200; k++) {
    term *= q / (k * k);
    sum += term;
    if (term < sum * 1e-16) break;
  }
  return sum;
}

/** How many output frames `frames` at `from` Hz become at `to` Hz. */
export const resampledLength = (frames: number, from: number, to: number): number => Math.round((frames * to) / from);

export function resample(input: Float32Array, from: number, to: number, filter: Filter = FILTER): Float32Array {
  if (!(Number.isInteger(from) && Number.isInteger(to) && from > 0 && to > 0)) throw new RangeError(`rates are whole numbers above 0: ${from} → ${to}`);
  if (from === to) return input.slice();
  const g = gcd(from, to);
  const up = to / g;
  const down = from / g;
  const fc = 0.5 * Math.min(1, to / from) * filter.rolloff; // cycles per input sample
  const half = filter.zeros / (2 * fc); // the window's half width, in input samples
  const reach = Math.ceil(half);
  const width = 2 * reach;
  const i0beta = besselI0(filter.beta);

  const taps = (phase: number): Float64Array => {
    const frac = phase / up;
    const h = new Float64Array(width);
    let sum = 0;
    for (let j = 0; j < width; j++) {
      const x = frac - (j - reach + 1); // distance from the output's position to input base + j - reach + 1
      const r = x / half;
      if (r <= -1 || r >= 1) continue;
      const a = 2 * fc * x;
      const sinc = a === 0 ? 1 : Math.sin(Math.PI * a) / (Math.PI * a);
      const v = 2 * fc * sinc * (besselI0(filter.beta * Math.sqrt(1 - r * r)) / i0beta);
      h[j] = v;
      sum += v;
    }
    for (let j = 0; j < width; j++) h[j]! /= sum;
    return h;
  };
  const cache: (Float64Array | undefined)[] = up <= CACHE_PHASES ? new Array(up) : [];

  const n = resampledLength(input.length, from, to);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const pos = i * down;
    const base = Math.floor(pos / up);
    const phase = pos - base * up;
    const h = up <= CACHE_PHASES ? (cache[phase] ??= taps(phase)) : taps(phase);
    let acc = 0;
    const first = base - reach + 1;
    const lo = Math.max(0, -first);
    const hi = Math.min(width, input.length - first);
    for (let j = lo; j < hi; j++) acc += input[first + j]! * h[j]!;
    out[i] = acc;
  }
  return out;
}
