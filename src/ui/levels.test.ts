import { describe, expect, it } from 'vitest';
import { ageOfX, dbAt, dbSaid, dbWord, heightOf, reach, ticksIn, xOfAge } from './levels';

describe('levels and the flow of time (decision 093)', () => {
  it('draws a level by its decibels, mirrored about the middle', () => {
    expect(reach(0)).toBe(1);
    expect(reach(-60)).toBe(0);
    expect(reach(-30)).toBeCloseTo(0.5);
    expect(reach(-Infinity)).toBe(0);
    expect(dbAt(reach(-40))).toBeCloseTo(-40);
    expect(heightOf(-0.5)).toBeCloseTo(-reach(20 * Math.log10(0.5)));
    expect(heightOf(0)).toBe(0);
  });

  it('flows right to left, compressed by the log of age', () => {
    expect(xOfAge(0, 30, 1000)).toBe(1000);
    expect(xOfAge(30, 30, 1000)).toBe(0);
    // the last second takes about a third of a 30 s span
    expect(1000 - xOfAge(1, 30, 1000)).toBeGreaterThan(300);
    expect(1000 - xOfAge(1, 30, 1000)).toBeLessThan(380);
    for (const a of [0, 0.1, 1, 7, 29]) expect(ageOfX(xOfAge(a, 30, 800), 30, 800)).toBeCloseTo(a, 6);
  });

  it('says ticks and levels in round words', () => {
    expect(ticksIn(30)).toEqual([0.25, 1, 2, 5, 10, 20]);
    expect(dbWord(-12.34)).toBe('−12.3');
    expect(dbWord(-Infinity)).toBe('−∞');
    expect(dbWord(-0.04)).toBe('0.0');
    expect(dbWord(3, 0)).toBe('+3');
    expect(dbSaid(1.5)).toBe('+1.5 dB');
    expect(dbSaid(-12, 0, 'dBFS')).toBe('−12 dBFS');
  });
});
