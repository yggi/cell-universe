import { describe, expect, it } from 'vitest';
import { bytesPerHour, fromStart, longestSeconds, pairsOf, roomSeconds, tracksOf } from './tracks';

describe("an input's tracks (decision 088)", () => {
  it('one channel mono, two a stereo pair, more each its own', () => {
    expect(tracksOf(1)).toEqual([{ name: 'Mono', channels: [0] }]);
    expect(tracksOf(2)).toEqual([{ name: 'Stereo', channels: [0, 1] }]);
    expect(tracksOf(4).map((t) => t.channels)).toEqual([[0], [1], [2], [3]]);
  });
  it('pairs where asked, named as a driver names them', () => {
    const t = tracksOf(6, [2, 4], ['Kick', 'Snare']);
    expect(t).toEqual([
      { name: 'Kick', channels: [0] },
      { name: 'Snare', channels: [1] },
      { name: '3/4', channels: [2, 3] },
      { name: '5/6', channels: [4, 5] },
    ]);
    expect(pairsOf(t)).toEqual([2, 4]);
    expect(tracksOf(3, [2]).map((x) => x.channels)).toEqual([[0], [1], [2]]);
  });
});

describe("a recording's budget", () => {
  it('runs three hours, or less where a file would pass 4 GiB', () => {
    expect(longestSeconds(48000, 2, 24)).toBe(10800);
    expect(longestSeconds(96000, 2, 32)).toBe(5592);
  });
  it('says how long the room left lasts, and what an hour takes', () => {
    expect(roomSeconds(48000 * 3 * 4 * 600, 48000, 4, 24)).toBe(600);
    expect(bytesPerHour(48000, 16, 24)).toBe(8_294_400_000);
  });
});

describe('a shared start', () => {
  it('drops the frames before it, and a block that ends before it whole', () => {
    expect(fromStart(1000, 512, 1200)).toEqual({ skip: 200 });
    expect(fromStart(1000, 512, 900)).toEqual({ skip: 0 });
    expect(fromStart(0, 512, 2000)).toEqual({ skip: 512 });
  });
});
