/**
 * A sequence's steps as a face draws them: each step's notes over the key held or a rest, how hard, how long, how often
 * and how many times it is struck. cells' Sequencer holds each of the five as a braid left free (its decision 143: a lane
 * is a clock and the lines it steps); here they are one step's, whoever reads and writes them. Pure.
 */

export interface Step {
  /** Semitones over the key held, the lowest first; none, a rest. */
  readonly notes: readonly number[];
  /** 0 to 1, as cells' `&velocity` writes it. */
  readonly velocity: number;
  /** A share of the step, 1 the whole of it; over 1 its notes are held into the steps after (a tie). */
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
/** The most notes a step is given here: a device sounds 16 at once, and one may be held under the next. */
export const NOTES_MOST = 6;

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
  if (lane === 'gate' && s.gate > 1) return `held ${hundredth(s.gate)} steps`;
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

const within = (note: number) => clamp(Math.round(note), -48, 48);
const inOrder = (notes: readonly number[]): number[] => [...new Set(notes.map(within))].sort((a, b) => a - b);

/** The steps with one's notes set, none a rest. */
export const notesWith = (steps: readonly Step[], i: number, notes: readonly number[]): Step[] =>
  steps.map((s, k) => (k === i ? { ...s, notes: inOrder(notes).slice(0, NOTES_MOST) } : s));

/** The steps with a note put on one beside what it has; the same where it is full. */
export const noteAdded = (steps: readonly Step[], i: number, note: number): Step[] =>
  steps[i]!.notes.length < NOTES_MOST ? notesWith(steps, i, [...steps[i]!.notes, note]) : [...steps];

/** The steps with one of a step's notes taken off. */
export const noteOff = (steps: readonly Step[], i: number, note: number): Step[] =>
  notesWith(
    steps,
    i,
    steps[i]!.notes.filter((n) => n !== note),
  );

/** The steps with all of a step's notes moved, a chord whole. */
export const notesMoved = (steps: readonly Step[], i: number, by: number): Step[] =>
  notesWith(
    steps,
    i,
    steps[i]!.notes.map((n) => n + by),
  );

/** The steps with one's notes held to the end of another after it, no further than the last; to itself, the whole of it. */
export const heldTo = (steps: readonly Step[], i: number, to: number): Step[] => steps.map((s, k) => (k === i ? { ...s, gate: clamp(to, i, steps.length - 1) - i + 1 } : s));

/** Every step a rest, as it starts. */
export const cleared = (steps: readonly Step[]): Step[] => steps.map(() => REST);
export const REST: Step = { notes: [], velocity: 1, gate: 0.5, chance: 0, repeats: 1 };

/**
 * The note under a place on the steps: the step it is struck on and its height, within a semitone or `near`; one held
 * there from a step before it too. The one struck nearest before is on top.
 */
export function noteUnder(steps: readonly Step[], i: number, note: number, near = 1): { readonly step: number; readonly note: number } | undefined {
  for (let k = i; k >= 0; k--) {
    const s = steps[k]!;
    if (k < i && s.gate <= i - k + 1e-6) continue;
    const best = s.notes.filter((n) => Math.abs(n - note) <= near).sort((a, b) => Math.abs(a - note) - Math.abs(b - note))[0];
    if (best !== undefined) return { step: k, note: best };
  }
  return undefined;
}
