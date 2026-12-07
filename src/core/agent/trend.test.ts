import { describe, expect, it } from 'vitest';
import { spearman, trendOf } from './trend';

describe('a measure against what was set (decision 065)', () => {
  it('says rising, falling, flat or mixed by rank, the steps’ sizes aside', () => {
    expect(trendOf([200, 400, 3000, 9000])).toEqual({ trend: 'rising', rho: 1 });
    expect(trendOf([9000, 3000, 2900, 100])).toEqual({ trend: 'falling', rho: -1 });
    expect(trendOf([1000, 1005, 998, 1002])).toMatchObject({ trend: 'flat' });
    expect(trendOf([100, 900, 200, 800])).toMatchObject({ trend: 'mixed' });
    // against the values a knob was set to, in the order the takes came
    expect(trendOf([300, 3000, 1000], [10, 120, 60])).toEqual({ trend: 'rising', rho: 1 });
    expect(spearman([1, 2, 2, 3], [1, 2, 3, 4])).toBeCloseTo(0.949, 3);
  });

  it('says what it can’t', () => {
    expect(trendOf([1, 2])).toEqual({ problem: '2 values: at least 3 make a trend' });
    expect(trendOf([1, 2, 3], [1, 2])).toEqual({ problem: '2 values to set against 3' });
    expect(trendOf([1, NaN, 3])).toEqual({ problem: 'a value isn’t a number' });
  });
});
