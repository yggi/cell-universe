/**
 * A rendition: a sample's file through its recipe, in a device's format (docs/shape.md). Mixed to mono by the mean of its
 * channels; trimmed to `start`–`end`, reversed, faded in and out (linear, in the source's frames); resampled
 * (`resample.ts`, its `FILTER`); then normalised (the peak to 32,767 / 32,768) and its `gain` applied (dB); 16-bit,
 * rounded, no dither. The same file, recipe and target always make the same bytes.
 */

import type { Recipe } from '../format/library';
import { decodeWav, encodeWav16 } from '../wav';
import { FILTER, resample } from './resample';

/** A device's sample format: mono 16-bit PCM at `rate`. */
export interface Target {
  readonly rate: number;
}

export const CIRCUIT_TRACKS: Target = { rate: 48000 };
export const EP_133: Target = { rate: 46875 };

/** Which version of the rendition's steps made a file: a cached rendition from another is made again. */
export const RENDITION = 1;

export interface Rendition {
  readonly wav: Uint8Array;
  readonly frames: number;
  /** Samples held at the end of the 16-bit range: a gain that is too high. */
  readonly clipped: number;
}

/** The mono, trimmed, reversed and faded source, before its rate changes. */
export function applyRecipe(channels: readonly Float32Array[], recipe: Recipe): Float32Array | { readonly problem: string } {
  const frames = channels[0]?.length ?? 0;
  const start = recipe.start ?? 0;
  const end = Math.min(recipe.end ?? frames, frames);
  if (start >= end) return { problem: `the recipe keeps frames ${start} to ${end} of ${frames}: nothing` };
  const n = end - start;
  const mono = new Float32Array(n);
  for (const c of channels) for (let i = 0; i < n; i++) mono[i]! += c[start + i]! / channels.length;
  if (recipe.reverse) mono.reverse();
  const fadeIn = Math.min(recipe.fadeIn ?? 0, n);
  for (let i = 0; i < fadeIn; i++) mono[i]! *= i / fadeIn;
  const fadeOut = Math.min(recipe.fadeOut ?? 0, n);
  for (let i = 0; i < fadeOut; i++) mono[n - 1 - i]! *= i / fadeOut;
  return mono;
}

export function render(wav: Uint8Array, recipe: Recipe, target: Target): Rendition | { readonly problem: string } {
  const decoded = decodeWav(wav);
  if ('problem' in decoded) return decoded;
  const mono = applyRecipe(decoded.channels, recipe);
  if ('problem' in mono) return mono;
  const out = resample(mono, decoded.rate, target.rate, FILTER);
  if (recipe.normalise) {
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    if (peak > 0) {
      const k = 32767 / 32768 / peak;
      for (let i = 0; i < out.length; i++) out[i]! *= k;
    }
  }
  if (recipe.gain) {
    const k = 10 ** (recipe.gain / 20);
    for (let i = 0; i < out.length; i++) out[i]! *= k;
  }
  const { bytes, clipped } = encodeWav16(out, target.rate);
  return { wav: bytes, frames: out.length, clipped };
}

/** Whether a file needs no rendition for a target: already mono 16-bit PCM at its rate, with no recipe to apply. */
export function fits(info: { readonly encoding: number; readonly rate: number; readonly channels: number; readonly bits: number }, recipe: Recipe, target: Target): boolean {
  return info.encoding === 1 && info.rate === target.rate && info.channels === 1 && info.bits === 16 && Object.keys(recipe).length === 0;
}

/** The key a rendition is cached by: the source's hash, the recipe (its keys in order), the target, the steps' version. */
export function renditionKey(hash: string, recipe: Recipe, target: Target): string {
  const r = Object.keys(recipe)
    .sort()
    .map((k) => `${k}=${String(recipe[k as keyof Recipe])}`)
    .join(',');
  return `${hash}|${r}|${target.rate}/1/16|r${RENDITION}`;
}

/** A waveform's outline: for each of `n` columns the lowest and highest sample in it. */
export function peaks(samples: Float32Array, n: number): { readonly min: Float32Array; readonly max: Float32Array } {
  const min = new Float32Array(n);
  const max = new Float32Array(n);
  for (let c = 0; c < n; c++) {
    const a = Math.floor((c * samples.length) / n);
    const b = Math.max(a + 1, Math.floor(((c + 1) * samples.length) / n));
    let lo = 0;
    let hi = 0;
    for (let i = a; i < b && i < samples.length; i++) {
      const v = samples[i]!;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    min[c] = lo;
    max[c] = hi;
  }
  return { min, max };
}
