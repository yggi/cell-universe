/**
 * A take's knob moves kept on its performance as sweeps (decision 120, #159): each knob's moves written by cells as a
 * line on the piece's grid (`withTake`, cells' decision 126), its values kept on the voicing, and given back to
 * `withTake` on the grid wherever the piece is written again, so a sweep plays at the performance's tempo as it was
 * turned. Nothing of the language is written here: the lines are cells'. Pure.
 */
import { compileSource, type CompileOptions } from '@yggi/cells';
import { withTake, type TakeMove as Moved } from '@yggi/cells/edit';
import type { Sweep } from '../perform/performance';
import { knobCellOf, performancePiece, voiceLine, type CellsPerformance } from './perform';
import type { Take } from './take';

/** Seconds a step of a sweep's grid lasts at `micros` a quarter note: `64n` a 64th of a whole note, `32` a 32nd of a second. */
export function stepSeconds(step: string, micros: number): number | null {
  const n = /^([1-9]\d*)(n?)$/.exec(step);
  if (!n) return null;
  return n[2] ? (4 * micros) / 1e6 / Number(n[1]) : 1 / Number(n[1]);
}

/** A knob's moves in a take: the voice's place in the piece, the knob, each move from the piece's start in seconds. */
export interface KnobTake {
  readonly voice: number;
  readonly knob: string;
  readonly moves: readonly Moved[];
}

/**
 * The knob moves of a take, by voice and knob, in seconds from the piece's start: those turned in place and those a load
 * moved alike. `place` gives a voicing's place among the piece's voices (undefined where it isn't one).
 */
export function knobTakesOf(take: Take, place: (voicing: number) => number | undefined): KnobTake[] {
  const by = new Map<string, { voice: number; knob: string; moves: Moved[] }>();
  for (const m of [...take.moves].sort((a, b) => a.frame - b.frame)) {
    if (!('voicing' in m) || m.voicing === undefined || m.knob === undefined || m.value === undefined) continue;
    const voice = place(m.voicing);
    if (voice === undefined) continue;
    const id = `${voice} ${m.knob}`;
    if (!by.has(id)) by.set(id, { voice, knob: m.knob, moves: [] });
    by.get(id)!.moves.push({ at: m.frame / take.rate, value: m.value });
  }
  return [...by.values()];
}

/** Steps of a grid a lap lasts; null where the grid isn't read or the lap is none. */
function lapSteps(step: string, micros: number, lap: number): number | null {
  const s = stepSeconds(step, micros);
  return s && lap > 0 ? Math.max(1, Math.round(lap / s)) : null;
}

/**
 * A line cut to whole laps, at least one (the last value held to a lap's end), so a sweep comes round with the piece it
 * loops in rather than drifting against it: cells writes a line a step past the last move, rounded up to whole notes.
 */
function lapped(values: readonly number[], lap: number | null): number[] {
  if (!lap || !values.length) return [...values];
  const n = Math.max(1, Math.floor(values.length / lap)) * lap;
  return Array.from({ length: n }, (_, i) => values[Math.min(i, values.length - 1)]!);
}

const compiled = (text: string, compile: CompileOptions) => compileSource(text, undefined, compile);

/**
 * The sweeps of a take's knob moves, written by cells on the piece `p` began as (every knob swept an argument there, at
 * the share it had when the take began); `seconds` the take's length. Each sweep by its voice's place and its knob.
 */
export function sweepsOf(
  p: CellsPerformance,
  takes: readonly KnobTake[],
  seconds: number,
  compile: CompileOptions,
): { readonly sweeps: ReadonlyMap<number, Readonly<Record<string, Sweep>>>; readonly problems: readonly string[] } {
  const sweeps = new Map<number, Record<string, Sweep>>();
  const problems: string[] = [];
  if (!takes.length) return { sweeps, problems };
  const piece = performancePiece(p);
  if ('problem' in piece) return { sweeps, problems: [piece.problem] };
  const result = compiled(piece.text, compile);
  for (const t of takes) {
    // (one knob a call: the line cells writes is the one it returns, by whatever name cells gives it)
    const w = withTake(piece.text, result, { knobs: new Map([[knobCellOf(voiceLine(t.voice), t.knob), t.moves]]) }, { seconds, compile });
    problems.push(...w.problems);
    const [line] = [...w.lines.values()];
    if (!line) continue;
    sweeps.set(t.voice, { ...(sweeps.get(t.voice) ?? {}), [t.knob]: { step: line.step, values: lapped(line.values, lapSteps(line.step, p.micros, piece.lap)) } });
  }
  return { sweeps, problems };
}

/** A sweep's values as moves, a step each, at `micros` a quarter note; none where its grid is one this doesn't read. */
export function sweepMoves(w: Sweep, micros: number): Moved[] {
  const s = stepSeconds(w.step, micros);
  if (s === null) return [];
  const out: Moved[] = [];
  w.values.forEach((value, i) => {
    if (i === 0 || value !== w.values[i - 1]) out.push({ at: i * s, value });
  });
  return out;
}

/**
 * A performance's piece with its voices' sweeps written on it by cells (decision 120): `performancePiece`, then each
 * sweep given to `withTake` as moves on the grid it was kept on. A piece with no sweep is compiled by nobody here.
 */
export function sweptPiece(
  p: CellsPerformance,
  compile: CompileOptions,
): { readonly text: string; readonly lap: number; readonly problems: readonly string[] } | { readonly problem: string } {
  const piece = performancePiece(p);
  if ('problem' in piece) return piece;
  const knobs = new Map<string, Moved[]>();
  let seconds = 0;
  p.voices.forEach((v, i) => {
    for (const [knob, w] of Object.entries(v.sweeps ?? {})) {
      const s = stepSeconds(w.step, p.micros);
      if (s === null) continue;
      knobs.set(knobCellOf(voiceLine(i), knob), sweepMoves(w, p.micros));
      // (to its last step: cells writes a line a step past it, rounded up to whole notes, so as long as it was kept)
      seconds = Math.max(seconds, (w.values.length - 1) * s);
    }
  });
  if (!knobs.size) return { ...piece, problems: [] };
  const w = withTake(piece.text, compiled(piece.text, compile), { knobs }, { seconds, compile });
  return { text: w.text, lap: piece.lap, problems: w.problems };
}
