/**
 * A multitrack mixed into a stereo recording (decision 083): each track its file through its own page's recipe, kept
 * in its channels, at the mix's rate, its gain, its pan (a mono track by an equal-power law, −3 dB each side at the
 * centre; a stereo track balanced, both sides whole at the centre), muted or soloed (where any track is soloed, only the
 * soloed play), the whole by the mix's gain. Pure: the files in, two channels out; the same files and mix always make
 * the same samples.
 */
import type { Mix, MixTrack, Recipe } from '../format/library';
import { decodeWav } from '../wav';
import { applyRecipeChannels } from './render';
import { FILTER, resample } from './resample';

/** One track's file and the recipe its page keeps. */
export interface MixSource {
  readonly wav: Uint8Array;
  readonly recipe: Recipe;
}

/** A track's left and right gains from its gain and pan: equal-power for a mono track, a balance for a stereo one. */
export function panGains(track: MixTrack, stereo: boolean): readonly [number, number] {
  const g = 10 ** ((track.gain ?? 0) / 20);
  const theta = (((track.pan ?? 0) + 1) * Math.PI) / 4;
  const [l, r] = [Math.cos(theta), Math.sin(theta)];
  return stereo ? [g * Math.min(1, l * Math.SQRT2), g * Math.min(1, r * Math.SQRT2)] : [g * l, g * r];
}

/** Which tracks sound: none muted, and only the soloed where any is. */
export function sounding(mix: Mix, count: number): boolean[] {
  const t = (i: number) => mix.tracks[i] ?? {};
  const solo = Array.from({ length: count }, (_, i) => !!t(i).solo).some(Boolean);
  return Array.from({ length: count }, (_, i) => !t(i).mute && (!solo || !!t(i).solo));
}

/** The tracks mixed at `rate` into a left and a right channel, as long as the longest; a track that does not read is a problem. */
export function mixdown(
  sources: readonly (MixSource | null)[],
  mix: Mix,
  rate: number,
): { readonly channels: readonly [Float32Array, Float32Array]; readonly peak: number } | { readonly problem: string } {
  const plays = sounding(mix, sources.length);
  const parts: { readonly ch: Float32Array[]; readonly gains: readonly [number, number] }[] = [];
  for (const [i, s] of sources.entries()) {
    if (!s || !plays[i]) continue;
    const d = decodeWav(s.wav);
    if ('problem' in d) return { problem: `track ${i + 1}: ${d.problem}` };
    const shaped = applyRecipeChannels(d.channels, s.recipe);
    if ('problem' in shaped) return { problem: `track ${i + 1}: ${shaped.problem}` };
    const ch = shaped.map((c) => (d.rate === rate ? c : resample(c, d.rate, rate, FILTER)));
    if (s.recipe.normalise) {
      let p = 0;
      for (const c of ch) for (const v of c) p = Math.max(p, Math.abs(v));
      if (p > 0) for (const c of ch) for (let k = 0; k < c.length; k++) c[k]! /= p;
    }
    const recipeGain = 10 ** ((s.recipe.gain ?? 0) / 20);
    const [l, r] = panGains(mix.tracks[i] ?? {}, ch.length > 1);
    parts.push({ ch, gains: [l * recipeGain, r * recipeGain] });
  }
  const n = Math.max(0, ...parts.map((p) => p.ch[0]!.length));
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (const { ch, gains } of parts) {
    const a = ch[0]!;
    const b = ch[1] ?? ch[0]!;
    for (let k = 0; k < a.length; k++) {
      left[k]! += a[k]! * gains[0];
      right[k]! += b[k]! * gains[1];
    }
  }
  const master = 10 ** ((mix.gain ?? 0) / 20);
  let peak = 0;
  for (let k = 0; k < n; k++) {
    left[k]! *= master;
    right[k]! *= master;
    peak = Math.max(peak, Math.abs(left[k]!), Math.abs(right[k]!));
  }
  return { channels: [left, right], peak };
}
