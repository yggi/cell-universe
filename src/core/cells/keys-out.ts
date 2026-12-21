/**
 * A processor of cells over the keys held, its notes played out (decision 188): the keys a chain takes written as its
 * input (`&in` and `&inLevel`, or an older piece's `&held` and `&heldLevel`), its plan made anew at each key struck or
 * let go, the harmony struck there (`struckAnew`, cells#1222), and the notes it plays between two times read off the
 * plan as MIDI keys, so a device plays them. The piece's own voice gives the pitch; its card is not heard. Pure.
 */
import { codeShifts, compileSource, eventsBetween, lastingAt, plan, struckAnew, takeover as cellsTakeover, type Plan, type Played } from '@yggi/cells';
import { withHeldNotes } from '@yggi/cells/edit';
import { resolverOf } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { processorInput } from './events';

/** A note a processor plays out: its MIDI key, its velocity (1 to 127), and when, in the piece's seconds. */
export interface OutNote {
  readonly key: number;
  readonly velocity: number;
  readonly at: number;
  readonly dur: number;
}

const resolve = resolverOf(EMPTY_LAYER);

/**
 * A processor's piece as the keys play it: its stand-in score's `&in` and `&inLevel` resting (the keys held take their
 * place), its clock round and round; null where it reads neither a score's harmony nor the keys held.
 */
export function keysPieceOf(piece: string): { readonly text: string; readonly into: 'in' | 'held' } | null {
  const over = processorInput(piece);
  if (over !== 'score' && over !== 'keys') return null;
  const into = over === 'score' ? 'in' : 'held';
  const lines = piece
    .replace(/\s+$/, '')
    .split('\n')
    .map((l) => {
      if (/^&bar\b/.test(l)) return l.replace(/ laps=\d+/, '');
      if (new RegExp(`^&${into}(?=[\\s=]|$)`).test(l)) return `&${into} ~`;
      if (new RegExp(`^&${into}Level(?=[\\s=]|$)`).test(l)) return `&${into}Level map=amp 0`;
      // (a step begun again at each chord struck, `%&in`: struck anew at each key instead, cells#1222)
      return l.replace(/%&(in|held)\b/g, '');
    });
  return { text: lines.join('\n'), into };
}

/** The plan of a processor over these keys (MIDI keys in the order struck, their velocities 1 to 127), struck at `at` seconds; or why not. */
export function keysPlan(
  piece: { readonly text: string; readonly into: 'in' | 'held' },
  keys: readonly number[],
  velocities: readonly number[],
  at: number,
): Plan | { readonly problem: string } {
  const text = withHeldNotes(piece.text, keys, velocities, piece.into === 'in' ? { into: 'in' } : undefined);
  const r = compileSource(text, undefined, { resolve });
  const errors = r.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length) return { problem: errors.map((d) => d.message).join('; ') };
  return struckAnew(plan(r, codeShifts(r)), [piece.into], at);
}

/** A frequency's MIDI key, the nearest. */
const keyOf = (freq: number): number => Math.round(69 + 12 * Math.log2(freq / 440));

/** A note as MIDI plays it, or none out of MIDI's keys or unheard. */
const outNote = (e: Played, at = e.at): OutNote[] => {
  const key = keyOf(e.freq);
  const level = (e.levels[0]?.level ?? 1) * Math.max(e.gains[0], e.gains[1]);
  if (key < 0 || key > 127 || !(level > 0)) return [];
  return [{ key, velocity: Math.max(1, Math.min(127, Math.round(127 * Math.sqrt(level)))), at, dur: Math.max(0.005, e.dur - (at - e.at)) }];
};

/**
 * A plan taking over from another at `at`, as cells' live player takes over (cells' `takeover`, #1273): a line under
 * `lead` leads from the chord sounding; its lasting notes there struck, but for a tone the one before sounds and this
 * one ties, held on (`keep`); the rest of what sounded let go (`release`); as MIDI keys.
 */
export function takeover(was: Plan | null, next: Plan, at: number): { readonly plan: Plan; readonly strike: OutNote[]; readonly keep: number[]; readonly release: number[] } {
  const t = was ? cellsTakeover(was, next, at) : { plan: next, strike: lastingAt(next, at), keep: [], release: [] };
  const keep = [...new Set(t.keep.filter((n) => n.freq > 0).map((n) => keyOf(n.freq)))];
  const release = [...new Set(t.release.filter((n) => n.freq > 0).map((n) => keyOf(n.freq)))].filter((k) => !keep.includes(k));
  return { plan: t.plan, strike: t.strike.filter((n) => n.freq > 0).flatMap((n) => outNote(n, at)), keep, release };
}

/**
 * The notes a plan starts from `from` up to `to` seconds, as MIDI keys within 0 to 127, each its velocity from its level
 * (`map=amp`'s square law); its lasting notes not among them: a takeover strikes and lets them go (`takeover`).
 */
export function notesOut(p: Plan, from: number, to: number): OutNote[] {
  return eventsBetween(p, from, to)
    .filter((e) => e.at >= from && e.at < to && e.freq > 0 && !e.lasting)
    .flatMap((e) => outNote(e));
}
