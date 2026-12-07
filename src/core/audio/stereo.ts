/**
 * A recording's channels as its recipe picks them (decisions 086 and 088): kept, folded to mono with a pan (−1 the left
 * alone, 0 both equally, 1 the right alone), one side taken, or channels by number from a multichannel take; and what
 * a pair of channels is, read from them: the same sound in both (a mono recording in two channels: folding loses
 * nothing), one side all but silent, two separate voices (two microphones, two instruments: a split), or a stereo
 * picture of one sound (kept). A reading is a suggestion.
 */
import type { ChannelPick } from '../format/library';

/** Two channels folded into one: `pan` −1 the left alone, 0 their mean, 1 the right alone; one channel as it is. */
export function downmix(channels: readonly Float32Array[], pan = 0): Float32Array {
  if (channels.length === 1) return channels[0]!.slice();
  const p = Math.max(-1, Math.min(1, pan));
  const n = channels[0]!.length;
  const out = new Float32Array(n);
  if (channels.length === 2) {
    const gl = (1 - p) / 2;
    const gr = (1 + p) / 2;
    const [l, r] = channels as [Float32Array, Float32Array];
    for (let i = 0; i < n; i++) out[i] = gl * l[i]! + gr * r[i]!;
    return out;
  }
  // more than two: their mean, the pan unused
  for (const c of channels) for (let i = 0; i < n; i++) out[i]! += c[i]! / channels.length;
  return out;
}

/**
 * The channels a recipe plays: all when it picks none; one folded from all (`mono`, by `pan` when there are two); one
 * side (`right` the left of a mono recording); or the channels it names from 1, those past the recording's left out.
 */
export function pickChannels(channels: readonly Float32Array[], pick: ChannelPick | undefined, pan = 0): Float32Array[] | { readonly problem: string } {
  if (pick === undefined) return [...channels];
  if (pick === 'mono') return [downmix(channels, pan)];
  if (pick === 'left') return [channels[0]!];
  if (pick === 'right') return [channels[Math.min(1, channels.length - 1)]!];
  const kept = pick.filter((n) => n <= channels.length).map((n) => channels[n - 1]!);
  return kept.length ? kept : { problem: `the recipe plays channel${pick.length === 1 ? '' : 's'} ${pick.join(', ')}; the recording has ${channels.length}` };
}

/** How many channels a recipe's pick makes of a recording's `n`. */
export const pickedCount = (n: number, pick: ChannelPick | undefined): number =>
  pick === undefined ? n : pick === 'mono' || pick === 'left' || pick === 'right' ? 1 : Math.max(1, pick.filter((c) => c <= n).length);

/** What a pair of channels is. */
export type StereoKind = 'mono' | 'one-sided' | 'dual' | 'stereo';

export interface StereoReading {
  readonly kind: StereoKind;
  /** The samples' correlation, −1 to 1: 1 the same in both. */
  readonly correlation: number;
  /** The levels' correlation over 20 ms hops, −1 to 1: low when the two sides sound at different times. */
  readonly together: number;
  /** The left's level against the right's, dB. */
  readonly balanceDb: number;
  /** Why, in words. */
  readonly why: string;
}

const dbOf = (e: number) => 10 * Math.log10(e + 1e-20);

/** A pair of channels read (their first minute at most): what they are, and why. */
export function readStereo(l: Float32Array, r: Float32Array, rate: number): StereoReading {
  const n = Math.min(l.length, r.length, Math.round(rate * 60));
  let ll = 0;
  let rr = 0;
  let lr = 0;
  const hop = Math.max(1, Math.round(rate * 0.02));
  const el: number[] = [];
  const er: number[] = [];
  for (let h = 0; h < n; h += hop) {
    let a = 0;
    let b = 0;
    for (let i = h; i < Math.min(n, h + hop); i++) {
      const x = l[i]!;
      const y = r[i]!;
      a += x * x;
      b += y * y;
      lr += x * y;
    }
    ll += a;
    rr += b;
    el.push(dbOf(a / hop));
    er.push(dbOf(b / hop));
  }
  const correlation = ll > 0 && rr > 0 ? lr / Math.sqrt(ll * rr) : 1;
  const balanceDb = dbOf(ll) - dbOf(rr);
  // the levels' correlation, over the hops where either side sounds (within 50 dB of the loudest)
  const top = Math.max(...el, ...er);
  const idx = el.map((_, i) => i).filter((i) => el[i]! > top - 50 || er[i]! > top - 50);
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
  const a = idx.map((i) => el[i]!);
  const b = idx.map((i) => er[i]!);
  const ma = mean(a);
  const mb = mean(b);
  let cov = 0;
  let va = 0;
  let vb = 0;
  for (let k = 0; k < a.length; k++) {
    cov += (a[k]! - ma) * (b[k]! - mb);
    va += (a[k]! - ma) ** 2;
    vb += (b[k]! - mb) ** 2;
  }
  const together = va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : 1;
  const c2 = correlation.toFixed(2);
  if (ll === 0 && rr === 0) return { kind: 'mono', correlation: 1, together: 1, balanceDb: 0, why: 'silent in both channels' };
  if (Math.abs(balanceDb) >= 30)
    return {
      kind: 'one-sided',
      correlation,
      together,
      balanceDb,
      why: `the ${balanceDb > 0 ? 'right' : 'left'} is ${Math.abs(balanceDb).toFixed(0)} dB under the other: all but silent`,
    };
  if (correlation >= 0.995 && Math.abs(balanceDb) < 1)
    return { kind: 'mono', correlation, together, balanceDb, why: `the same sound in both channels (correlation ${c2}): one channel loses nothing` };
  if (Math.abs(correlation) < 0.3 && together < 0.5)
    return {
      kind: 'dual',
      correlation,
      together,
      balanceDb,
      why: `two sides that share little (correlation ${c2}) and sound at different times (their levels' correlation ${together.toFixed(2)}): two voices, not a stereo picture`,
    };
  return { kind: 'stereo', correlation, together, balanceDb, why: `a stereo picture of one sound (correlation ${c2}, levels moving together ${together.toFixed(2)})` };
}
