/**
 * A performance transposed as it plays (decision 160): the semitones it is moved by from a second of the score on, laps
 * counted, the latest begun ruling. A move is heard as soon as can be, from the next note not yet sent (`now`), from the
 * next bar's start (`bar`, the owner's ask of 2026-12-22), from the next lap's start (`next`), or for that lap alone,
 * then back (`once`); a score that doesn't loop has no next lap, so it moves from what is not yet sent, or from its next
 * bar. Pure: the player keeps the list and reads it as it sends.
 */

/** When a transposition is heard: the next note, the next bar's start, the next lap's start, or that lap alone. */
export type TransposeMode = 'now' | 'bar' | 'next' | 'once';

/** A bar's length in seconds of the score as it plays: its first meter (4/4 where it names none) at its first tempo, `tempo` times as fast. */
export function barSecondsOf(
  file: { readonly tempos: readonly { readonly micros: number }[]; readonly meters: readonly { readonly numerator: number; readonly denominator: number }[] },
  tempo = 1,
): number {
  const m = file.meters[0] ?? { numerator: 4, denominator: 4 };
  const quarters = (m.numerator * 4) / m.denominator;
  return (quarters * (file.tempos[0]?.micros ?? 500000)) / 1e6 / (tempo > 0 ? tempo : 1);
}

/** The start of the bar after `t` seconds (or `t` itself on a bar's start), bars counted from each lap's start where it laps. */
export function nextBarAt(t: number, bar: number, lap = 0): number {
  if (!(bar > 0)) return t;
  const lapStart = lap > 0 ? Math.floor(t / lap) * lap : 0;
  const at = lapStart + Math.ceil((t - lapStart - 1e-9) / bar) * bar;
  return lap > 0 ? Math.min(at, lapStart + lap) : at;
}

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
  bar = 0,
): { readonly shifts: Shift[]; readonly from: number; readonly back?: number } {
  const laps = loops && seconds > 0;
  const from = mode === 'bar' ? nextBarAt(sent, bar, laps ? seconds : 0) : mode === 'now' || !laps ? sent : (Math.floor(sent / seconds) + 1) * seconds;
  const was = shiftAt(shifts, from);
  const next = [...shifts.filter((s) => s.from < from), { from, by }];
  if (mode !== 'once' || !laps) return { shifts: next, from };
  return { shifts: [...next, { from: from + seconds, by: was }], from, back: from + seconds };
}
