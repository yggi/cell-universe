import { describe, expect, it } from 'vitest';
import { stepIndex } from './keys';
import { clamp, signed } from './num';
import { niceTicks, timeScale } from './scale';

describe('the ui layer’s helpers (decision 107)', () => {
  it('bounds and signs figures', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(signed(-2.5, 1)).toBe('−2.5');
    expect(signed(3)).toBe('+3');
    expect(signed(-0.01, 1)).toBe('0.0');
  });
  it('steps along a row, around its ends or not', () => {
    expect(stepIndex('ArrowRight', 2, 3)).toBe(0);
    expect(stepIndex('ArrowRight', 2, 3, { wrap: false })).toBe(2);
    expect(stepIndex('End', 0, 4)).toBe(3);
    expect(stepIndex('ArrowDown', 0, 4)).toBeUndefined();
    expect(stepIndex('ArrowDown', 0, 4, { axis: 'y' })).toBe(1);
  });
  it('places seconds and reads them back', () => {
    const s = timeScale([1, 3], 200);
    expect(s.px(2)).toBe(100);
    expect(s.at(150, { left: 0, width: 200 } as DOMRect, 10)).toBe(2.5);
    expect(s.at(-50, { left: 0, width: 200 } as DOMRect, 10)).toBe(0.5);
  });
  it('ticks round seconds about every 90 px', () => {
    expect(niceTicks([0, 10], 900).step).toBe(1);
    expect(niceTicks([0, 10], 450).step).toBe(2);
  });
});
