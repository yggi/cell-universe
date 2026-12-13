import { describe, expect, it } from 'vitest';
import { NO_SHIFT, shiftAt, shifted } from './shifts';

describe('a performance transposed as it plays (decision 160)', () => {
  it('now: from what is not yet sent, and it stays', () => {
    const r = shifted(NO_SHIFT, 12, 'now', 1.2, 2, true);
    expect(r.from).toBe(1.2);
    expect([1, 1.2, 3, 9].map((t) => shiftAt(r.shifts, t))).toEqual([0, 12, 12, 12]);
  });

  it('next: from the next lap’s start, and it stays', () => {
    const r = shifted(NO_SHIFT, 5, 'next', 2.3, 2, true);
    expect(r.from).toBe(4);
    expect([3.9, 4, 7].map((t) => shiftAt(r.shifts, t))).toEqual([0, 5, 5]);
  });

  it('once: the next lap alone, then back to what it was', () => {
    const first = shifted(NO_SHIFT, 2, 'now', 0.4, 2, true).shifts;
    const r = shifted(first, 7, 'once', 0.9, 2, true);
    expect(r.back).toBe(4);
    expect([1.5, 2, 3.9, 4, 10].map((t) => shiftAt(r.shifts, t))).toEqual([2, 7, 7, 2, 2]);
  });

  it('drops what a later move had planned, and moves a score that does not loop from what is not yet sent', () => {
    const once = shifted(NO_SHIFT, 7, 'once', 0.5, 2, true).shifts;
    const now = shifted(once, -3, 'now', 1, 2, true);
    expect([2, 4].map((t) => shiftAt(now.shifts, t))).toEqual([-3, -3]);
    expect(shifted(NO_SHIFT, 4, 'next', 1, 2, false)).toMatchObject({ from: 1 });
  });
});
