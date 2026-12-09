/**
 * A recording's sections and its hull (decisions 100 and 104): vertical marks along its time cut it into sections, each
 * on (a slice) or off (dead, left out); the first mark dragged in from either side is a trim, its outer section off,
 * any other a chop that splits a section in two, both keeping its state.
 * The hull is one set of control points: each section's two edge points, locked to its marks and moved only in level
 * (silent at an edge is a fade), and points between them, free in time; the overall gain lifts them all. A tap on the
 * level rail fades in or out near a slice's ends and ducks in between; a point that changes nothing is let go.
 * What they make is a recipe's trim, fades and envelope when one section is on, and a slice's recipe per on section when
 * more are; the format is the recipe's as it was. Each section carries what its slice does on top (decision 118): its
 * gain, reverse, normalise, effect and fade curves, kept by both halves of a chop and by the slice that stays on a merge.
 */

import type { EnvelopePoint, Recipe } from '../format/library';
import { envelopeAt, shaped } from '../audio/render';

/** An edge's level when it is silence: the slice fades in or out to its first or last point. */
export const SILENT = -Infinity;

/**
 * What a slice does on top of its stretch and its hull (decision 118): a recipe's own edits (gain, reverse, normalise,
 * effect, fade curves) and a de-click, its least fade in and out, frames.
 */
export interface SliceOwn extends Omit<Recipe, 'start' | 'end' | 'fadeIn' | 'fadeOut' | 'envelope' | 'channels' | 'pan'> {
  readonly declick?: readonly [number, number];
}

/** A section between two marks: on (a slice) or off (dead), with its edges' levels in dB (0 when absent, `SILENT`) and its slice's own edits. */
export interface Section {
  readonly on: boolean;
  readonly startDb?: number;
  readonly endDb?: number;
  readonly own?: SliceOwn;
}

/** Marks in frames, strictly inside the recording and in order; one section more than marks. */
export interface Sections {
  readonly marks: readonly number[];
  readonly parts: readonly Section[];
}

/** A section where it falls, frames. */
export interface SectionSpan extends Section {
  readonly index: number;
  readonly from: number;
  readonly to: number;
}

/** The whole recording, one section, on. */
export const whole: Sections = { marks: [], parts: [{ on: true }] };

const part = (on: boolean, startDb?: number, endDb?: number, own?: SliceOwn): Section => ({
  on,
  ...(startDb !== undefined && startDb !== 0 ? { startDb } : {}),
  ...(endDb !== undefined && endDb !== 0 ? { endDb } : {}),
  ...(own && Object.keys(own).length ? { own } : {}),
});

/** A recipe's own edits, as a slice carries them: everything but its trim, its hull and its channels. */
export function ownOf(recipe: Recipe): SliceOwn {
  const { start: _s, end: _e, fadeIn: _i, fadeOut: _o, envelope: _v, channels: _c, pan: _p, ...own } = recipe;
  return Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined && v !== false && v !== 0)) as SliceOwn;
}

/** A section's own edits changed: a key set, or taken off by `undefined`. */
export function withOwn(s: Sections, i: number, patch: Partial<Record<keyof SliceOwn, unknown>>): Sections {
  const p = s.parts[i];
  if (!p) return s;
  const own = Object.fromEntries(
    Object.entries({ ...p.own, ...patch }).filter(
      ([, v]) => v !== undefined && v !== false && v !== 0 && !(typeof v === 'object' && v && !Array.isArray(v) && !Object.keys(v).length),
    ),
  ) as SliceOwn;
  return { marks: s.marks, parts: s.parts.map((q, k) => (k === i ? part(q.on, q.startDb, q.endDb, own) : q)) };
}

/** Each section where it falls. */
export function spansOf(s: Sections, frames: number): SectionSpan[] {
  const edges = [0, ...s.marks, frames];
  return s.parts.map((p, i) => ({ ...p, index: i, from: edges[i]!, to: edges[i + 1]! }));
}

/** The sections that are on, in order: each a slice. */
export const onSpans = (s: Sections, frames: number): SectionSpan[] => spansOf(s, frames).filter((p) => p.on);

/** From the first on section's start to the last's end; none when every section is off. */
export function trimOf(s: Sections, frames: number): [number, number] | undefined {
  const on = onSpans(s, frames);
  return on.length ? [on[0]!.from, on.at(-1)!.to] : undefined;
}

/**
 * A mark added at a frame: the section it falls in split in two, both keeping its state, the two new edges at `level`
 * dB (the hull's there). Dragged in from a `side` onto the end section of that side while it is on, it is a trim: the
 * part towards that end turned off, the edges kept on the part that stays. Nothing changes at an end or on a mark.
 */
export function addMark(s: Sections, frames: number, at: number, side?: 'start' | 'end', level = 0): Sections {
  const f = Math.round(at);
  if (f <= 0 || f >= frames || s.marks.includes(f)) return s;
  const i = s.marks.filter((m) => m < f).length;
  const p = s.parts[i]!;
  let pair: [Section, Section] = [part(p.on, p.startDb, level, p.own), part(p.on, level, p.endDb, p.own)];
  if (p.on && side === 'start' && i === 0) pair = [part(false, undefined, undefined, p.own), part(true, p.startDb, p.endDb, p.own)];
  if (p.on && side === 'end' && i === s.marks.length) pair = [part(true, p.startDb, p.endDb, p.own), part(false, undefined, undefined, p.own)];
  return { marks: [...s.marks.slice(0, i), f, ...s.marks.slice(i)], parts: [...s.parts.slice(0, i), ...pair, ...s.parts.slice(i + 1)] };
}

/** Marks added at frames, each a chop. */
export const addMarks = (s: Sections, frames: number, at: readonly number[]): Sections => at.reduce((acc, f) => addMark(acc, frames, f), s);

/** A mark taken off: its two sections one, on if either was, with the start of the first on and the end of the last, and the first on's own edits. */
export function removeMark(s: Sections, i: number): Sections {
  if (i < 0 || i >= s.marks.length) return s;
  const a = s.parts[i]!;
  const b = s.parts[i + 1]!;
  const merged = part(a.on || b.on, a.on ? a.startDb : b.startDb, b.on ? b.endDb : a.endDb, a.on || !b.on ? a.own : b.own);
  return { marks: s.marks.filter((_, k) => k !== i), parts: [...s.parts.slice(0, i), merged, ...s.parts.slice(i + 2)] };
}

/** A mark moved, kept a frame clear of its neighbours, so the order never changes under a finger. */
export function moveMark(s: Sections, frames: number, i: number, at: number): Sections {
  if (i < 0 || i >= s.marks.length) return s;
  const lo = (s.marks[i - 1] ?? 0) + 1;
  const hi = (s.marks[i + 1] ?? frames) - 1;
  if (lo > hi) return s;
  const f = Math.min(hi, Math.max(lo, Math.round(at)));
  return { marks: s.marks.map((m, k) => (k === i ? f : m)), parts: s.parts };
}

/** A section turned on or off. */
export function toggle(s: Sections, i: number): Sections {
  const p = s.parts[i];
  return p ? { marks: s.marks, parts: s.parts.map((q, k) => (k === i ? { ...q, on: !q.on } : q)) } : s;
}

/** A section's edge set to a level, dB (`SILENT` for a fade). */
export function setEdge(s: Sections, i: number, which: 'start' | 'end', db: number): Sections {
  const p = s.parts[i];
  if (!p) return s;
  const next = which === 'start' ? part(p.on, db, p.endDb, p.own) : part(p.on, p.startDb, db, p.own);
  return { marks: s.marks, parts: s.parts.map((q, k) => (k === i ? next : q)) };
}

/** Every edge at full: no fade, no level of its own. */
export const flat = (s: Sections): Sections => ({ marks: s.marks, parts: s.parts.map((p) => part(p.on, undefined, undefined, p.own)) });

/**
 * The sections trimmed to `[start, end]`: everything outside off behind a mark at each end that is not the recording's,
 * the marks inside kept with their sections' states; a section brought in from outside the old trim on, with the own
 * edits of the slice nearest it, and the old trim's own marks gone.
 */
export function trimmed(s: Sections, frames: number, start: number, end: number): Sections {
  const a = Math.max(0, Math.min(frames - 1, Math.round(start)));
  const b = Math.max(a + 1, Math.min(frames, Math.round(end)));
  const old = trimOf(s, frames) ?? [0, frames];
  const spans = spansOf(s, frames);
  const on = spans.filter((p) => p.on);
  const inner = s.marks.filter((m) => m > a && m < b && m !== old[0] && m !== old[1]);
  const marks = [...(a > 0 ? [a] : []), ...inner, ...(b < frames ? [b] : [])];
  const edges = [0, ...marks, frames];
  const out: Section[] = [];
  for (let i = 0; i <= marks.length; i++) {
    const from = edges[i]!;
    const to = edges[i + 1]!;
    if (to <= a || from >= b) {
      out.push(part(false));
      continue;
    }
    const mid = (from + to) / 2;
    const was = spans.find((p) => mid >= p.from && mid < p.to);
    const near = mid < old[0] ? on[0] : on.at(-1);
    out.push(was && was.from >= old[0] && was.to <= old[1] ? part(was.on, was.startDb, was.endDb, was.own) : part(true, undefined, undefined, near?.own));
  }
  return { marks, parts: out };
}

const tenth = (db: number) => Math.round(db * 10) / 10;

/**
 * A recipe's trim and hull as sections, with chops at frames inside the trim, every one on (a seeded take's): its
 * fades silent edges, its envelope's level at each other edge, its own edits every slice's.
 */
export function sectionsOf(recipe: Recipe, frames: number, chops: readonly number[] = []): Sections {
  const start = recipe.start ?? 0;
  const end = Math.min(recipe.end ?? frames, frames);
  const env = recipe.envelope ?? [];
  let s = trimmed(whole, frames, start, end);
  const i = s.parts.findIndex((p) => p.on);
  s = withOwn(s, i, ownOf(recipe));
  s = setEdge(s, i, 'start', recipe.fadeIn ? SILENT : tenth(envelopeAt(env, start)));
  s = setEdge(s, i, 'end', recipe.fadeOut ? SILENT : tenth(envelopeAt(env, end - 1)));
  for (const f of chops) if (f > start && f < end) s = addMark(s, frames, f, undefined, tenth(envelopeAt(env, f)));
  return s;
}

/** A recipe's points between its edges: its envelope's inside the trim, and a point at each fade's knee. */
export function pointsOf(recipe: Recipe, frames: number): EnvelopePoint[] {
  const start = recipe.start ?? 0;
  const end = Math.min(recipe.end ?? frames, frames);
  const env = recipe.envelope ?? [];
  const out = env.filter((p) => p.at > start && p.at < end - 1).map((p) => ({ ...p }));
  const knee = (at: number) => at > start && at < end - 1 && !out.some((p) => Math.abs(p.at - at) <= 1) && out.push({ at, db: tenth(envelopeAt(env, at)) });
  if (recipe.fadeIn) knee(start + recipe.fadeIn);
  if (recipe.fadeOut) knee(end - recipe.fadeOut);
  return out.sort((a, b) => a.at - b.at);
}

/** A slice as the hull makes it: where it lies and its fades, frames. */
export interface HullSlice {
  readonly index: number;
  readonly from: number;
  readonly to: number;
  readonly fadeIn: number;
  readonly fadeOut: number;
}

/** The points of an on section's hull, its edges first and last (`SILENT` where silent), frames and dB. */
export function hullOfSpan(p: SectionSpan, points: readonly EnvelopePoint[]): { inner: EnvelopePoint[]; startDb: number; endDb: number } {
  return { inner: points.filter((q) => q.at > p.from && q.at < p.to - 1), startDb: p.startDb ?? 0, endDb: p.endDb ?? 0 };
}

/** Whether taking a point off an envelope leaves its sound as it was, within 0.05 dB. */
function redundant(list: readonly EnvelopePoint[], i: number): boolean {
  const p = list[i]!;
  const without = list.filter((_, k) => k !== i);
  const lo = list[i - 1]?.at ?? p.at;
  const hi = list[i + 1]?.at ?? p.at;
  for (let k = 0; k <= 16; k++) {
    const f = lo + ((hi - lo) * k) / 16;
    if (Math.abs(envelopeAt(list, f) - envelopeAt(without, f)) > 0.05) return false;
  }
  return Math.abs(envelopeAt(list, p.at) - envelopeAt(without, p.at)) <= 0.05;
}

/**
 * An envelope with every point that changes nothing let go, the ones `made` (an edge's, a knee's) before the person's;
 * none when it is flat at 0 dB.
 */
export function simplified(env: readonly EnvelopePoint[], made: ReadonlySet<EnvelopePoint> = new Set()): EnvelopePoint[] {
  const list = env.map((p) => ({ ...p, db: Math.min(24, Math.max(-120, tenth(p.db))), made: made.has(p) }));
  for (let again = true; again;) {
    again = false;
    const order = list.map((_, i) => i).sort((a, b) => Number(list[b]!.made) - Number(list[a]!.made));
    for (const i of order)
      if (redundant(list, i)) {
        list.splice(i, 1);
        again = true;
        break;
      }
  }
  return list.map(({ made: _, ...p }) => p);
}

/**
 * The hull made into what a recipe keeps: each on section's fades (a silent edge fading to its first or last point, or
 * across the slice when it has none) and one envelope through every edge and point, what changes nothing let go.
 */
export function compileHull(s: Sections, points: readonly EnvelopePoint[], frames: number): { envelope: EnvelopePoint[]; slices: HullSlice[] } {
  const env: EnvelopePoint[] = [];
  const made = new Set<EnvelopePoint>();
  const slices: HullSlice[] = [];
  for (const p of onSpans(s, frames)) {
    const { inner, startDb, endDb } = hullOfSpan(p, points);
    const n = p.to - p.from;
    const sSil = startDb === SILENT;
    const eSil = endDb === SILENT;
    let fadeIn = sSil ? (inner[0]?.at ?? p.to) - p.from : 0;
    let fadeOut = eSil ? p.to - (inner.at(-1)?.at ?? p.from) : 0;
    if (sSil && eSil && !inner.length) [fadeIn, fadeOut] = [Math.floor(n / 2), n - Math.floor(n / 2)];
    const first = sSil ? (inner[0]?.db ?? (eSil ? 0 : endDb)) : startDb;
    const last = eSil ? (inner.at(-1)?.db ?? (sSil ? 0 : startDb)) : endDb;
    const a = { at: p.from, db: first };
    const b = { at: Math.max(p.from, p.to - 1), db: last };
    made.add(a).add(b);
    // a fade's knee is the hull's own, as its edges are
    if (sSil && inner[0]) made.add(inner[0]);
    if (eSil && inner.length) made.add(inner.at(-1)!);
    env.push(a, ...inner, b);
    slices.push({ index: p.index, from: p.from, to: p.to, fadeIn, fadeOut });
  }
  return { envelope: simplified(env, made), slices };
}

/** A recipe without what the sections and the hull say: its trim, its fades and its envelope. */
const rest = (r: Recipe): Recipe => {
  const { start: _s, end: _e, fadeIn: _i, fadeOut: _o, envelope: _v, ...others } = r;
  return others;
};
/** A slice's own edits as a recipe has them: its de-click is its fades'. */
const ownRecipe = (o: SliceOwn | undefined): Recipe => {
  if (!o) return {};
  const { declick: _d, ...r } = o;
  return r;
};

/**
 * The recipe the sections and the hull make of a draft: its trim from the first on section to the last, its envelope,
 * and, while one alone is on, that section's fades and own edits. With more on, each is a slice of its own (`sliceRecipes`).
 */
export function editedRecipe(draft: Recipe, s: Sections, points: readonly EnvelopePoint[], frames: number): Recipe {
  const [start, end] = trimOf(s, frames) ?? [0, frames];
  const { envelope, slices } = compileHull(s, points, frames);
  const one = slices.length === 1 ? slices[0]! : undefined;
  const own = one ? s.parts[one.index]?.own : undefined;
  const n = one ? one.to - one.from : 0;
  const fadeIn = one ? Math.min(n, Math.max(one.fadeIn, own?.declick?.[0] ?? 0)) : 0;
  const fadeOut = one ? Math.min(n, Math.max(one.fadeOut, own?.declick?.[1] ?? 0)) : 0;
  return {
    ...rest(draft),
    ...ownRecipe(own),
    ...(start > 0 ? { start } : {}),
    ...(end < frames ? { end } : {}),
    ...(fadeIn ? { fadeIn } : {}),
    ...(fadeOut ? { fadeOut } : {}),
    ...(envelope.length ? { envelope } : {}),
  };
}

/**
 * Each on section a slice: the draft trimmed to it with its own fades and edits, `each` laid over every one
 * (normalised, a fade at least as long as a de-click's); the envelope kept whole, as it lies in the recording's time.
 */
export function sliceRecipes(draft: Recipe, s: Sections, points: readonly EnvelopePoint[], frames: number, each: Recipe = {}): Recipe[] {
  const { envelope, slices } = compileHull(s, points, frames);
  return slices.map((p) => {
    const n = p.to - p.from;
    const own = s.parts[p.index]?.own;
    const fadeIn = Math.min(n, Math.max(p.fadeIn, each.fadeIn ?? 0, own?.declick?.[0] ?? 0));
    const fadeOut = Math.min(n, Math.max(p.fadeOut, each.fadeOut ?? 0, own?.declick?.[1] ?? 0));
    return {
      ...rest(draft),
      ...ownRecipe(own),
      ...rest(each),
      start: p.from,
      end: p.to,
      ...(fadeIn ? { fadeIn } : {}),
      ...(fadeOut ? { fadeOut } : {}),
      ...(envelope.length ? { envelope } : {}),
    };
  });
}

/** How a duck dips below the hull where it is tapped, dB. */
export const DUCK_DB = -12;

/**
 * The share of a span either end of which a tap on a rail acts on that end (decisions 100, 104 and 110): a fade on the
 * level rail, a trim on the time rail; in between, a duck or a chop.
 */
export const EDGE_NEAR = 0.25;

/** Where a frame falls in `[from, to)` as a rail's tap reads it: in its first `near` of it, its last, or between. */
export function zoneOf(from: number, to: number, at: number, near = EDGE_NEAR): 'start' | 'between' | 'end' {
  const n = to - from;
  if (at - from <= n * near) return 'start';
  if (to - at <= n * near) return 'end';
  return 'between';
}

/**
 * A tap on the time rail at a frame (decision 110), as the level rail's: near the trim's start (its first `near`, and no
 * chop before it) the trim's start moved there, near its end its end, outside it the trim widened to it, in between a
 * chop with its edges at `level` dB. Nothing at an end or on a mark.
 */
export function timeTap(s: Sections, frames: number, at: number, level = 0, near = EDGE_NEAR): Sections {
  const f = Math.round(at);
  if (f <= 0 || f >= frames || s.marks.includes(f)) return s;
  const [a, b] = trimOf(s, frames) ?? [0, frames];
  if (f < a) return trimmed(s, frames, f, b);
  if (f > b) return trimmed(s, frames, a, f);
  const inner = s.marks.filter((m) => m > a && m < b);
  const z = zoneOf(a, b, f, near);
  if (z === 'start' && !inner.some((m) => m < f)) return trimmed(s, frames, f, b);
  if (z === 'end' && !inner.some((m) => m > f)) return trimmed(s, frames, a, f);
  return addMark(s, frames, f, undefined, level);
}

/**
 * A tap on the level rail at a frame: near a slice's start (its first `near` of it) a fade in, its start edge silent
 * and a point at the hull's level where tapped; near its end a fade out alike; in between a duck, a point `DUCK_DB`
 * below the hull, its edges the anchors. Nothing on a dead section. The point made is `chosen`, by its frame.
 */
export function hullTap(
  s: Sections,
  points: readonly EnvelopePoint[],
  frames: number,
  at: number,
  near = EDGE_NEAR,
): { sections: Sections; points: EnvelopePoint[]; chosen: number } | undefined {
  const f = Math.round(at);
  const span = onSpans(s, frames).find((p) => f >= p.from && f < p.to);
  if (!span || f <= span.from || f >= span.to - 1) return undefined;
  const level = tenth(envelopeAt(compileHull(s, points, frames).envelope, f));
  const add = (db: number) => [...points.filter((p) => p.at !== f), { at: f, db }].sort((a, b) => a.at - b.at);
  const z = zoneOf(span.from, span.to, f, near);
  if (z === 'start') return { sections: setEdge(s, span.index, 'start', SILENT), points: add(level), chosen: f };
  if (z === 'end') return { sections: setEdge(s, span.index, 'end', SILENT), points: add(level), chosen: f };
  return { sections: s, points: add(Math.max(-120, level + DUCK_DB)), chosen: f };
}

/**
 * The points between edges tidied once a hand lets go: one within `near` frames of another point or an edge let go,
 * and one on the straight line between its neighbours (within 0.3 dB, neither silent) let go; a fade's knee stays.
 */
export function tidied(s: Sections, points: readonly EnvelopePoint[], frames: number, near: number): EnvelopePoint[] {
  let list = [...points].sort((a, b) => a.at - b.at);
  for (let again = true; again;) {
    again = false;
    for (const p of onSpans(s, frames)) {
      const { inner, startDb, endDb } = hullOfSpan(p, list);
      const row = [{ at: p.from, db: startDb }, ...inner, { at: p.to - 1, db: endDb }];
      for (let i = 1; i < row.length - 1; i++) {
        const [a, q, b] = [row[i - 1]!, row[i]!, row[i + 1]!];
        const onTop = q.at - a.at < near || b.at - q.at < near;
        const lerp = a.db + ((b.db - a.db) * (q.at - a.at)) / Math.max(1, b.at - a.at);
        const straight = a.db !== SILENT && b.db !== SILENT && !('curve' in q && q.curve) && Math.abs(q.db - lerp) <= 0.3;
        if (onTop || straight) {
          list = list.filter((x) => x !== q);
          again = true;
          break;
        }
      }
      if (again) break;
    }
  }
  return list;
}

/** An on section kept only within `[a, b]`: what lies before and after it made dead sections of their own. */
export function keepWithin(s: Sections, frames: number, i: number, a: number, b: number): Sections {
  const span = spansOf(s, frames)[i];
  if (!span?.on) return s;
  let out = s;
  if (b > span.from && b < span.to) out = toggle(addMark(out, frames, b), i + 1);
  if (a > span.from && a < Math.min(b, span.to)) out = toggle(addMark(out, frames, a), i);
  return out;
}

/** Whether a hull changes nothing: no fade, no envelope, no gain. */
export const flatHull = (r: Recipe): boolean => !r.fadeIn && !r.fadeOut && !r.envelope?.length && !r.gain;

/**
 * A mono take as the hull leaves it, for its picture: each slice through its envelope, fades, its own gain and the
 * overall one, the dead sections as they are. One pass, the envelope walked rather than searched.
 */
export function levelled(mono: Float32Array, slices: readonly Recipe[], gainDb = 0): Float32Array {
  const out = new Float32Array(mono);
  for (const r of slices) {
    const k = 10 ** ((gainDb + (r.gain ?? 0)) / 20);
    const from = r.start ?? 0;
    const to = Math.min(r.end ?? mono.length, mono.length);
    const env = r.envelope ?? [];
    let j = 0;
    for (let f = from; f < to; f++) {
      let g = k;
      if (env.length) {
        while (j < env.length && env[j]!.at < f) j++;
        const db = j === 0 ? env[0]!.db : j === env.length ? env[j - 1]!.db : envelopeAt([env[j - 1]!, env[j]!], f);
        g *= 10 ** (db / 20);
      }
      const i = f - from;
      if (r.fadeIn && i < r.fadeIn) g *= shaped(r.fadeInCurve, i / r.fadeIn);
      const o = to - 1 - f;
      if (r.fadeOut && o < r.fadeOut) g *= shaped(r.fadeOutCurve, o / r.fadeOut);
      out[f] = mono[f]! * g;
    }
  }
  return out;
}
