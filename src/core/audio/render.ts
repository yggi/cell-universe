/**
 * A rendition: a sample's file through its recipe, in a device's format (docs/shape.md). Mixed to mono by the mean of its
 * channels; trimmed to `start`–`end`, reversed, faded in and out (linear, in the source's frames); resampled
 * (`resample.ts`, its `FILTER`); then normalised (the peak to 32,767 / 32,768) and its `gain` applied (dB); 16-bit,
 * rounded, no dither. The same file, recipe and target always make the same bytes.
 */

import type { Recipe } from '../format/library';
import { decodeWav, encodeWav16, encodeWav24, encodeWavFloat32, monoOf } from '../wav';
import { FILTER, resample } from './resample';
import { SAMPLE_RATE } from '../circuit/pack';

/** A device's sample format: mono 16-bit PCM at `rate`. */
export interface Target {
  readonly rate: number;
}

/** The Circuit Tracks' sample format, as its packs hold it. */
export const CIRCUIT_TRACKS: Target = { rate: SAMPLE_RATE };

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
  // a copy, as the steps below change it in place
  const mono = channels.length === 1 ? channels[0]!.slice(start, end) : monoOf(channels, start, n);
  if (recipe.reverse) mono.reverse();
  const fadeIn = Math.min(recipe.fadeIn ?? 0, n);
  for (let i = 0; i < fadeIn; i++) mono[i]! *= i / fadeIn;
  const fadeOut = Math.min(recipe.fadeOut ?? 0, n);
  for (let i = 0; i < fadeOut; i++) mono[n - 1 - i]! *= i / fadeOut;
  return mono;
}

export function render(wav: Uint8Array, recipe: Recipe, target: Target): Rendition | { readonly problem: string } {
  const out = rendered(wav, recipe, target.rate);
  if ('problem' in out) return out;
  const { bytes, clipped } = encodeWav16(out.samples, target.rate);
  return { wav: bytes, frames: out.samples.length, clipped };
}

/** A bounce's depth: 32-bit float (the library's own, and a take's), 24-bit or 16-bit PCM. */
export type Depth = 'float32' | 'pcm24' | 'pcm16';

/** A bounce's bits, as a page records them. */
export const BITS: Record<Depth, number> = { float32: 32, pcm24: 24, pcm16: 16 };

/**
 * A bounce (decision 029): the rendition's steps to `rate`, the same mono samples a rendition rounds, written at `depth`
 * rather than 16 bits: 32-bit float keeps every sample as it came, a gain past full scale too, with nothing clipped.
 */
export function bounced(wav: Uint8Array, recipe: Recipe, rate: number, depth: Depth): Rendition | { readonly problem: string } {
  const out = rendered(wav, recipe, rate);
  if ('problem' in out) return out;
  if (depth === 'float32') return { wav: encodeWavFloat32([out.samples], rate), frames: out.samples.length, clipped: 0 };
  const { bytes, clipped } = depth === 'pcm24' ? encodeWav24([out.samples], rate) : encodeWav16(out.samples, rate);
  return { wav: bytes, frames: out.samples.length, clipped };
}

/** The rendition's steps before its samples are written: mono, the recipe, resampled to `rate`, normalised, its gain. */
function rendered(wav: Uint8Array, recipe: Recipe, rate: number): { readonly samples: Float32Array } | { readonly problem: string } {
  const decoded = decodeWav(wav);
  if ('problem' in decoded) return decoded;
  const mono = applyRecipe(decoded.channels, recipe);
  if ('problem' in mono) return mono;
  const out = resample(mono, decoded.rate, rate, FILTER);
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
  return { samples: out };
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
