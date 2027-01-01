/**
 * The sequence of a sequencer written in cells, read as steps and written back: cells' own Sequencer holds a step's note,
 * velocity, gate, chance and ratchet each in a braid left free (its decision 143, `docs/language/processors.md`
 * @ v0.44.0), a device its core, whose cells have lost their names. So each braid is known by what the compiled piece
 * does with it (the line whose length, chance and strikes other lines give is the notes), never by its name, and is
 * rewritten in its place by cells (`withHeld`). A piece written otherwise has no steps to show, and why is said. Pure.
 */
import { compileSource } from '@yggi/cells';
import { controlsOf, withHeld, type Control } from '@yggi/cells/edit';
import { freeKeyOf, type FaceParam } from '../perform/face';
import { NOTES_MOST, type Step } from '../perform/steps';

/** The most steps a sequence is given here, as many as fifth's. */
export const STEPS_MOST = 32;

export interface Sequence {
  readonly steps: readonly Step[];
  /** Steps a beat. */
  readonly rate: number;
  /** Its other controls that are numbers (its rate, swing and transposition), by their place among the piece's. */
  readonly params: readonly FaceParam[];
}

type Compiled = ReturnType<typeof compileSource>;
type Cell = Compiled['cells'] extends ReadonlyMap<string, infer C> ? C : never;

interface Read {
  readonly compiled: Compiled;
  readonly controls: readonly Control[];
  readonly notes: Notes;
  readonly gate?: Lane;
  readonly chance?: Lane;
  readonly ratchet?: Lane & { readonly name: string };
  readonly velocity?: Lane;
  readonly rate: number;
}
interface Lane {
  readonly control: Control;
  /** A value a step; null, a rest. */
  readonly values: readonly (number | null)[];
}
/** The notes: each step's, and for how many steps as written it is held (`0@3`, `0 _ _`). */
interface Notes {
  readonly control: Control;
  readonly values: readonly (readonly number[])[];
  readonly long: readonly number[];
}

/** A braid's steps one by one; undefined where it is written as steps can't show (a chord, a subsequence, a choice). */
function laneOf(c: Cell | undefined, controls: readonly Control[]): Lane | undefined {
  const control = controls.find((x) => x.cell === c?.name && x.key === 'braid' && x.written);
  if (!c || !control || !Array.isArray(c.units)) return undefined;
  const values: (number | null)[] = [];
  for (const u of c.units) {
    const plain = u.subdivide === 1 && u.elongate === 1;
    if (!plain || (u.atom.kind !== 'note' && u.atom.kind !== 'rest') || (u.atom.kind === 'note' && u.atom.alter !== 0)) return undefined;
    const value = u.atom.kind === 'note' ? u.atom.value : null;
    for (let i = 0; i < u.repeat; i++) values.push(value);
  }
  return values.length ? { control, values } : undefined;
}

/** A line's notes step by step, chords and notes held among them; undefined where one is written as steps can't show. */
function notesOf(c: Cell, controls: readonly Control[]): Notes | undefined {
  const control = controls.find((x) => x.cell === c.name && x.key === 'braid' && x.written);
  if (!control || !Array.isArray(c.units)) return undefined;
  const values: (readonly number[])[] = [];
  const long: number[] = [];
  for (const u of c.units) {
    const a = u.atom;
    if (u.subdivide !== 1 || !Number.isInteger(u.elongate)) return undefined;
    if (a.kind === 'note' ? a.alter !== 0 || a.pitched : a.kind === 'chord' ? a.alters.some((x: number) => x) || a.pitched?.some((x: boolean) => x) || a.levels : a.kind !== 'rest')
      return undefined;
    const notes: number[] = a.kind === 'note' ? [a.value] : a.kind === 'chord' ? [...new Set<number>(a.notes)].sort((x, y) => x - y) : [];
    if (notes.length > NOTES_MOST) return undefined;
    for (let i = 0; i < u.repeat; i++)
      for (let k = 0; k < u.elongate; k++) {
        values.push(k ? [] : notes);
        long.push(k || !notes.length ? 1 : u.elongate);
      }
  }
  return values.length ? { control, values, long } : undefined;
}

/**
 * A line's steps a beat: what it, and each line it steps by, writes on its way to its meter. Not the piece's own `rate`,
 * which counts from the line's clock: under a meter with a swing, moved or not, that clock is `bar:pulse*4` and the rate 1.
 */
function rateOf(line: Cell, { cells }: Compiled): number {
  let rate = 1;
  const seen = new Set<string>();
  for (let c: Cell | undefined = line; c && !seen.has(c.name);) {
    seen.add(c.name);
    const step: Cell['step'] = c.step;
    // (a line at a rate of its own: its clock is itself)
    if (!step) return c === line ? line.rate : rate;
    for (const { op, n } of step.chain) rate = op === '×' ? rate * n : rate / n;
    if (step.tap) return rate;
    c = cells.get(step.driver);
  }
  return rate;
}

function read(text: string): Read | { readonly problem: string } {
  const compiled = compileSource(text);
  if (!compiled.ok) return { problem: 'cells can’t read it' };
  const controls = controlsOf(compiled, text);
  const cells = [...compiled.cells.values()];
  const of = (name: string | undefined) => laneOf(name === undefined ? undefined : compiled.cells.get(name), controls);
  // the notes: a braid left free that steps, and that no other line reads as its length, chance, strikes or level
  const free = cells.filter((c) => c.step && controls.some((x) => x.cell === c.name && x.key === 'braid'));
  const lines = free.filter((c) => c.chanceFrom !== undefined || c.paramCells?.legato || c.units.some((u) => u.subdivideBy !== undefined));
  if (lines.length !== 1) return { problem: lines.length ? 'it has more than one line of notes' : 'it has no steps left free' };
  const line = lines[0]!;
  const notes = notesOf(line, controls);
  if (!notes) return { problem: 'its notes are written in a way steps don’t show (a choice, steps within a step)' };
  const strikes = [...new Set(line.units.flatMap((u) => (u.subdivideBy === undefined ? [] : [u.subdivideBy])))];
  if (strikes.length > 1) return { problem: 'its steps are struck by more than one count' };
  const driver = (c: Cell) => (c.step && 'driver' in c.step ? c.step.driver : undefined);
  const velocity = free.find((c) => c !== line && c.map && driver(c) === driver(line));
  const [gate, chance, ratchet, level] = [of(line.paramCells?.legato?.factors[0]), of(line.chanceFrom), of(strikes[0]), laneOf(velocity, controls)];
  return {
    compiled,
    controls,
    notes,
    ...(gate ? { gate } : {}),
    ...(chance ? { chance } : {}),
    ...(ratchet ? { ratchet: { ...ratchet, name: strikes[0]! } } : {}),
    ...(level ? { velocity: level } : {}),
    rate: rateOf(line, compiled),
  };
}

/** What a control that is a number is called: what it sets, in a performer's word. */
const nameOf = (c: Control): string => (c.key === 'by' ? 'rate' : c.key === 'value' && c.lo < 0 && c.hi > 0 ? 'transpose' : c.key);
/** A rate is a whole number of steps a beat: anything between steps off the grid. */
const stepOf = (c: Control): number => (c.key === 'by' ? 1 : c.key === 'swing' ? 0.01 : c.step);

/** A piece's sequence, or why it has none to show. */
export function sequenceOf(text: string): Sequence | { readonly problem: string } {
  const r = read(text);
  if ('problem' in r) return r;
  const n = Math.max(...[r.notes, r.gate, r.chance, r.ratchet, r.velocity].map((l) => l?.values.length ?? 1));
  const at = (l: Lane | undefined, i: number, rest: number) => l?.values[i % l.values.length] ?? rest;
  for (const l of [r.notes, r.gate, r.chance, r.ratchet, r.velocity]) if (l && n % l.values.length) return { problem: 'its lanes come round at lengths of their own' };
  const longAt = (i: number) => r.notes.long[i % r.notes.long.length]!;
  if (Array.from({ length: n }, (_, i) => i).some((i) => longAt(i) > 1 && at(r.ratchet, i, 1) !== 1)) return { problem: 'a step held over others is struck several times' };
  return {
    steps: Array.from({ length: n }, (_, i) => ({
      notes: r.notes.values[i % r.notes.values.length]!,
      velocity: at(r.velocity, i, 1),
      gate: at(r.gate, i, 1) * longAt(i),
      chance: at(r.chance, i, 0),
      repeats: at(r.ratchet, i, 1),
    })),
    rate: r.rate,
    params: r.controls
      .filter((c) => c.scale !== 'text' && c.written)
      .map((c) => ({
        name: String(c.index),
        label: nameOf(c),
        domain: { kind: 'range', lo: c.lo, hi: c.hi, step: stepOf(c), ...(c.unit ? { unit: c.unit } : {}) },
        value: c.value,
        rest: nameOf(c) === 'transpose' ? 0 : c.value,
      })),
  };
}

const number = (x: number): string => String(Number(x.toFixed(3))).replace(/^(-?)0\./, '$1.');

/** What a sequence's piece is set to: its steps, and its controls by their place among the piece's. */
export interface SequenceSet {
  readonly steps?: readonly Step[];
  readonly params?: Readonly<Record<string, number>>;
}

/** Its controls as they are set, by place. */
function heldBy(r: Read, set: SequenceSet): Map<number, number | string> {
  const held = new Map<number, number | string>();
  const { steps } = set;
  if (steps?.length) {
    // (a hit reads its count of strikes at the step, as cells writes a sequencer's: decision 143)
    const hit = r.ratchet ? `*&${r.ratchet.name}?` : '?';
    const lane = (l: Lane | undefined, of: (s: Step) => number) => l && held.set(l.control.index, steps.map((s) => number(of(s))).join(' '));
    held.set(
      r.notes.control.index,
      steps.map((s) => (!s.notes.length ? '~' : `${s.notes.length > 1 ? `[${s.notes.map(number).join(',')}]` : number(s.notes[0]!)}${hit}`)).join(' '),
    );
    lane(r.gate, (s) => s.gate);
    lane(r.chance, (s) => s.chance);
    lane(r.ratchet, (s) => s.repeats);
    lane(r.velocity, (s) => s.velocity);
  }
  for (const [index, value] of Object.entries(set.params ?? {})) held.set(Number(index), value);
  return held;
}

/** A piece with its steps, and any of its controls, set: the rest as it is written. */
export function withSequence(text: string, set: SequenceSet): string {
  const r = read(text);
  return 'problem' in r ? text : withHeld(text, r.compiled, heldBy(r, set));
}

/** The same as the values of a feature where the piece is used (decision 186), each by its control's name. */
export function sequenceValues(text: string, set: SequenceSet): Readonly<Record<string, number | string>> {
  const r = read(text);
  if ('problem' in r) return {};
  const held = heldBy(r, set);
  return Object.fromEntries(r.controls.flatMap((c) => (held.has(c.index) ? [[freeKeyOf(c, r.controls), held.get(c.index)!]] : [])));
}

/** As many steps as asked: fewer cut from the end, more the sequence come round again, as it is heard. */
export const stepsLong = (steps: readonly Step[], n: number): Step[] =>
  steps.length ? Array.from({ length: Math.max(1, Math.min(STEPS_MOST, Math.round(n))) }, (_, i) => steps[i % steps.length]!) : [];

/** The step heard where the clock stands, in ticks since its start, 24 a beat; undefined while it stands. */
export const stepAt = (s: Pick<Sequence, 'steps' | 'rate'>, ticks: number | undefined): number | undefined =>
  ticks === undefined || !s.steps.length ? undefined : Math.floor((ticks / 24) * s.rate + 1e-6) % s.steps.length;

/** What a hand draws on a sequence: its steps, its controls by place, or how many steps it has. */
export interface Drawn extends SequenceSet {
  readonly long?: number;
}

/** A sequence as it is once drawn on: shown so until its piece is written. */
export function drawnOn(s: Sequence, drawn: Drawn): Sequence {
  const steps = drawn.long === undefined ? drawn.steps : stepsLong(s.steps, drawn.long);
  return { ...s, params: s.params.map((x) => (drawn.params?.[x.name] === undefined ? x : { ...x, value: drawn.params[x.name]! })), ...(steps ? { steps } : {}) };
}

/** A pattern taken from a score, as drawn on a sequence: its steps, at their rate and transposition. */
export function takenBy(s: Sequence, got: { readonly steps: readonly Step[]; readonly rate: number; readonly transpose: number }): Drawn {
  const set: Record<string, number> = { rate: got.rate, transpose: got.transpose };
  return { steps: got.steps, params: Object.fromEntries(s.params.flatMap((p) => (set[p.label] === undefined ? [] : [[p.name, set[p.label]!]]))) };
}

/** A sequence whole, as its piece is set to it. */
export const setTo = (s: Sequence): SequenceSet => ({ steps: s.steps, params: Object.fromEntries(s.params.map((p) => [p.name, Number(p.value)])) });
