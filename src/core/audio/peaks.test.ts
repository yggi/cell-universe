import { describe, expect, it } from 'vitest';
import { PEAK_BLOCK, peaksOf, peaksPath, peaksTake, readPeaks, takePeaks, writePeaks } from './peaks';

const take = Float32Array.from({ length: 48000 * 3 + 100 }, (_, i) => Math.sin(i * 0.013) * (i / (48000 * 3)) - 0.1);

describe('peaks', () => {
  it("keep each block's min and max, the last block short", () => {
    const p = peaksOf(take, 48000);
    expect(p.minmax.length).toBe(2 * Math.ceil(take.length / PEAK_BLOCK));
    const b = 100;
    const block = take.subarray(b * PEAK_BLOCK, (b + 1) * PEAK_BLOCK);
    expect([p.minmax[b * 2], p.minmax[b * 2 + 1]]).toEqual([Math.min(...block), Math.max(...block)]);
    const last = take.subarray(Math.floor(take.length / PEAK_BLOCK) * PEAK_BLOCK);
    expect(p.minmax.at(-1)).toBe(Math.max(...last));
  });

  it('read back bit for bit, and refuse another file, another version or a wrong length', () => {
    const p = peaksOf(take, 48000);
    const bytes = writePeaks(p);
    expect(bytes.length).toBe(24 + p.minmax.length * 4);
    expect(readPeaks(bytes)).toEqual(p);
    expect(readPeaks(bytes.subarray(1))).toEqual({ problem: 'not a peaks file' });
    const old = bytes.slice();
    old[4] = 9;
    expect(readPeaks(old)).toMatchObject({ problem: expect.stringMatching(/version 9/) });
    expect(readPeaks(bytes.subarray(0, bytes.length - 4))).toEqual({ problem: 'a peaks file of the wrong length' });
  });

  it("draw as a take of the recording's duration, its envelope the recording's at a block's width", () => {
    const p = peaksOf(take, 48000);
    const t = peaksTake(p);
    expect(t.channels[0]!.length / t.sampleRate).toBeCloseTo(Math.ceil(take.length / PEAK_BLOCK) * (PEAK_BLOCK / 48000), 9);
    // a stretch of whole blocks: the min and max of the take's samples there and of the peaks' are the same
    const [a, b] = [40 * PEAK_BLOCK, 90 * PEAK_BLOCK];
    const of = (x: Float32Array) => [Math.min(...x), Math.max(...x)];
    expect(of(t.channels[0]!.subarray(80, 180))).toEqual(of(take.subarray(a, b)));
  });

  it('draw a short take with a pair a column, its duration and envelope the same', () => {
    const p = peaksOf(take.subarray(0, 10 * PEAK_BLOCK), 48000);
    const t = peaksTake(p, 4000);
    expect(t.channels[0]!.length).toBeGreaterThanOrEqual(4000);
    expect(t.channels[0]!.length / t.sampleRate).toBeCloseTo(peaksTake(p).channels[0]!.length / peaksTake(p).sampleRate, 9);
    const of = (x: Float32Array) => [Math.min(...x), Math.max(...x)];
    expect(of(t.channels[0]!)).toEqual(of(p.minmax));
    expect(peaksTake(p, 0).channels[0]).toBe(p.minmax);
  });

  it('are kept under .peaks/ by the hash of the file', () => {
    expect(peaksPath(`sha256:${'ab'.repeat(32)}`)).toBe(`.peaks/${'ab'.repeat(32)}.peaks`);
  });

  it('hand a view their blocks as its own, the mins and maxes apart, and nothing for another take', () => {
    const p = peaksOf(take, 48000);
    const t = takePeaks(p, take.length, 48000)!;
    expect(t.block).toBe(PEAK_BLOCK);
    expect(t.min.length).toBe(p.minmax.length / 2);
    expect([t.min[7], t.max[7]]).toEqual([p.minmax[14], p.minmax[15]]);
    expect(takePeaks(p, take.length - 1, 48000)).toBeUndefined();
    expect(takePeaks(p, take.length, 44100)).toBeUndefined();
    expect(takePeaks(undefined, take.length, 48000)).toBeUndefined();
  });
});
