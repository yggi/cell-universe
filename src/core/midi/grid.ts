/**
 * The clock's grid (decision 079): a tempo, and when its tick 0 falls, 24 ticks a quarter note as MIDI's clock has them.
 * What the app sends is a window of its ticks (`ticksIn`, in the shape webmidi's `ClockOut.play` takes); a tempo changed
 * while it runs keeps the tick it is on (`retempo`). Times are seconds on whatever clock the caller keeps.
 */

/** Ticks a quarter note: MIDI's clock. */
export const TICKS_PER_QUARTER = 24;
/** Ticks a sixteenth: what Song Position counts. */
export const TICKS_PER_SIXTEENTH = 6;

export interface Grid {
  /** Quarter notes a minute. */
  readonly bpm: number;
  /** When tick 0 falls. */
  readonly origin: number;
}

/** Seconds between two ticks at a tempo. */
export const tickSeconds = (bpm: number): number => 60 / (bpm * TICKS_PER_QUARTER);

/** When tick `k` falls. */
export const tickAt = (g: Grid, k: number): number => g.origin + k * tickSeconds(g.bpm);

/** The tick at a time, fractional. */
export const tickOf = (g: Grid, t: number): number => (t - g.origin) / tickSeconds(g.bpm);

/** A window's ticks, from `from` (included) to `to` (excluded), never before tick 0: as `ClockOut.play` takes them. */
export function ticksIn(g: Grid, from: number, to: number): { readonly first: number; readonly at: readonly number[]; readonly before: number } | null {
  if (!(to > from) || !(g.bpm > 0)) return null;
  const first = Math.max(0, Math.ceil(tickOf(g, from) - 1e-9));
  const at: number[] = [];
  for (let k = first; tickAt(g, k) < to; k++) at.push(tickAt(g, k));
  return at.length ? { first, at, before: first > 0 ? tickAt(g, first - 1) : -Infinity } : null;
}

/** The grid at a new tempo from `t` on, the tick it is on there kept. */
export function retempo(g: Grid, t: number, bpm: number): Grid {
  const k = tickOf(g, t);
  return { bpm, origin: t - k * tickSeconds(bpm) };
}

/** The grid that starts at a place, in sixteenths (Song Position), at time `t`. */
export const gridFrom = (bpm: number, t: number, sixteenths = 0): Grid => ({ bpm, origin: t - sixteenths * TICKS_PER_SIXTEENTH * tickSeconds(bpm) });
