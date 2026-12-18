// The hull's level on the picture's height (cell-universe decision 104): silence at the foot, full (100 %, 0 dB) at `FULL` of the
// height, linear in amplitude below it and in decibels above it up to `TOP` dB at the top; a level near full snaps to
// it. A level is in dB as shown, the overall gain in it; `-Infinity` is silence.

import { dbSaid } from '@yggi/cell-ui/dsp';

/** Where full stands, from the foot, as a fraction of the height. */
export const FULL = 0.7;
/** The loudest the hull is drawn, dB. */
export const TOP = 12;
/** How near full a level snaps to it, dB. */
export const SNAP = 0.6;

/** A level's height from the foot, 0 to 1. */
export function heightOf(db: number): number {
  if (db === -Infinity) return 0;
  if (db <= 0) return FULL * 10 ** (db / 20);
  return FULL + (1 - FULL) * (Math.min(TOP, db) / TOP);
}

/** The level at a height from the foot, 0 to 1: silence at the very foot, full when near it. */
export function levelAt(h: number): number {
  const x = Math.min(1, Math.max(0, h));
  if (x <= 0.004) return -Infinity;
  const db = x < FULL ? 20 * Math.log10(x / FULL) : ((x - FULL) / (1 - FULL)) * TOP;
  return Math.abs(db) < SNAP ? 0 : Math.round(db * 10) / 10;
}

/** A level said: `−6.0 dB`, `+3.0 dB`, `silent`, `100 %`. */
export const said = (db: number) => (db === -Infinity ? 'silent' : Math.abs(db) < 0.05 ? '100 %' : dbSaid(db));
