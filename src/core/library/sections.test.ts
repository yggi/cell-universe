import { describe, expect, it } from 'vitest';
import {
  SILENT,
  addMark,
  compileHull,
  editedRecipe,
  hullTap,
  keepWithin,
  levelled,
  moveMark,
  onSpans,
  pointsOf,
  removeMark,
  sectionsOf,
  setEdge,
  simplified,
  sliceRecipes,
  spansOf,
  tidied,
  toggle,
  flat,
  ownOf,
  withOwn,
  timeTap,
  zoneOf,
  trimmed,
  trimOf,
  whole,
  type Sections,
} from './sections';

const states = (s: Sections) => s.parts.map((p) => (p.on ? 1 : 0));

describe("a recording's sections", () => {
  it('trims with the first mark dragged in from either side, and chops with any other, keeping the state', () => {
    let s = addMark(whole, 1000, 100, 'start');
    expect(s.marks).toEqual([100]);
    expect(states(s)).toEqual([0, 1]);
    s = addMark(s, 1000, 900, 'end');
    expect(states(s)).toEqual([0, 1, 0]);
    expect(trimOf(s, 1000)).toEqual([100, 900]);
    s = addMark(s, 1000, 50, 'start');
    expect(states(s)).toEqual([0, 0, 1, 0]);
    s = addMark(s, 1000, 500, 'start');
    expect(s.marks).toEqual([50, 100, 500, 900]);
    expect(states(s)).toEqual([0, 0, 1, 1, 0]);
    expect(states(addMark(whole, 1000, 400))).toEqual([1, 1]);
  });

  it('refuses a mark at an end or on another', () => {
    expect(addMark(whole, 1000, 0)).toBe(whole);
    expect(addMark(whole, 1000, 1000)).toBe(whole);
    const s = addMark(whole, 1000, 300);
    expect(addMark(s, 1000, 300)).toBe(s);
  });

  it('merges two sections when their mark goes, on if either was', () => {
    let s = addMark(addMark(whole, 1000, 100, 'start'), 1000, 900, 'end');
    s = removeMark(s, 0);
    expect(s.marks).toEqual([900]);
    expect(states(s)).toEqual([1, 0]);
    s = toggle(addMark(s, 1000, 500), 1);
    expect(states(s)).toEqual([1, 0, 0]);
    expect(states(removeMark(s, 1))).toEqual([1, 0]);
  });

  it('keeps a moved mark clear of its neighbours', () => {
    const s = addMark(addMark(whole, 1000, 300), 1000, 600);
    expect(moveMark(s, 1000, 0, 800).marks).toEqual([599, 600]);
    expect(moveMark(s, 1000, 1, -5).marks).toEqual([300, 301]);
    expect(moveMark(s, 1000, 1, 2000).marks).toEqual([300, 999]);
  });

  it('carries the edges with the parts that keep them, new edges at the hull’s level', () => {
    let s = setEdge(setEdge(whole, 0, 'start', SILENT), 0, 'end', -6);
    s = addMark(s, 1000, 500, undefined, -3);
    expect(s.parts).toEqual([
      { on: true, startDb: SILENT, endDb: -3 },
      { on: true, startDb: -3, endDb: -6 },
    ]);
    expect(removeMark(s, 0).parts).toEqual([{ on: true, startDb: SILENT, endDb: -6 }]);
    // a trim keeps the edges on the part that stays: a fade moves with it
    expect(addMark(setEdge(whole, 0, 'start', SILENT), 1000, 100, 'start').parts).toEqual([{ on: false }, { on: true, startDb: SILENT }]);
  });

  it('reads a recipe and the chops a take was seeded with', () => {
    const s = sectionsOf({ start: 100, end: 900, fadeIn: 20 }, 1000, [50, 500]);
    expect(s.marks).toEqual([100, 500, 900]);
    expect(states(s)).toEqual([0, 1, 1, 0]);
    expect(s.parts[1]).toEqual({ on: true, startDb: SILENT });
    expect(sectionsOf({}, 1000)).toEqual(whole);
    expect(pointsOf({ start: 100, end: 900, fadeIn: 20, envelope: [{ at: 50, db: -3 }] }, 1000)).toEqual([{ at: 120, db: -3 }]);
  });

  it('is trimmed anew, what the old trim left out brought back on and its marks gone', () => {
    let s = sectionsOf({ start: 100, end: 900 }, 1000, [500]);
    s = trimmed(s, 1000, 0, 900);
    expect(s.marks).toEqual([500, 900]);
    expect(states(s)).toEqual([1, 1, 0]);
    s = trimmed(s, 1000, 200, 1000);
    expect(s.marks).toEqual([200, 500]);
    expect(states(s)).toEqual([0, 1, 1]);
  });
});

describe("a recording's hull", () => {
  it('gives back the recipe it was read from', () => {
    for (const r of [
      { start: 100, end: 900, fadeIn: 40, fadeOut: 100 },
      {
        envelope: [
          { at: 200, db: 0 },
          { at: 500, db: -12 },
          { at: 800, db: 0 },
        ],
      },
      { start: 100, fadeIn: 50, envelope: [{ at: 600, db: -6 }] },
    ]) {
      const s = sectionsOf(r, 1000);
      expect(editedRecipe({}, s, pointsOf(r, 1000), 1000)).toEqual(r);
    }
  });

  it('fades a slice from a silent edge to its first point, and across it when it has none', () => {
    const s = setEdge(sectionsOf({ start: 100, end: 900 }, 1000), 1, 'start', SILENT);
    expect(compileHull(s, [{ at: 300, db: 0 }], 1000).slices[0]).toMatchObject({ fadeIn: 200, fadeOut: 0 });
    expect(compileHull(s, [], 1000).slices[0]).toMatchObject({ fadeIn: 800, fadeOut: 0 });
    // a level of its own at an edge is a point of the envelope there
    const e = editedRecipe({}, setEdge(s, 1, 'end', -6), [{ at: 300, db: 0 }], 1000);
    expect(e).toEqual({
      start: 100,
      end: 900,
      fadeIn: 200,
      envelope: [
        { at: 300, db: 0 },
        { at: 899, db: -6 },
      ],
    });
  });

  it('lets an envelope point go that changes nothing', () => {
    expect(
      simplified([
        { at: 0, db: 0 },
        { at: 100, db: -5 },
        { at: 200, db: -10 },
        { at: 300, db: -10 },
      ]),
    ).toEqual([
      { at: 0, db: 0 },
      { at: 200, db: -10 },
    ]);
    expect(simplified([{ at: 10, db: 0 }])).toEqual([]);
  });

  it('makes a slice per on section, each with its fades, the envelope whole', () => {
    let s = sectionsOf({ start: 100, end: 900 }, 1000);
    s = addMark(addMark(s, 1000, 400), 1000, 600);
    s = setEdge(toggle(s, 2), 3, 'end', SILENT);
    expect(onSpans(s, 1000).map((p) => [p.from, p.to])).toEqual([
      [100, 400],
      [600, 900],
    ]);
    expect(sliceRecipes({ gain: -3 }, s, [{ at: 800, db: 0 }], 1000, { normalise: true, fadeIn: 5, fadeOut: 10 })).toEqual([
      { gain: -3, normalise: true, start: 100, end: 400, fadeIn: 5, fadeOut: 10 },
      { gain: -3, normalise: true, start: 600, end: 900, fadeIn: 5, fadeOut: 100 },
    ]);
    expect(spansOf(s, 1000).map((p) => p.to)).toEqual([100, 400, 600, 900, 1000]);
  });

  it('tidies away a point on the line between its neighbours, or on top of another', () => {
    const s = sectionsOf({}, 1000);
    expect(
      tidied(
        s,
        [
          { at: 300, db: -6 },
          { at: 500, db: -6 },
          { at: 700, db: -6 },
          { at: 702, db: -3 },
        ],
        1000,
        5,
      ),
    ).toEqual([
      { at: 300, db: -6 },
      { at: 702, db: -3 },
    ]);
    // a fade's knee stays
    expect(tidied(setEdge(s, 0, 'start', SILENT), [{ at: 200, db: 0 }], 1000, 5)).toEqual([{ at: 200, db: 0 }]);
  });

  it('draws the take as the hull leaves it', () => {
    const mono = new Float32Array(10).fill(1);
    const out = levelled(mono, [{ start: 2, end: 8, fadeIn: 2 }], -6);
    expect([...out].map((v) => +v.toFixed(2))).toEqual([1, 1, 0, 0.25, 0.5, 0.5, 0.5, 0.5, 1, 1]);
    // each slice with a gain of its own on top of the overall one
    const two = levelled(mono, [
      { start: 0, end: 5, gain: -6 },
      { start: 5, end: 10 },
    ]);
    expect([...two].map((v) => +v.toFixed(2))).toEqual([0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, 1, 1, 1]);
  });
});

describe('silence left out', () => {
  it('makes the stretch before and after a slice’s sound dead sections', () => {
    const s = keepWithin(addMark(whole, 1000, 500), 1000, 1, 600, 800);
    expect(s.marks).toEqual([500, 600, 800]);
    expect(states(s)).toEqual([1, 0, 1, 0]);
    expect(keepWithin(whole, 1000, 0, 0, 1000)).toBe(whole);
  });
});

describe('a tap on the level rail', () => {
  const s = sectionsOf({ start: 100, end: 900 }, 1000);

  it('fades in near a slice’s start and out near its end: its edge silent, a point at full where tapped', () => {
    const a = hullTap(s, [], 1000, 200)!;
    expect(a.sections.parts[1]).toEqual({ on: true, startDb: SILENT });
    expect(a.points).toEqual([{ at: 200, db: 0 }]);
    expect(editedRecipe({}, a.sections, a.points, 1000)).toEqual({ start: 100, end: 900, fadeIn: 100 });
    const b = hullTap(s, [], 1000, 850)!;
    expect(b.sections.parts[1]).toEqual({ on: true, endDb: SILENT });
  });

  it('ducks in between, its edges the anchors at full', () => {
    const d = hullTap(s, [], 1000, 500)!;
    expect(d.points).toEqual([{ at: 500, db: -12 }]);
    expect(d.chosen).toBe(500);
    expect(editedRecipe({}, d.sections, d.points, 1000).envelope).toEqual([
      { at: 100, db: 0 },
      { at: 500, db: -12 },
      { at: 899, db: 0 },
    ]);
  });

  it('does nothing on a dead section', () => {
    expect(hullTap(s, [], 1000, 50)).toBeUndefined();
  });
});

describe('a tap on the time rail', () => {
  it('trims near the ends and chops between, as the level rail fades and ducks', () => {
    const s = whole;
    expect(timeTap(s, 1000, 100)).toEqual({ marks: [100], parts: [{ on: false }, { on: true }] });
    expect(timeTap(s, 1000, 900)).toEqual({ marks: [900], parts: [{ on: true }, { on: false }] });
    expect(timeTap(s, 1000, 500)).toEqual({ marks: [500], parts: [{ on: true }, { on: true }] });
    expect(zoneOf(0, 1000, 250)).toBe('start');
    expect(zoneOf(0, 1000, 260)).toBe('between');
    expect(zoneOf(0, 1000, 750)).toBe('end');
  });

  it('moves a trim in its zone, widens it from outside, and chops past a chop near an end', () => {
    const t = sectionsOf({ start: 100, end: 900 }, 1000);
    expect(trimOf(timeTap(t, 1000, 200), 1000)).toEqual([200, 900]);
    expect(trimOf(timeTap(t, 1000, 50), 1000)).toEqual([50, 900]);
    expect(trimOf(timeTap(t, 1000, 950), 1000)).toEqual([100, 950]);
    const c = timeTap(timeTap(t, 1000, 150 + 300), 1000, 150);
    expect(trimOf(c, 1000)).toEqual([150, 900]);
    const chopped = addMark(t, 1000, 200);
    expect(timeTap(chopped, 1000, 250).marks).toEqual([100, 200, 250, 900]);
  });

  it('does nothing at an end or on a mark', () => {
    const t = sectionsOf({ start: 100, end: 900 }, 1000);
    expect(timeTap(t, 1000, 0)).toBe(t);
    expect(timeTap(t, 1000, 100)).toBe(t);
  });
});

describe('a slice’s own edits (decision 118)', () => {
  const louder = withOwn(whole, 0, { gain: 6, normalise: true });
  it('are kept by both halves of a chop, by the slice that stays on a merge, and by a trim widened', () => {
    const two = addMark(louder, 1000, 500);
    expect(two.parts.map((p) => p.own)).toEqual([
      { gain: 6, normalise: true },
      { gain: 6, normalise: true },
    ]);
    const quieter = withOwn(two, 1, { gain: -3, normalise: undefined });
    expect(quieter.parts[1]!.own).toEqual({ gain: -3 });
    expect(removeMark(quieter, 0).parts[0]!.own).toEqual({ gain: 6, normalise: true });
    expect(removeMark(toggle(quieter, 0), 0).parts[0]!.own).toEqual({ gain: -3 });
    const t = trimmed(louder, 1000, 200, 800);
    expect(trimmed(t, 1000, 0, 800).parts.find((p) => p.on)!.own).toEqual({ gain: 6, normalise: true });
    expect(setEdge(louder, 0, 'start', SILENT).parts[0]!.own).toEqual({ gain: 6, normalise: true });
    expect(flat(louder).parts[0]!.own).toEqual({ gain: 6, normalise: true });
  });
  it('go into each slice’s recipe, its de-click its least fades, and into the one slice’s edit', () => {
    const two = withOwn(addMark(withOwn(whole, 0, { declick: [2, 8] }), 1000, 500), 1, { reverse: true, declick: undefined });
    expect(sliceRecipes({ channels: 'mono' }, two, [], 1000)).toEqual([
      { channels: 'mono', start: 0, end: 500, fadeIn: 2, fadeOut: 8 },
      { channels: 'mono', start: 500, end: 1000, reverse: true },
    ]);
    expect(editedRecipe({}, trimmed(louder, 1000, 100, 1000), [], 1000)).toEqual({ gain: 6, normalise: true, start: 100 });
    expect(sectionsOf({ start: 100, gain: -2, fadeIn: 10 }, 1000).parts.find((p) => p.on)!.own).toEqual({ gain: -2 });
    expect(ownOf({ start: 1, gain: 0, reverse: false, normalise: true, channels: 'left' })).toEqual({ normalise: true });
  });
});
