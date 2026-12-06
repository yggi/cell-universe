/**
 * Whether a signal was heard (decision 047): the loudest moment at an input while a source was played, against the
 * loudest before it. Heard when it is above the floor and at least `RISE` above what was there before.
 */

/** A level that counts as sound at all, dBFS. */
export const FLOOR = -60;
/** How far a played source must rise over what the input held before, dB. */
export const RISE = 12;
/** How long the input is listened to before the source plays, and after, ms. */
export const BEFORE_MS = 400;
export const AFTER_MS = 1200;

/** The peak of some samples in dBFS; −Infinity for silence. */
export function peakDb(samples: ArrayLike<number>): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]!));
  return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
}

export const heard = (before: number, after: number): boolean => after > FLOOR && after - Math.max(before, FLOOR - RISE) >= RISE;
