/**
 * A part of a score taken as a sequence's steps, whole or a few bars of it (decision 205): a bassline or a melody read onto the coarsest grid its notes start on,
 * a chord on one step, a note longer than its step held over the next, as many whole bars as a sequence holds. Its notes are counted from C4, the key a sequence is written
 * over, moved by octaves into what the steps draw (the transposition moves them back), so it sounds where the score has
 * it. What the steps can't hold is said. Pure.
 */
import { scorePartsOf, type ScorePart } from '../midi/parts';
import type { MidiFile, MidiNote } from '../midi/smf';
import { CEIL, FLOOR, NOTES_MOST, REST, type Step } from './steps';

const C4 = 60;
/** General MIDI's drum channel, 0-based. */
const DRUMS = 9;
/** Steps a beat it may be read at, the coarsest first; the fourth where its notes start on none. */
const RATES = [1, 2, 3, 4, 6, 8] as const;
const SIXTEENTHS = 4;
/** How far off the grid a note may start and still be on it, in beats (a hundredth of a second at 120). */
const NEAR = 0.02;

export interface ScoreSteps {
  readonly steps: readonly Step[];
  /** Steps a beat. */
  readonly rate: number;
  /** What the sequence is transposed by, whole octaves in semitones. */
  readonly transpose: number;
  /** What of the score isn't in it, in words; empty where all of it is. */
  readonly left: readonly string[];
}

/** What of a score is taken: one of its parts, and `bars` whole bars from bar `from` (0 its first). */
export interface Snip {
  /** A part's id (`scorePartsOf`). */
  readonly part?: string;
  readonly from?: number;
  readonly bars?: number;
}

const partOf = (n: MidiNote) => `${n.track}:${n.channel}`;

/** The parts a snip may take: all but the drums, which are no one instrument's. */
export const snipParts = (file: MidiFile): ScorePart[] => scorePartsOf(file).filter((p) => !p.drums);

/** A bar of a score in ticks, by its first meter. */
const barTicks = (file: MidiFile) => {
  const m = file.meters[0] ?? { numerator: 4, denominator: 4 };
  return Math.max(1, (m.numerator * 4 * file.ppq) / m.denominator);
};
/** How many bars a score has, the last one that is begun counted. */
export const scoreBars = (file: MidiFile): number =>
  Math.max(1, Math.ceil(file.end / barTicks(file) - NEAR), ...file.notes.map((n) => Math.floor(n.tick / barTicks(file) + NEAR / 4) + 1));

/** A score with but the notes that start in the bars taken, counted from there; how many held on from before are left out. */
function snipped(file: MidiFile, { part, from = 0, bars }: Snip): { readonly file: MidiFile; readonly before: number } {
  const of = part === undefined ? file.notes : file.notes.filter((n) => partOf(n) === part);
  if (!from && bars === undefined) return { file: { ...file, notes: of }, before: 0 };
  const near = NEAR * file.ppq;
  const start = from * barTicks(file);
  const end = bars === undefined ? file.end : Math.min((from + bars) * barTicks(file), Math.max(file.end, start + 1));
  const stop = bars === undefined ? file.end : (from + bars) * barTicks(file);
  return {
    file: {
      ...file,
      end: end - start,
      notes: of
        .filter((n) => n.tick >= start - near && n.tick < stop - near)
        .map((n) => ({ ...n, tick: Math.max(0, n.tick - start), ticks: Math.min(n.ticks, Math.max(1, stop - n.tick)) })),
    },
    before: of.filter((n) => n.tick < start - near && n.tick + n.ticks > start + near).length,
  };
}

/** A score, or what is snipped from it, as steps, at most `most` of them, or why it is none. */
export function scoreSteps(whole: MidiFile, most: number, snip: Snip = {}): ScoreSteps | { readonly problem: string } {
  const { file, before } = snipped(whole, snip);
  const notes = [...file.notes].sort((a, b) => a.tick - b.tick || a.key - b.key);
  if (!notes.length) return { problem: whole.notes.length ? 'nothing starts in the bars taken' : 'it has no notes' };
  if (notes.every((n) => n.channel === DRUMS)) return { problem: 'it is a drum score, and a sequence plays one instrument' };
  const parts = new Set(notes.map(partOf)).size;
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
  const longer = new Set<number>();
  const heard = notes.filter((n) => place(n) < long);
  if (!heard.length) return { problem: `its first ${long} steps are rests` };
  for (const n of heard) {
    const i = place(n);
    if (Math.abs(beat(n.tick) * rate - i) > NEAR * rate) moved++;
    const [s, note] = [steps[i]!, n.key - C4];
    const [velocity, gate] = [hundredth((n.velocity / 127) ** 2), Math.max(0.05, hundredth(beat(n.ticks) * rate))];
    // (a step's notes are as loud and as long as each other: the loudest, the longest)
    if (!s.notes.length) steps[i] = { ...REST, notes: [note], velocity, gate };
    else if (s.notes.includes(note)) continue;
    else if (s.notes.length === NOTES_MOST) over++;
    else {
      if (Math.abs(gate - s.gate) > NEAR * rate) longer.add(i);
      steps[i] = { ...s, notes: [...s.notes, note], velocity: Math.max(s.velocity, velocity), gate: Math.max(s.gate, gate) };
    }
  }
  const keys = steps.flatMap((s) => s.notes);
  const [low, high] = [Math.min(...keys), Math.max(...keys)];
  // (the octave nearest to where it is written that puts it all in sight; too wide for that, its middle there)
  const octave = [0, 12, -12, 24, -24, 36, -36, 48, -48].find((o) => low - o >= FLOOR && high - o <= CEIL) ?? 12 * Math.round(((low + high) / 2 - (FLOOR + CEIL) / 2) / 12);
  const count = (n: number, one: string, many: string) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
  return {
    steps: steps.map((s) => ({ ...s, notes: s.notes.map((n) => n - octave) })),
    rate,
    transpose: octave,
    left: [
      ...(kept && kept < bars ? [`only its first ${kept === 1 ? 'bar' : `${kept} bars`} of ${bars}`] : !kept ? [`only its first ${long} steps`] : []),
      ...count(before, 'note held on from the bar before left out', 'notes held on from the bar before left out'),
      ...count(over, 'note above six others on its step left out', 'notes above six others on their step left out'),
      ...count(longer.size, 'chord held as long as its longest note', 'chords held as long as their longest notes'),
      ...count(moved, 'note moved to the nearest step', 'notes moved to the nearest step'),
    ],
  };
}

const hundredth = (x: number) => Math.round(x * 100) / 100;
