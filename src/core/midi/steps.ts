/**
 * A drum score as a step sequencer's grid (decision 118): its drums the rows, its sixteenths the steps, each step a hit
 * of a velocity or a rest. Read from a score whose notes are all General MIDI's drums (channel 10) and written back as
 * one, so a pattern is an ordinary score page, played on whatever plays its drums. A note between two steps is read on
 * the nearer and said, since writing the grid back moves it there. Pure.
 */
import { GM_DRUMS } from '../devices/drums';
import { writeMidi, type MidiFile } from './smf';

/** General MIDI's drum channel, 0-based. */
const DRUMS = 9;

export interface StepRow {
  readonly key: number;
  readonly label: string;
  /** A velocity a step, 0 a rest. */
  readonly hits: readonly number[];
}

export interface DrumSteps {
  readonly ppq: number;
  /** Microseconds a quarter note. */
  readonly micros: number;
  readonly meter: { readonly numerator: number; readonly denominator: number };
  /** Sixteenths a bar. */
  readonly perBar: number;
  readonly steps: number;
  readonly rows: readonly StepRow[];
  /** Notes read onto the nearer step: writing the grid back moves them there. */
  readonly moved: number;
}

/** A drum's name: General MIDI's, else its key. */
export const drumLabel = (key: number): string => GM_DRUMS.find((d) => d.key === key)?.label ?? `Key ${key}`;

/** Whether a score is drums alone: notes, and every one on General MIDI's drum channel. */
export const isDrumScore = (file: MidiFile): boolean => file.notes.length > 0 && file.notes.every((n) => n.channel === DRUMS);

/** A sixteenth, in ticks. */
const sixteenth = (ppq: number): number => ppq / 4;

/**
 * A drum score as a grid: a row for each of `keys` (the kit's drums, in that order) and for each other drum it plays,
 * after them by key; whole bars, at least one, the score's length rounded up.
 */
export function drumSteps(file: MidiFile, keys: readonly number[] = []): DrumSteps {
  const m = file.meters[0];
  const meter = m ? { numerator: m.numerator, denominator: m.denominator } : { numerator: 4, denominator: 4 };
  const perBar = Math.max(1, Math.round((meter.numerator * 16) / meter.denominator));
  const step = sixteenth(file.ppq);
  const last = file.notes.reduce((e, n) => Math.max(e, Math.round(n.tick / step) + 1), 0);
  const bars = Math.max(1, Math.ceil(Math.max(Math.round(file.end / step), last) / perBar));
  const steps = bars * perBar;
  const played = [...new Set(file.notes.map((n) => n.key))].filter((k) => !keys.includes(k)).sort((a, b) => a - b);
  const order = [...new Set(keys), ...played];
  const hits = new Map(order.map((k) => [k, new Array<number>(steps).fill(0)]));
  let moved = 0;
  for (const n of file.notes) {
    const at = Math.round(n.tick / step);
    if (Math.abs(at * step - n.tick) > 1e-6) moved++;
    const row = hits.get(n.key)!;
    if (at < steps) row[at] = Math.max(row[at]!, n.velocity);
  }
  return {
    ppq: file.ppq,
    micros: file.tempos[0]?.micros ?? 500000,
    meter,
    perBar,
    steps,
    rows: order.map((key) => ({ key, label: drumLabel(key), hits: hits.get(key)! })),
    moved,
  };
}

/** A step struck at `velocity`, or rested where it was struck. */
export function toggled(s: DrumSteps, key: number, at: number, velocity = 100): DrumSteps {
  return {
    ...s,
    rows: s.rows.map((r) => (r.key === key ? { ...r, hits: r.hits.map((v, i) => (i === at ? (v ? 0 : velocity) : v)) } : r)),
  };
}

/** The grid at `bars` bars: cut, or its bars repeated to fill. */
export function withBars(s: DrumSteps, bars: number): DrumSteps {
  const steps = Math.max(1, Math.round(bars)) * s.perBar;
  return { ...s, steps, rows: s.rows.map((r) => ({ ...r, hits: Array.from({ length: steps }, (_, i) => r.hits[i % r.hits.length] ?? 0) })) };
}

/** A grid as a drum score: each hit a sixteenth on channel 10, the file its steps long. */
export function drumMidi(s: DrumSteps, name?: string): Uint8Array {
  const step = sixteenth(s.ppq);
  const notes = s.rows.flatMap((r) => r.hits.flatMap((v, i) => (v ? [{ channel: DRUMS, key: r.key, velocity: v, tick: i * step, ticks: step }] : [])));
  return writeMidi({ ppq: s.ppq, micros: s.micros, meter: s.meter, notes, end: s.steps * step, ...(name ? { name } : {}) });
}
