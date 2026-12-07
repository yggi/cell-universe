/**
 * A rendition: a sample's file through its recipe, in a device's format (docs/shape.md). Its channels as the recipe picks
 * them (decision 088: all, folded by a pan, a side, or by number), then mixed to mono by their mean; trimmed to `start`–`end`, its gain envelope applied in the recording's time, reversed, faded in and out
 * (each along its curve, linear by default, in the source's frames; decision 084); resampled
 * (`resample.ts`, its `FILTER`); then normalised (the peak to 32,767 / 32,768) and its `gain` applied (dB); 16-bit,
 * rounded, no dither. The same file, recipe and target always make the same bytes.
 */

import { recipeKey, type Curve, type EnvelopePoint, type Recipe } from '../format/library';
import { decodeWav, encodeWav16, encodeWav16Channels, encodeWav24, encodeWavFloat32, monoOf } from '../wav';
import { pickChannels } from './stereo';
import { FILTER, resample } from './resample';
import { SAMPLE_RATE } from '../circuit/pack';

/** A device's sample format: mono 16-bit PCM at `rate`. */
export interface Target {
  readonly rate: number;
}

/** The Circuit Tracks' sample format, as its packs hold it. */
export const CIRCUIT_TRACKS: Target = { rate: SAMPLE_RATE };

/** Which version of the rendition's steps made a file: a cached rendition from another is made again. */
export const RENDITION = 3;

export interface Rendition {
  readonly wav: Uint8Array;
  readonly frames: number;
  /** Samples held at the end of the 16-bit range: a gain that is too high. */
  readonly clipped: number;
}

/** Where a curve stands at `t` from 0 to 1, from 0 to 1 (decision 084). */
export function shaped(curve: Curve | undefined, t: number): number {
  const x = Math.min(1, Math.max(0, t));
  switch (curve) {
    case 'power':
      return Math.sin((x * Math.PI) / 2);
    case 'exp':
      return x * x;
    case 'log':
      return 1 - (1 - x) * (1 - x);
    case 's':
      return x * x * (3 - 2 * x);
    case 'hold':
      return x < 1 ? 0 : 1;
    default:
      return x;
  }
}

/** The envelope's gain in dB at frame `f` of the recording: its first point's before it, its last's after, shaped between. */
export function envelopeAt(points: readonly EnvelopePoint[], f: number): number {
  if (!points.length) return 0;
  if (f <= points[0]!.at) return points[0]!.db;
  for (let i = 1; i < points.length; i++) {
    const b = points[i]!;
    if (f <= b.at) {
      const a = points[i - 1]!;
      return a.db + (b.db - a.db) * shaped(b.curve, b.at === a.at ? 1 : (f - a.at) / (b.at - a.at));
    }
  }
  return points[points.length - 1]!.db;
}

/** One channel's stretch through the recipe's envelope, reverse and fades, in place; `start` its first frame in the recording. */
function shape(x: Float32Array, start: number, recipe: Recipe): void {
  const n = x.length;
  if (recipe.envelope?.length) for (let i = 0; i < n; i++) x[i]! *= 10 ** (envelopeAt(recipe.envelope, start + i) / 20);
  if (recipe.reverse) x.reverse();
  const fadeIn = Math.min(recipe.fadeIn ?? 0, n);
  for (let i = 0; i < fadeIn; i++) x[i]! *= shaped(recipe.fadeInCurve, i / fadeIn);
  const fadeOut = Math.min(recipe.fadeOut ?? 0, n);
  for (let i = 0; i < fadeOut; i++) x[n - 1 - i]! *= shaped(recipe.fadeOutCurve, i / fadeOut);
}

/** The mono, picked, trimmed, enveloped, reversed and faded source, before its rate changes. */
export function applyRecipe(source: readonly Float32Array[], recipe: Recipe): Float32Array | { readonly problem: string } {
  const channels = pickChannels(source, recipe.channels, recipe.pan);
  if ('problem' in channels) return channels;
  const frames = channels[0]?.length ?? 0;
  const start = recipe.start ?? 0;
  const end = Math.min(recipe.end ?? frames, frames);
  if (start >= end) return { problem: `the recipe keeps frames ${start} to ${end} of ${frames}: nothing` };
  const n = end - start;
  // a copy, as the steps below change it in place
  const mono = channels.length === 1 ? channels[0]!.slice(start, end) : monoOf(channels, start, n);
  shape(mono, start, recipe);
  return mono;
}

/**
 * Each channel the recipe picks (decision 088) trimmed, enveloped, reversed and faded as `applyRecipe` does the mono: a
 * stereo recording kept stereo (decision 084) unless its recipe folds it or takes a side.
 */
export function applyRecipeChannels(source: readonly Float32Array[], recipe: Recipe): Float32Array[] | { readonly problem: string } {
  const channels = pickChannels(source, recipe.channels, recipe.pan);
  if ('problem' in channels) return channels;
  const frames = channels[0]?.length ?? 0;
  const start = recipe.start ?? 0;
  const end = Math.min(recipe.end ?? frames, frames);
  if (start >= end) return { problem: `the recipe keeps frames ${start} to ${end} of ${frames}: nothing` };
  return channels.map((c) => {
    const x = c.slice(start, end);
    shape(x, start, recipe);
    return x;
  });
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
 * A bounce (decision 029): the rendition's steps to `rate` written at `depth` rather than 16 bits: 32-bit float keeps
 * every sample as it came, a gain past full scale too, with nothing clipped. Its channels are the ones its recipe plays,
 * a stereo recording staying stereo unless the recipe folds it or takes a side (decisions 086 and 088); mono, it is the
 * rendition's samples.
 */
export function bounced(wav: Uint8Array, recipe: Recipe, rate: number, depth: Depth): Rendition | { readonly problem: string } {
  const decoded = decodeWav(wav);
  if ('problem' in decoded) return decoded;
  const shaped = applyRecipeChannels(decoded.channels, recipe);
  if ('problem' in shaped) return shaped;
  // each channel the recipe plays resampled, then normalised together and its gain
  const chs = shaped.map((c) => resample(c, decoded.rate, rate, FILTER));
  if (recipe.normalise) {
    let peak = 0;
    for (const c of chs) for (const v of c) peak = Math.max(peak, Math.abs(v));
    if (peak > 0) {
      const k = 32767 / 32768 / peak;
      for (const c of chs) for (let i = 0; i < c.length; i++) c[i]! *= k;
    }
  }
  if (recipe.gain) {
    const k = 10 ** (recipe.gain / 20);
    for (const c of chs) for (let i = 0; i < c.length; i++) c[i]! *= k;
  }
  const frames = chs[0]?.length ?? 0;
  if (depth === 'float32') return { wav: encodeWavFloat32(chs, rate), frames, clipped: 0 };
  const { bytes, clipped } = depth === 'pcm24' ? encodeWav24(chs, rate) : encodeWav16Channels(chs, rate);
  return { wav: bytes, frames, clipped };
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
  return `${hash}|${recipeKey(recipe)}|${target.rate}/1/16|r${RENDITION}`;
}
