/**
 * A performance transposed as it plays (decision 160): the semitones it is moved by from a second of the score on, laps
 * counted, the latest begun ruling. A move is heard from the next note not yet sent (`now`), from the next lap's start
 * (`next`), or for that lap alone, then back (`once`); a score that doesn't loop has no next lap, so it moves from what
 * is not yet sent. Pure: the player keeps the list and reads it as it sends.
 */

/** When a transposition is heard: the next note, the next lap's start, or that lap alone. */
export type TransposeMode = 'now' | 'next' | 'once';

export interface Shift {
  /** Seconds of the score, every lap counted. */
  readonly from: number;
  readonly by: number;
}

export const NO_SHIFT: readonly Shift[] = [{ from: -Infinity, by: 0 }];

/** The semitones a second of the score is moved by. */
export const shiftAt = (shifts: readonly Shift[], t: number): number => shifts.reduce((by, s) => (s.from <= t ? s.by : by), 0);

/**
 * A move to `by` semitones added: from `sent` (what is not yet sent), or the lap's start after it where it loops a lap of
 * `seconds`; later moves dropped. Says from which second it holds, and for `once` when it goes back.
 */
export function shifted(
  shifts: readonly Shift[],
  by: number,
  mode: TransposeMode,
  sent: number,
  seconds: number,
  loops: boolean,
): { readonly shifts: Shift[]; readonly from: number; readonly back?: number } {
  const laps = loops && seconds > 0;
  const from = mode === 'now' || !laps ? sent : (Math.floor(sent / seconds) + 1) * seconds;
  const was = shiftAt(shifts, from);
  const next = [...shifts.filter((s) => s.from < from), { from, by }];
  if (mode !== 'once' || !laps) return { shifts: next, from };
  return { shifts: [...next, { from: from + seconds, by: was }], from, back: from + seconds };
}
