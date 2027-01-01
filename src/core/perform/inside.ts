// What a processor of events holds as a play passes through it (cell-universe#442): the notes given to it where it plays
// them its own way (an arpeggiator's, a euclid's), the chord it gives where that is what it makes. Read from its notes in
// and out, not from what it is called, so a processor of anyone's says it alike. Pure: a stage asks it each frame.
import { chordOf, type ReadChord } from '@yggi/cells/repository';

/** A note in seconds as it plays, its MIDI key. */
export interface KeyNote {
  readonly key: number;
  readonly start: number;
  readonly end: number;
}

/** How long a note lights the wire it passes on at least, seconds: one shorter (a drum's, an arpeggio's) is seen too. */
export const LIT_S = 0.12;

/** Notes as a wire shows them pass: none shorter than `LIT_S`. */
export const lasting = <T extends { readonly start: number; readonly end: number }>(notes: readonly T[]): T[] =>
  notes.map((n) => ({ ...n, end: Math.max(n.end, n.start + LIT_S) }));

/** What a processor shows of itself: the notes it is given (`held`), or those it gives (`chord`). */
export type Inside = 'held' | 'chord';

const byStart = (notes: readonly KeyNote[]) => [...notes].sort((a, b) => a.start - b.start || a.key - b.key);

/** The most notes sounding at once; one that starts as another ends doesn't sound with it, nor over its last hundredth (legato). */
function widest(notes: readonly KeyNote[]): number {
  const SLACK = 0.01;
  const ends: number[] = [];
  let most = 0;
  for (const n of byStart(notes)) {
    for (let i = ends.length - 1; i >= 0; i--) if (ends[i]! <= n.start + SLACK) ends.splice(i, 1);
    ends.push(n.end);
    most = Math.max(most, ends.length);
  }
  return most;
}

/** Whether what it gives is what it was given, every note moved by as much. */
function moved(given: readonly KeyNote[], made: readonly KeyNote[]): boolean {
  if (given.length !== made.length) return false;
  const a = byStart(given);
  const b = byStart(made);
  return a.every((n, i) => Math.abs(n.start - b[i]!.start) < 0.01 && b[i]!.key - n.key === b[0]!.key - a[0]!.key);
}

/**
 * What a processor shows, by its notes in and out: the chord it gives where it gives three notes or more at once and no
 * fewer than it was given; the notes it holds where it gives fewer at once, or strikes more often; nothing where it
 * passes them on, moved or as they were.
 */
export function insideOf(given: readonly KeyNote[], made: readonly KeyNote[]): Inside | undefined {
  if (!given.length || !made.length || moved(given, made)) return undefined;
  const into = widest(given);
  const out = widest(made);
  if (out >= 3 && out >= into) return 'chord';
  return out < into || made.length > given.length ? 'held' : undefined;
}

/** The keys sounding at a second, low to high: laid out once, asked of each frame. */
export function keysAt(notes: readonly KeyNote[]): (t: number) => readonly number[] {
  const all = byStart(notes);
  const longest = Math.max(0, ...all.map((n) => n.end - n.start));
  return (t) => {
    // (the last note begun by t, then back while one begun earlier could still sound)
    let lo = 0;
    let hi = all.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (all[mid]!.start <= t) lo = mid + 1;
      else hi = mid;
    }
    const on = new Set<number>();
    for (let i = lo - 1; i >= 0 && all[i]!.start >= t - longest; i--) if (all[i]!.end > t) on.add(all[i]!.key);
    return [...on].sort((a, b) => a - b);
  };
}

const ROOTS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
/** cells' names of a chord's quality as a chart writes them; the rest are written as cells names them. */
const QUALITY: Readonly<Record<string, string>> = { major: '', minor: 'm', diminished: 'dim', augmented: 'aug', m7b5: 'm7♭5', m7b9: 'm7♭9', m7b5b9: 'm7♭5♭9' };
const written = (c: ReadChord) => `${ROOTS[c.root]}${QUALITY[c.quality] ?? c.quality}`;

/** The chord some keys make, as a chart names it (`Am7`, `C/E` with another note than its root below); undefined where cells reads none, or fewer than three notes. */
export function chordName(keys: readonly number[]): string | undefined {
  const pc = (k: number) => ((k % 12) + 12) % 12;
  const pcs = new Set(keys.map(pc));
  if (pcs.size < 3) return undefined;
  const bass = pc(Math.min(...keys));
  const chord = chordOf(pcs, bass);
  if (!chord) return undefined;
  return written(chord) + (chord.root === bass ? '' : `/${ROOTS[bass]}`);
}

/** A key by its note and octave, middle C C4, spelt as a chord's root is. */
export const keyWord = (key: number): string => `${ROOTS[((key % 12) + 12) % 12]}${Math.floor(key / 12) - 1}`;
