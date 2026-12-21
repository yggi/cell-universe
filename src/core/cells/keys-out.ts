/**
 * A processor of cells over the keys held, its notes played out (decision 188): the keys a chain takes written as its
 * input (`&in` and `&inLevel`, or an older piece's `&held` and `&heldLevel`), its plan made anew at each key struck or
 * let go, the harmony struck there (`struckAnew`, cells#1222), and the notes it plays between two times read off the
 * plan as MIDI keys, so a device plays them. The piece's own voice gives the pitch; its card is not heard. Pure.
 */
import { codeShifts, compileSource, eventsBetween, plan, struckAnew, type Plan, type Played } from '@yggi/cells';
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

/** How far back a lasting note may have begun: a line stepped by the keys held is struck again every ten minutes. */
const LASTING_BACK = 601;

/**
 * The lasting notes under way at `at` (cells#1234): those of the lines the keys held step, one step that lasts till a
 * takeover. As cells' live player reads them where a piece takes over (its `lastingAt`, not exported).
 */
export function lastingUnder(p: Plan, at: number): Played[] {
  const tracks = p.tracks.filter((t) => p.result.clocks.get(t.clock)?.held);
  if (!tracks.length) return [];
  // (read once a plan and a ten minutes' reach: cells takes some 400 ms to lay a lasting note, cells#1274)
  const from = Math.max(0, at - LASTING_BACK);
  const was = LASTING.get(p);
  const all =
    was && was.from <= from && was.to >= at + 1e-6
      ? was.notes
      : eventsBetween({ ...p, tracks, drones: [] }, from, from + LASTING_BACK, true).filter((e) => e.lasting && e.freq > 0);
  if (all !== was?.notes) LASTING.set(p, { from, to: from + LASTING_BACK, notes: all });
  return all.filter((e) => e.at <= at + 1e-6 && e.at + e.dur > at);
}
const LASTING = new WeakMap<Plan, { readonly from: number; readonly to: number; readonly notes: readonly Played[] }>();

/**
 * A plan taking over from another at `at`, as cells' live player takes over (cells#1243, #1244): a line under `lead`
 * leads from the chord sounding; its lasting notes there struck, but for a tone the one before sounds and this one ties,
 * held on (`keep`); the rest of what sounded let go (`release`).
 */
export function takeover(was: Plan | null, next: Plan, at: number): { readonly plan: Plan; readonly strike: OutNote[]; readonly keep: number[]; readonly release: number[] } {
  const before = was ? lastingUnder(was, at) : [];
  const by = new Map<string, number[]>();
  for (const w of before) if (w.output) by.set(w.output, [...(by.get(w.output) ?? []), 69 + 12 * Math.log2(w.freq / 440)]);
  const led = by.size ? new Map([...by].map(([o, notes]) => [o, { at, notes }])) : undefined;
  const p = led ? { ...next, led } : next;
  const keep: number[] = [];
  const strike: OutNote[] = [];
  for (const n of lastingUnder(p, at)) {
    const on = n.ties ? before.find((w) => Math.abs(1200 * Math.log2(w.freq / n.freq)) < 1) : undefined;
    if (on) keep.push(keyOf(on.freq));
    else strike.push(...outNote(n, at));
  }
  const release = [...new Set(before.map((w) => keyOf(w.freq)))].filter((k) => !keep.includes(k));
  return { plan: p, strike, keep, release };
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
