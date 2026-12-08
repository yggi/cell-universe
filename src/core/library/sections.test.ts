import { describe, expect, it } from 'vitest';
import {
  addMark,
  editedRecipe,
  hullTap,
  keepWithin,
  moveMark,
  onSpans,
  removeMark,
  sectionsOf,
  setFade,
  sliceRecipes,
  spansOf,
  toggle,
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
    // a second from the left lands in the dead lead or the kept middle: a chop either way
    s = addMark(s, 1000, 50, 'start');
    expect(states(s)).toEqual([0, 0, 1, 0]);
    s = addMark(s, 1000, 500, 'start');
    expect(s.marks).toEqual([50, 100, 500, 900]);
    expect(states(s)).toEqual([0, 0, 1, 1, 0]);
    // a tap on the time rail is a chop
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

  it('carries the fades with the parts that keep them', () => {
    let s = setFade(setFade(whole, 1000, 0, 'in', 50), 1000, 0, 'out', 80);
    s = addMark(s, 1000, 500);
    expect(s.parts).toEqual([
      { on: true, fadeIn: 50 },
      { on: true, fadeOut: 80 },
    ]);
    expect(removeMark(s, 0).parts).toEqual([{ on: true, fadeIn: 50, fadeOut: 80 }]);
    // a trim keeps the fades on the part that stays
    expect(addMark(setFade(whole, 1000, 0, 'in', 50), 1000, 100, 'start').parts).toEqual([{ on: false }, { on: true, fadeIn: 50 }]);
    expect(setFade(s, 1000, 0, 'in', 9999).parts[0]).toEqual({ on: true, fadeIn: 500 });
  });

  it('reads a recipe and the chops a take was seeded with', () => {
    const s = sectionsOf({ start: 100, end: 900, fadeIn: 20 }, 1000, [50, 500]);
    expect(s.marks).toEqual([100, 500, 900]);
    expect(states(s)).toEqual([0, 1, 1, 0]);
    expect(s.parts[1]).toEqual({ on: true, fadeIn: 20 });
    expect(sectionsOf({}, 1000)).toEqual(whole);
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

  it('makes a recipe while one section is on, and a slice per section when more are', () => {
    let s = setFade(sectionsOf({ start: 100, end: 900 }, 1000), 1000, 1, 'out', 40);
    expect(editedRecipe({ gain: -3, fadeIn: 7, start: 1 }, s, 1000)).toEqual({ gain: -3, start: 100, end: 900, fadeOut: 40 });
    s = addMark(s, 1000, 400);
    s = addMark(s, 1000, 600);
    s = toggle(s, 2);
    expect(onSpans(s, 1000).map((p) => [p.from, p.to])).toEqual([
      [100, 400],
      [600, 900],
    ]);
    expect(editedRecipe({ gain: -3 }, s, 1000)).toEqual({ gain: -3, start: 100, end: 900 });
    expect(sliceRecipes({ gain: -3, envelope: [{ at: 0, db: -6 }] }, s, 1000, { normalise: true, fadeIn: 5, fadeOut: 10 })).toEqual([
      { gain: -3, envelope: [{ at: 0, db: -6 }], normalise: true, start: 100, end: 400, fadeIn: 5, fadeOut: 10 },
      { gain: -3, envelope: [{ at: 0, db: -6 }], normalise: true, start: 600, end: 900, fadeIn: 5, fadeOut: 40 },
    ]);
    expect(spansOf(s, 1000).map((p) => p.to)).toEqual([100, 400, 600, 900, 1000]);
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

  it('fades in near a slice’s start and out near its end', () => {
    const a = hullTap(s, 1000, [], 200);
    expect(a?.kind === 'fade' && [a.which, a.sections.parts[1]]).toEqual(['in', { on: true, fadeIn: 100 }]);
    const b = hullTap(s, 1000, [], 850);
    expect(b?.kind === 'fade' && [b.which, b.sections.parts[1]]).toEqual(['out', { on: true, fadeOut: 50 }]);
  });

  it('ducks in between, with a point at each end of the slice at full', () => {
    const d = hullTap(s, 1000, [], 500);
    expect(d).toEqual({
      kind: 'duck',
      envelope: [
        { at: 100, db: 0 },
        { at: 500, db: -12 },
        { at: 900, db: 0 },
      ],
      chosen: 1,
    });
    // a slice with points already takes one more on the hull, to be dragged
    if (d?.kind !== 'duck') throw new Error('a duck');
    const e = hullTap(s, 1000, d.envelope, 650);
    expect(e?.kind === 'duck' && e.envelope.map((p) => [p.at, p.db])).toEqual([
      [100, 0],
      [500, -12],
      [650, -7.5],
      [900, 0],
    ]);
  });

  it('does nothing on a dead section', () => {
    expect(hullTap(s, 1000, [], 50)).toBeUndefined();
  });
});
