import { describe, expect, it } from 'vitest';
import { RollingBuffer, directCuts, withMargins } from './rolling';

const ramp = (from: number, n: number) => Float32Array.from({ length: n }, (_, i) => from + i);

describe('the rolling buffer (decision 086)', () => {
  it('holds the newest seconds, each frame named by its place since the input opened', () => {
    const b = new RollingBuffer(10, 1, 5); // 50 frames
    for (let k = 0; k < 7; k++) b.push([ramp(k * 10, 10)]);
    expect([b.start, b.end]).toEqual([20, 70]);
    expect(b.read(19, 25)).toBeUndefined();
    expect([...b.read(45, 55)![0]!]).toEqual([45, 46, 47, 48, 49, 50, 51, 52, 53, 54]);
    expect([...b.read(65, 70)![0]!]).toEqual([65, 66, 67, 68, 69]);
  });

  it('keeps a block longer than itself by its newest frames', () => {
    const b = new RollingBuffer(10, 2, 5);
    b.push([ramp(0, 120), ramp(1000, 120)]);
    expect(b.start).toBe(70);
    expect(b.read(70, 72)!.map((c) => [...c])).toEqual([
      [70, 71],
      [1070, 1071],
    ]);
  });

  it('says how long a frame has left, and warns gently in its last quarter', () => {
    const b = new RollingBuffer(10, 1, 10); // 100 frames
    b.push([ramp(0, 100)]);
    expect(b.dropsIn(30)).toBe(3);
    expect(b.warning(30)).toBe('none');
    b.push([ramp(100, 50)]);
    expect(b.warning(70)).toBe('soon');
    expect(b.warning(49)).toBe('gone');
  });

  it('refuses a size out of bounds', () => {
    expect(() => new RollingBuffer(48000, 1, 1)).toThrow(/outside 5 to 300/);
  });
});

describe('what an armed take keeps', () => {
  it('widens each slice by its margin, joining those that meet, an open one open', () => {
    expect(withMargins([{ from: 100, to: 200 }, { from: 230, to: 300 }, { from: 500, to: 600 }, { from: 900 }], 25, 0, 1000)).toEqual([
      { from: 75, to: 325, open: false },
      { from: 475, to: 625, open: false },
      { from: 875, to: 1000, open: true },
    ]);
  });
  it('stays within what is held', () => expect(withMargins([{ from: 10, to: 20 }], 50, 5, 40)).toEqual([{ from: 5, to: 40, open: false }]));
});

describe('a direct take', () => {
  it('lets nothing go: the triggers only cut it', () => expect(directCuts([{ from: 50 }, { from: 120, to: 200 }, { from: 300 }, { from: 300 }], 100)).toEqual([20, 200]));
});
