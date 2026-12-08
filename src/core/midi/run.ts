/**
 * The clock's run when this computer leads (decisions 080 and 095): stopped at a place, started from the top, continued
 * from where it stopped, its tempo moved while it runs, its place set while it is stopped. A run is a value; times are
 * seconds on whatever clock the caller keeps. What goes on the wire is webmidi's `ClockOut`'s: Start before tick 0, Song
 * Position and Continue before any other first tick, Stop after the last tick sent.
 */
import { gridFrom, retempo, tickOf, TICKS_PER_SIXTEENTH, type Grid } from './grid';

export interface Run {
  /** Quarter notes a minute. */
  readonly bpm: number;
  /** Its grid while it runs; undefined while stopped. */
  readonly grid?: Grid;
  /** Where it stands while stopped, in sixteenths from the top (what Song Position counts). */
  readonly place: number;
}

/** A run stopped at a place (the top, unless said). */
export const stoppedRun = (bpm: number, place = 0): Run => ({ bpm, place: Math.max(0, Math.floor(place)) });

/** Whether it runs. */
export const running = (r: Run): boolean => r.grid !== undefined;

/** Started from the top at `t`: Start goes before its tick 0. */
export const startRun = (r: Run, t: number): Run => ({ bpm: r.bpm, grid: gridFrom(r.bpm, t, 0), place: 0 });

/** Continued at `t` from where it stopped: Song Position and Continue (Start, where that is the top). */
export const continueRun = (r: Run, t: number): Run => (r.grid ? r : { bpm: r.bpm, grid: gridFrom(r.bpm, t, r.place), place: r.place });

/**
 * Stopped with its ticks sent up to `t` (excluded): its place the first sixteenth no tick of which was sent, where a
 * follower that counted them stands, so a Continue's Song Position never takes it back.
 */
export const stopRun = (r: Run, t: number): Run => {
  if (!r.grid) return r;
  const sent = Math.max(0, Math.ceil(tickOf(r.grid, t) - 1e-9));
  return stoppedRun(r.bpm, Math.ceil(sent / TICKS_PER_SIXTEENTH));
};

/** Its tempo moved at `t`: while it runs, the tick it is on kept. */
export const retempoRun = (r: Run, t: number, bpm: number): Run => ({ ...r, bpm, ...(r.grid ? { grid: retempo(r.grid, t, bpm) } : {}) });

/** Its place set while stopped (a run that runs is stopped first). */
export const placeRun = (r: Run, place: number): Run => (r.grid ? r : stoppedRun(r.bpm, place));

/** Where it is at `t`, in sixteenths, fractional while it runs. */
export const placeAt = (r: Run, t: number): number => (r.grid ? Math.max(0, tickOf(r.grid, t) / TICKS_PER_SIXTEENTH) : r.place);

/** How many taps a tempo is read over, at most. */
const TAPS = 8;
/** A gap this long (seconds) starts a new count. */
const TAP_GAP = 2;

/**
 * The tempo tapped: the taps' times in seconds, the latest last; the median of the gaps since the count began (a gap of
 * more than 2 s starts it again), from three taps on. Undefined before then.
 */
export function tapTempo(times: readonly number[]): number | undefined {
  let from = times.length - 1;
  while (from > 0 && times[from]! - times[from - 1]! <= TAP_GAP && times.length - from < TAPS) from--;
  const gaps = times
    .slice(from)
    .map((t, i, a) => (i ? t - a[i - 1]! : 0))
    .slice(1)
    .filter((g) => g > 0);
  if (gaps.length < 2) return undefined;
  const sorted = [...gaps].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const gap = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return Math.round((60 / gap) * 10) / 10;
}

/**
 * A clock heard back (cell-universe#105, decision 106): Start, `ticks` Timing Clocks at `bpm` and Stop sent to a device
 * whose driver says it passes on the clock it follows, which passes when at least `enough` of them come back within
 * `withinMs` of the last one sent.
 */
export const CLOCK_CHECK = { ticks: 96, enough: 90, bpm: 120, withinMs: 2000 } as const;

/** What a clock heard back says: how many came back of how many sent, and whether that is enough. */
export const clockBackWords = (heard: number): { readonly ok: boolean; readonly words: string } => {
  const ok = heard >= CLOCK_CHECK.enough;
  return { ok, words: `${heard} of ${CLOCK_CHECK.ticks} clocks came back${ok ? '' : `: ${CLOCK_CHECK.enough} are needed`}` };
};
