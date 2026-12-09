/**
 * An instrument of cells rendered note by note into samples (decision 128): which keys, how long each is held and
 * rings, how hard it is struck, and the one-note piece each is.
 */

import type { CellsPerformance } from './perform';

/** How an instrument is sampled: every `step` semitones from `lo` to `hi`, each held `seconds` and ringing `tail` more. */
export interface SampleSpread {
  readonly lo: number;
  readonly hi: number;
  readonly step: number;
  readonly seconds: number;
  readonly tail: number;
  readonly velocity: number;
}

/** The most seconds one render takes, its notes and tails together: about a minute's wait in the worker. */
export const SAMPLES_SECONDS = 300;
/** Where an instrument that names no range is sampled: C2 to C6. */
export const SAMPLES_LO = 36;
export const SAMPLES_HI = 84;

/** The spread an instrument starts from: its own `range=` where it has one, every third semitone, a second held and a second's tail. */
export function sampleSpread(range: { readonly lo: number; readonly hi: number } | null): SampleSpread {
  return { lo: range?.lo ?? SAMPLES_LO, hi: range?.hi ?? SAMPLES_HI, step: 3, seconds: 1, tail: 1, velocity: 100 };
}

/** Seconds a spread renders, its notes and their tails together. */
export const spreadSeconds = (s: SampleSpread): number => sampleKeys(s).length * (s.seconds + s.tail);

/** The keys a spread samples, from its lowest up, its highest always among them. */
export function sampleKeys(s: SampleSpread): number[] {
  if (!(s.step >= 1) || s.lo > s.hi) return [];
  const keys: number[] = [];
  for (let k = s.lo; k <= s.hi; k += s.step) keys.push(k);
  if (keys[keys.length - 1] !== s.hi) keys.push(s.hi);
  return keys;
}

/** Why a spread can't be rendered, or null. */
export function spreadProblem(s: SampleSpread): string | null {
  const whole = (n: number) => Number.isInteger(n);
  if (![s.lo, s.hi, s.step, s.velocity].every(whole)) return 'Notes, the step and the velocity are whole numbers.';
  if (s.lo < 0 || s.hi > 127) return 'Notes lie from 0 to 127.';
  if (s.lo > s.hi) return 'The lowest note is above the highest.';
  if (s.step < 1 || s.step > 24) return 'The step is 1 to 24 semitones.';
  if (s.velocity < 1 || s.velocity > 127) return 'The velocity is 1 to 127.';
  if (!(s.seconds >= 0.05 && s.seconds <= 10)) return 'A note is held 0.05 to 10 s.';
  if (!(s.tail >= 0 && s.tail <= 10)) return 'The tail is 0 to 10 s.';
  const t = spreadSeconds(s);
  return t > SAMPLES_SECONDS ? `${Math.round(t)} s is more than ${SAMPLES_SECONDS}; widen the step, narrow the range or shorten the notes.` : null;
}

const PPQ = 480;
const MICROS = 500000;

/** One key of an instrument as the piece cells renders: struck at once and held for the spread's seconds, its knobs set. */
export function samplePerformance(key: number, s: SampleSpread, instrument: string, title: string, knobs?: Readonly<Record<string, number>>): CellsPerformance {
  const ticks = Math.max(1, Math.round((s.seconds * 1e6 * PPQ) / MICROS));
  return {
    ppq: PPQ,
    micros: MICROS,
    end: ticks,
    title,
    voices: [
      {
        notes: [{ track: 0, channel: 0, key, velocity: s.velocity, tick: 0, ticks }],
        instrument,
        drums: false,
        ...(knobs && Object.keys(knobs).length ? { knobs } : {}),
      },
    ],
  };
}
