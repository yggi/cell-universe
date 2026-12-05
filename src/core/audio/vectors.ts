/**
 * The rendition's vectors: inputs named as signals, each made into a 16-bit WAV at its rate, rendered with a recipe to a
 * target, and the result's frames, clipped count and SHA-256 recorded (fixtures/vectors/rendition.json, written by
 * `npm run vectors`, proposed to the hub as a contract). Another implementation meets a vector when its bytes hash the same.
 */

import type { Recipe } from '../format/library';
import { encodeWav16 } from '../wav';
import { render, type Target } from './render';
import { signal, type Signal } from './signals';

export interface VectorCase {
  readonly name: string;
  readonly input: Signal;
  readonly recipe: Recipe;
  readonly target: Target;
}

export const CASES: readonly VectorCase[] = [
  { name: 'same rate, no recipe: the bytes unchanged', input: { shape: 'sine', hz: 440, amplitude: 0.5, rate: 48000, frames: 4800 }, recipe: {}, target: { rate: 48000 } },
  { name: 'EP-133 to Circuit Tracks: 1 kHz', input: { shape: 'sine', hz: 1000, amplitude: 0.5, rate: 46875, frames: 4688 }, recipe: {}, target: { rate: 48000 } },
  { name: 'Circuit Tracks to EP-133: 1 kHz', input: { shape: 'sine', hz: 1000, amplitude: 0.5, rate: 48000, frames: 4800 }, recipe: {}, target: { rate: 46875 } },
  { name: 'CD to Circuit Tracks: an impulse', input: { shape: 'impulse', amplitude: 0.9, rate: 44100, frames: 441 }, recipe: {}, target: { rate: 48000 } },
  { name: 'down by half: a sweep to 20 kHz', input: { shape: 'sweep', hz: 20000, amplitude: 0.5, rate: 96000, frames: 9600 }, recipe: {}, target: { rate: 48000 } },
  {
    name: 'a recipe: trimmed, reversed, faded, normalised, -6 dB',
    input: { shape: 'sine', hz: 220, amplitude: 0.25, rate: 44100, frames: 4410 },
    recipe: { start: 441, end: 3969, reverse: true, fadeIn: 200, fadeOut: 400, normalise: true, gain: -6 },
    target: { rate: 48000 },
  },
  { name: 'too loud: clipped and counted', input: { shape: 'sine', hz: 100, amplitude: 0.9, rate: 48000, frames: 960 }, recipe: { gain: 6 }, target: { rate: 48000 } },
];

export interface Vector extends VectorCase {
  readonly frames: number;
  readonly clipped: number;
  readonly sha256: string;
}

export async function vectors(sha256: (b: Uint8Array) => Promise<string>): Promise<Vector[]> {
  const out: Vector[] = [];
  for (const c of CASES) {
    const r = render(encodeWav16(signal(c.input), c.input.rate).bytes, c.recipe, c.target);
    if ('problem' in r) throw new Error(`${c.name}: ${r.problem}`);
    out.push({ ...c, frames: r.frames, clipped: r.clipped, sha256: await sha256(r.wav) });
  }
  return out;
}
