import { describe, expect, it } from 'vitest';
import { pinched } from './pinch';

const box = { left: 0, width: 100 };

describe('two fingers on a picture', () => {
  it('zoom in about the point between them as they part', () => {
    // 10 s shown, fingers at 40 and 60 (the 5th second) moved to 30 and 70: half the span, the 5th second still between
    expect(pinched([0, 10], [40, 60], [30, 70], box, 10, 0.01)).toEqual([2.5, 7.5]);
  });

  it('pan as the point between them moves', () => {
    const [a, b] = pinched([2, 4], [40, 60], [20, 40], box, 10, 0.01);
    expect(b - a).toBeCloseTo(2);
    expect(a).toBeCloseTo(2.4);
  });

  it('stay within the take, no wider than it and no narrower than the narrowest', () => {
    expect(pinched([0, 10], [30, 70], [45, 55], box, 10, 0.01)).toEqual([0, 10]);
    const [a, b] = pinched([0, 1], [0, 100], [49, 51], { left: 0, width: 100 }, 10, 0.01);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(b - a).toBeLessThanOrEqual(10);
    const tight = pinched([5, 5.02], [49, 51], [0, 100], box, 10, 0.01);
    expect(tight[1] - tight[0]).toBeCloseTo(0.01);
  });
});
