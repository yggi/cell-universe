/**
 * A recording's sections (decision 100): vertical marks along its time cut it into sections, each on (a slice) or off
 * (dead, left out); the first mark dragged in from either side is a trim, its outer section off, any other a chop that
 * splits a section in two, both keeping its state. Each on section keeps its own fade in and out. What the sections
 * make is a recipe's trim and fades when one is on, and a slice's recipe per on section when more are.
 * The hull's smart point: a tap on the level rail fades in or out near a slice's ends and ducks in between.
 */

import type { EnvelopePoint, Recipe } from '../format/library';
import { envelopeAt } from '../audio/render';

/** A section between two marks: on (a slice) or off (dead), with its fades in frames. */
export interface Section {
  readonly on: boolean;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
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

const part = (on: boolean, fadeIn?: number, fadeOut?: number): Section => ({ on, ...(fadeIn ? { fadeIn } : {}), ...(fadeOut ? { fadeOut } : {}) });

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
 * A mark added at a frame: the section it falls in split in two, both keeping its state. Dragged in from a `side`
 * onto the end section of that side while it is on, it is a trim: the part towards that end turned off, the fades
 * kept on the part that stays. Nothing changes at an end or on a mark already there.
 */
export function addMark(s: Sections, frames: number, at: number, side?: 'start' | 'end'): Sections {
  const f = Math.round(at);
  if (f <= 0 || f >= frames || s.marks.includes(f)) return s;
  const i = s.marks.filter((m) => m < f).length;
  const p = s.parts[i]!;
  let pair: [Section, Section] = [part(p.on, p.fadeIn), part(p.on, undefined, p.fadeOut)];
  if (p.on && side === 'start' && i === 0) pair = [part(false), part(true, p.fadeIn, p.fadeOut)];
  if (p.on && side === 'end' && i === s.marks.length) pair = [part(true, p.fadeIn, p.fadeOut), part(false)];
  return { marks: [...s.marks.slice(0, i), f, ...s.marks.slice(i)], parts: [...s.parts.slice(0, i), ...pair, ...s.parts.slice(i + 1)] };
}

/** Marks added at frames, each a chop. */
export const addMarks = (s: Sections, frames: number, at: readonly number[]): Sections => at.reduce((acc, f) => addMark(acc, frames, f), s);

/** A mark taken off: its two sections one, on if either was, with the fade in of the first on and the fade out of the last. */
export function removeMark(s: Sections, i: number): Sections {
  if (i < 0 || i >= s.marks.length) return s;
  const a = s.parts[i]!;
  const b = s.parts[i + 1]!;
  const merged = part(a.on || b.on, a.on ? a.fadeIn : b.fadeIn, b.on ? b.fadeOut : a.fadeOut);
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

/** A section's fade in or out set, kept within the section; 0 takes it off. */
export function setFade(s: Sections, frames: number, i: number, which: 'in' | 'out', length: number): Sections {
  const span = spansOf(s, frames)[i];
  if (!span) return s;
  const n = Math.max(0, Math.min(span.to - span.from, Math.round(length)));
  const p = s.parts[i]!;
  const next = which === 'in' ? part(p.on, n, p.fadeOut) : part(p.on, p.fadeIn, n);
  return { marks: s.marks, parts: s.parts.map((q, k) => (k === i ? next : q)) };
}

/**
 * The sections trimmed to `[start, end]`: everything outside off behind a mark at each end that is not the recording's,
 * the marks inside kept with their sections' states; a section brought in from outside the old trim on, and the old
 * trim's own marks gone.
 */
export function trimmed(s: Sections, frames: number, start: number, end: number): Sections {
  const a = Math.max(0, Math.min(frames - 1, Math.round(start)));
  const b = Math.max(a + 1, Math.min(frames, Math.round(end)));
  const old = trimOf(s, frames) ?? [0, frames];
  const spans = spansOf(s, frames);
  const inner = s.marks.filter((m) => m > a && m < b && m !== old[0] && m !== old[1]);
  const marks = [...(a > 0 ? [a] : []), ...inner, ...(b < frames ? [b] : [])];
  const edges = [0, ...marks, frames];
  const parts = marks.length + 1;
  const out: Section[] = [];
  for (let i = 0; i < parts; i++) {
    const from = edges[i]!;
    const to = edges[i + 1]!;
    if (to <= a || from >= b) {
      out.push(part(false));
      continue;
    }
    const mid = (from + to) / 2;
    const was = spans.find((p) => mid >= p.from && mid < p.to);
    out.push(was && was.from >= old[0] && was.to <= old[1] ? part(was.on, was.fadeIn, was.fadeOut) : part(true));
  }
  return { marks, parts: out };
}

/** A recipe's trim and fades as sections, with chops at frames inside the trim, every one on (a seeded take's). */
export function sectionsOf(recipe: Recipe, frames: number, chops: readonly number[] = []): Sections {
  const start = recipe.start ?? 0;
  const end = Math.min(recipe.end ?? frames, frames);
  let s = trimmed(whole, frames, start, end);
  const i = s.parts.findIndex((p) => p.on);
  s = setFade(s, frames, i, 'in', recipe.fadeIn ?? 0);
  s = setFade(s, frames, i, 'out', recipe.fadeOut ?? 0);
  return addMarks(
    s,
    frames,
    chops.filter((f) => f > start && f < end),
  );
}

/** A recipe without what the sections say: its trim and its fades. */
const rest = (r: Recipe): Recipe => {
  const { start: _s, end: _e, fadeIn: _i, fadeOut: _o, ...others } = r;
  return others;
};

/**
 * The recipe the sections make of a draft: its trim from the first on section to the last, and, while one alone is on,
 * that section's fades. With more on, each is a slice of its own (`sliceRecipes`).
 */
export function editedRecipe(draft: Recipe, s: Sections, frames: number): Recipe {
  const on = onSpans(s, frames);
  const [start, end] = trimOf(s, frames) ?? [0, frames];
  const one = on.length === 1 ? on[0]! : undefined;
  return {
    ...rest(draft),
    ...(start > 0 ? { start } : {}),
    ...(end < frames ? { end } : {}),
    ...(one?.fadeIn ? { fadeIn: one.fadeIn } : {}),
    ...(one?.fadeOut ? { fadeOut: one.fadeOut } : {}),
  };
}

/**
 * Each on section a slice: the draft trimmed to it with its own fades, `each` laid over every one (normalised, a fade
 * at least as long as a de-click's); the gain envelope kept whole, as it lies in the recording's time.
 */
export function sliceRecipes(draft: Recipe, s: Sections, frames: number, each: Recipe = {}): Recipe[] {
  return onSpans(s, frames).map((p) => {
    const n = p.to - p.from;
    const fadeIn = Math.min(n, Math.max(p.fadeIn ?? 0, each.fadeIn ?? 0));
    const fadeOut = Math.min(n, Math.max(p.fadeOut ?? 0, each.fadeOut ?? 0));
    return { ...rest(draft), ...rest(each), start: p.from, end: p.to, ...(fadeIn ? { fadeIn } : {}), ...(fadeOut ? { fadeOut } : {}) };
  });
}

/** What a tap on the level rail makes: a section's fade, or a duck in the envelope with the point to drag chosen. */
export type HullTap =
  { readonly kind: 'fade'; readonly which: 'in' | 'out'; readonly sections: Sections } | { readonly kind: 'duck'; readonly envelope: EnvelopePoint[]; readonly chosen: number };

/** How a duck dips below the hull where it is tapped, dB. */
export const DUCK_DB = -12;

/**
 * A tap on the level rail at a frame: near a slice's start (its first `near` of it) a fade in from silence at its start
 * to full where tapped, near its end a fade out; in between a duck, a point `DUCK_DB` below the hull where tapped with a
 * point at each end of the slice at the hull's level, unless the slice already has points, when the one point is added
 * on the hull to be dragged. Nothing on a dead section.
 */
export function hullTap(s: Sections, frames: number, envelope: readonly EnvelopePoint[], at: number, near = 0.25): HullTap | undefined {
  const f = Math.round(at);
  const span = onSpans(s, frames).find((p) => f >= p.from && f < p.to);
  if (!span) return undefined;
  const n = span.to - span.from;
  if (f - span.from <= n * near) return { kind: 'fade', which: 'in', sections: setFade(s, frames, span.index, 'in', f - span.from) };
  if (span.to - f <= n * near) return { kind: 'fade', which: 'out', sections: setFade(s, frames, span.index, 'out', span.to - f) };
  const level = (x: number) => Math.round(envelopeAt(envelope, x) * 10) / 10;
  const has = envelope.some((p) => p.at >= span.from && p.at <= span.to);
  const added: EnvelopePoint[] = has
    ? [{ at: f, db: level(f) }]
    : [
        { at: span.from, db: level(span.from) },
        { at: f, db: Math.max(-120, level(f) + DUCK_DB) },
        { at: span.to, db: level(span.to) },
      ];
  const list = [...envelope.filter((p) => !added.some((q) => q.at === p.at)), ...added].sort((x, y) => x.at - y.at);
  return { kind: 'duck', envelope: list, chosen: list.findIndex((p) => p.at === f) };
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
