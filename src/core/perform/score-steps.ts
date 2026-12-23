/**
 * A one-part score taken as a sequence's steps: a bassline or a melody read onto the coarsest grid its notes start on,
 * one note a step, as many whole bars as a sequence holds. Its notes are counted from C4, the key a sequence is written
 * over, moved by octaves into what the steps draw (the transposition moves them back), so it sounds where the score has
 * it. What the steps can't hold is said. Pure.
 */
import type { MidiFile } from '../midi/smf';
import { CEIL, FLOOR, type Step } from './steps';

const C4 = 60;
/** General MIDI's drum channel, 0-based. */
const DRUMS = 9;
/** Steps a beat it may be read at, the coarsest first; the fourth where its notes start on none. */
const RATES = [1, 2, 3, 4, 6, 8] as const;
const SIXTEENTHS = 4;
/** How far off the grid a note may start and still be on it, in beats (a hundredth of a second at 120). */
const NEAR = 0.02;
const REST: Step = { note: null, velocity: 1, gate: 0.5, chance: 0, repeats: 1 };

export interface ScoreSteps {
  readonly steps: readonly Step[];
  /** Steps a beat. */
  readonly rate: number;
  /** What the sequence is transposed by, whole octaves in semitones. */
  readonly transpose: number;
  /** What of the score isn't in it, in words; empty where all of it is. */
  readonly left: readonly string[];
}

/** A score as steps, at most `most` of them, or why it is none. */
export function scoreSteps(file: MidiFile, most: number): ScoreSteps | { readonly problem: string } {
  const notes = [...file.notes].sort((a, b) => a.tick - b.tick || a.key - b.key);
  if (!notes.length) return { problem: 'it has no notes' };
  if (notes.every((n) => n.channel === DRUMS)) return { problem: 'it is a drum score, and a sequence plays one note a step' };
  const parts = new Set(notes.map((n) => `${n.track} ${n.channel}`)).size;
  if (parts > 1) return { problem: `it has ${parts} parts, and a sequence takes one` };

  const beat = (tick: number) => tick / file.ppq;
  const rate = RATES.find((r) => notes.every((n) => Math.abs(beat(n.tick) - Math.round(beat(n.tick) * r) / r) <= NEAR)) ?? SIXTEENTHS;
  const m = file.meters[0] ?? { numerator: 4, denominator: 4 };
  const bar = Math.max(1, Math.round((m.numerator * 4 * rate) / m.denominator));
  const place = (n: { readonly tick: number }) => Math.round(beat(n.tick) * rate);
  const bars = Math.max(1, Math.ceil(Math.max(beat(file.end) * rate - NEAR * rate, place(notes.at(-1)!) + 1) / bar));
  const kept = Math.min(bars, Math.floor(most / bar));
  const long = kept ? kept * bar : most;

  const steps: Step[] = Array.from({ length: long }, () => REST);
  let [moved, over] = [0, 0];
  const heard = notes.filter((n) => place(n) < long);
  if (!heard.length) return { problem: `its first ${long} steps are rests` };
  for (const n of heard) {
    const i = place(n);
    if (Math.abs(beat(n.tick) * rate - i) > NEAR * rate) moved++;
    // (of notes on one step the lowest, the first in order)
    if (steps[i]!.note !== null) over++;
    else steps[i] = { ...REST, note: n.key - C4, velocity: hundredth((n.velocity / 127) ** 2), gate: Math.max(0.05, hundredth(beat(n.ticks) * rate)) };
  }
  const keys = steps.flatMap((s) => (s.note === null ? [] : [s.note]));
  const [low, high] = [Math.min(...keys), Math.max(...keys)];
  // (the octave nearest to where it is written that puts it all in sight; too wide for that, its middle there)
  const octave = [0, 12, -12, 24, -24, 36, -36, 48, -48].find((o) => low - o >= FLOOR && high - o <= CEIL) ?? 12 * Math.round(((low + high) / 2 - (FLOOR + CEIL) / 2) / 12);
  const count = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
  return {
    steps: steps.map((s) => (s.note === null ? s : { ...s, note: s.note - octave })),
    rate,
    transpose: octave,
    left: [
      ...(kept && kept < bars ? [`only its first ${kept === 1 ? 'bar' : `${kept} bars`} of ${bars}`] : !kept ? [`only its first ${long} steps`] : []),
      ...count(over, 'note above another on its step left out', 'notes above others on their step left out'),
      ...count(moved, 'note moved to the nearest step', 'notes moved to the nearest step'),
    ],
  };
}

const hundredth = (x: number) => Math.round(x * 100) / 100;
