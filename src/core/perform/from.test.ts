import { describe, expect, it } from 'vitest';
import { chaseMessages, startAt } from './from';

describe('a score played from a point (decision 142)', () => {
  it('starts on the sixteenth at or before the point, the top for none', () => {
    // (120 BPM: a sixteenth is 0.125 s)
    expect(startAt(1.3, 120)).toBeCloseTo(1.25, 9);
    expect(startAt(1.25, 120)).toBeCloseTo(1.25, 9);
    expect(startAt(0.1, 120)).toBe(0);
    expect(startAt(0, 120)).toBe(0);
    expect(startAt(-2, 120)).toBe(0);
  });

  it('chases the last of each controller, program, pressure and bend before it, in their order, and keeps the rest', () => {
    const m = [
      { at: 0, data: [0xb0, 0, 1] }, // bank select
      { at: 0, data: [0xc0, 5] }, // its program
      { at: 0.5, data: [0xb0, 74, 10] },
      { at: 1, data: [0xb0, 74, 40] },
      { at: 1, data: [0xb1, 74, 99] }, // another channel's cutoff
      { at: 1.5, data: [0xe0, 0, 64] },
      { at: 1.9, data: [0xb0, 7, 100] },
      { at: 2, data: [0xb0, 74, 90] },
      { at: 3, data: [0xc0, 6] },
    ];
    const { chased, after } = chaseMessages(m, 2);
    expect(chased.map((x) => x.data)).toEqual([
      [0xb0, 0, 1],
      [0xc0, 5],
      [0xb0, 74, 40],
      [0xb1, 74, 99],
      [0xe0, 0, 64],
      [0xb0, 7, 100],
    ]);
    expect(after.map((x) => x.at)).toEqual([2, 3]);
  });

  it('chases nothing from the top, and drops what sets nothing before the point', () => {
    const m = [
      { at: 0, data: [0xb0, 74, 10] },
      { at: 0.5, data: [0x90, 60, 100] },
    ];
    expect(chaseMessages(m, 0)).toEqual({ chased: [], after: m });
    expect(chaseMessages(m, 1).chased.map((x) => x.data)).toEqual([[0xb0, 74, 10]]);
  });
});
