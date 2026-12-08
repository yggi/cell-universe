import { describe, expect, it } from 'vitest';
import { colourOf, downOf, noiseTint, placeOf, spreadPlaces as spread, toneOf } from './atlas';
import type { Features } from './features';

const f = (o: Partial<Features>): Features => ({
  seconds: 1,
  peakDb: -3,
  loudnessDb: -12,
  attackMs: 5,
  fallDb: 10,
  tailDb: -20,
  sustain: 0.5,
  centroidHz: 1000,
  flatness: 0.1,
  lowShare: 0.1,
  clarity: 0.5,
  slopeDb: -3,
  clips: 0,
  ...o,
});

describe('a recording’s place on the atlas (decision 101)', () => {
  it('sets short at the top and long at the foot, on a log scale', () => {
    expect(downOf(0.04)).toBe(0);
    expect(downOf(400)).toBe(1);
    expect(downOf(2)).toBeCloseTo(Math.log10(50) / 4, 6);
    expect(downOf(0.001)).toBe(0);
    expect(downOf(4000)).toBe(1);
  });

  it('sets noise at the left and a sine at the right, flatness and clarity together', () => {
    expect(toneOf({ flatness: 0.9, clarity: 0 })).toBe(0);
    expect(toneOf({ flatness: 0.0001, clarity: 1 })).toBe(1);
    const kick = toneOf({ flatness: 0.05, clarity: 0.3 });
    expect(kick).toBeGreaterThan(toneOf({ flatness: 0.3, clarity: 0.1 }));
    expect(kick).toBeLessThan(toneOf({ flatness: 0.01, clarity: 0.95 }));
  });

  it('tints a noise brown, pink or white by its slope', () => {
    expect(noiseTint(-6).h).toBe(25);
    expect(noiseTint(-3).h).toBe(345);
    expect(noiseTint(0)).toEqual(noiseTint(3));
    expect(noiseTint(0).s).toBeLessThan(15);
  });

  it('colours a tone by its pitch, a sharper hue the clearer, and leaves a noise its tint', () => {
    const a = colourOf({ pitchHz: 440, slopeDb: -3 }, 0.95);
    const a2 = colourOf({ pitchHz: 880, slopeDb: -3 }, 0.95);
    expect(a.h).toBeCloseTo(a2.h, 6);
    expect(a.s).toBeGreaterThan(colourOf({ pitchHz: 440, slopeDb: -3 }, 0.6).s);
    expect(colourOf({ slopeDb: -6 }, 0.1).h).toBe(25);
    expect(colourOf({ pitchHz: 440, slopeDb: -6 }, 0.3).h).toBe(25);
  });

  it('weighs its outline by its loudness, silence weightless', () => {
    expect(placeOf(f({ loudnessDb: -3 })).weight).toBe(1);
    expect(placeOf(f({ loudnessDb: -40 })).weight).toBe(0);
    expect(placeOf(f({ loudnessDb: -Infinity })).weight).toBe(0);
  });

  it('spreads places that overlap, the same way every time, and inside the atlas', () => {
    const at = Array.from({ length: 50 }, () => ({ u: 0.5, v: 0.5 }));
    const once = spread(at);
    expect(spread(at)).toEqual(once);
    const d = Math.min(...once.flatMap((p, i) => once.slice(i + 1).map((q) => Math.hypot((p.u - q.u) * 1.45, p.v - q.v))));
    expect(d).toBeGreaterThan(0.004);
    for (const p of once) for (const x of [p.u, p.v]) expect(x >= 0 && x <= 1).toBe(true);
    const apart = [
      { u: 0.1, v: 0.1 },
      { u: 0.9, v: 0.9 },
    ];
    expect(spread(apart)).toEqual(apart);
  });
});
