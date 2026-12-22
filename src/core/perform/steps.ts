/**
 * A sequence's steps as a face draws them: each step's note over the key held or a rest, how hard, how long, how often
 * and how many times it is struck. cells' Sequencer holds each of the five as a braid left free (its decision 143: a lane
 * is a clock and the lines it steps); here they are one step's, whoever reads and writes them. Pure.
 */

export interface Step {
  /** Semitones over the key held; null, a rest. */
  readonly note: number | null;
  /** 0 to 1, as cells' `&velocity` writes it. */
  readonly velocity: number;
  /** A share of the step, 1 the whole of it. */
  readonly gate: number;
  /** How often it is left out, 0 never to 1 always, as cells' `chance=` says it. */
  readonly chance: number;
  /** Strikes in the step, 1 to 8. */
  readonly repeats: number;
}

/** The notes a sequence is drawn over: an octave under the key held to two over it. */
export const FLOOR = -12;
export const CEIL = 24;

export const LANES = ['velocity', 'gate', 'chance', 'repeats'] as const;
export type Lane = (typeof LANES)[number];

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const hundredth = (x: number) => Math.round(x * 100) / 100;
export const REPEATS = 8;

/** Where a step stands on a lane, 0 to 1: its chance as how often it is played, so a full bar is a step always heard. */
export function laneShare(s: Step, lane: Lane): number {
  if (lane === 'chance') return 1 - s.chance;
  if (lane === 'repeats') return (s.repeats - 1) / (REPEATS - 1);
  return clamp(s[lane], 0, 1);
}

/** A step's place on a lane in words. */
export function laneWords(s: Step, lane: Lane): string {
  if (lane === 'repeats') return `×${s.repeats}`;
  if (lane === 'chance') return s.chance > 0 ? `${Math.round((1 - s.chance) * 100)} % of the time` : 'always';
  return `${lane} ${Math.round(s[lane] * 100)}`;
}

/** The steps with one moved on a lane to a share of its height; the same steps where that changes nothing. */
export function laneWith(steps: readonly Step[], i: number, lane: Lane, share: number): Step[] {
  const x = clamp(share, 0, 1);
  // (within a twentieth of an end, the end: a hand means it)
  const v = hundredth(x > 0.95 ? 1 : x < 0.05 ? 0 : x);
  return steps.map((s, k) => {
    if (k !== i) return s;
    if (lane === 'chance') return { ...s, chance: hundredth(1 - v) };
    if (lane === 'repeats') return { ...s, repeats: 1 + Math.round(x * (REPEATS - 1)) };
    return { ...s, [lane]: Math.max(0.05, v) };
  });
}

/** The steps with one's note set, null a rest. */
export const noteWith = (steps: readonly Step[], i: number, note: number | null): Step[] =>
  steps.map((s, k) => (k === i ? { ...s, note: note === null ? null : clamp(Math.round(note), -48, 48) } : s));
