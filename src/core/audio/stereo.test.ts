import { describe, expect, it } from 'vitest';
import { downmix, pickChannels, pickedCount, readStereo } from './stereo';

const rate = 8000;
const sine = (hz: number, n: number, a = 0.5, from = 0, to = n) =>
  Float32Array.from({ length: n }, (_, i) => (i >= from && i < to ? a * Math.sin((2 * Math.PI * hz * i) / rate) : 0));
let seed = 7;
const noise = (n: number, a = 0.3) =>
  Float32Array.from({ length: n }, () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return a * ((seed / 0x7fffffff) * 2 - 1);
  });

describe('a downmix (decision 086)', () => {
  const l = Float32Array.of(1, 0.5);
  const r = Float32Array.of(0, -0.5);
  it('is the mean at the centre, one side alone at either end', () => {
    expect([...downmix([l, r])]).toEqual([0.5, 0]);
    expect([...downmix([l, r], -1)]).toEqual([1, 0.5]);
    expect([...downmix([l, r], 1)]).toEqual([0, -0.5]);
  });
  it('leaves one channel as it is, and averages more than two', () => {
    expect([...downmix([l])]).toEqual([1, 0.5]);
    expect([...downmix([l, r, Float32Array.of(0.5, 0)])].map((v) => +v.toFixed(4))).toEqual([0.5, 0]);
  });
  it('picks what a recipe asks (decision 088)', () => {
    expect(pickChannels([l, r], undefined)).toEqual([l, r]);
    expect(pickChannels([l, r], 'left')).toEqual([l]);
    expect(pickChannels([l, r], 'right')).toEqual([r]);
    expect(pickChannels([l], 'right')).toEqual([l]);
    expect(pickChannels([l, r], 'mono', -1)).toEqual([l]);
    expect(pickChannels([l, r], [2, 1])).toEqual([r, l]);
    expect(pickChannels([l, r], [2, 3])).toEqual([r]);
    expect(pickChannels([l], [3])).toEqual({ problem: 'the recipe plays channel 3; the recording has 1' });
    expect([pickedCount(2, undefined), pickedCount(2, 'mono'), pickedCount(8, [5, 6]), pickedCount(2, [5, 6])]).toEqual([2, 1, 2, 1]);
  });
});

describe('a pair of channels read', () => {
  const n = rate * 2;
  it('is mono when both carry the same sound', () => {
    const x = sine(220, n);
    expect(readStereo(x, x.slice(), rate).kind).toBe('mono');
  });
  it('is mono when silent', () => {
    expect(readStereo(new Float32Array(n), new Float32Array(n), rate).kind).toBe('mono');
  });
  it('is one-sided when one side is all but silent', () => {
    const r = readStereo(sine(220, n), sine(220, n, 0.005), rate);
    expect(r.kind).toBe('one-sided');
    expect(r.why).toMatch(/right/);
  });
  it('is two voices when the sides sound at different times and share nothing', () => {
    // a voice on the left in the first and third quarters, another on the right in the second and fourth
    const q = n / 4;
    const l = sine(220, n, 0.5, 0, q);
    l.set(sine(220, n, 0.5, 0, q).subarray(0, q), 2 * q);
    const r = sine(330, n, 0.5, q, 2 * q);
    r.set(sine(330, n, 0.5, 0, q).subarray(0, q), 3 * q);
    const s = readStereo(l, r, rate);
    expect(s.kind).toBe('dual');
    expect(s.why).toMatch(/two voices/);
  });
  it('is a stereo picture when one sound sits between them', () => {
    // the same sound panned a little left, with a little of its own on each side (a room)
    const x = sine(220, n);
    const a = noise(n, 0.05);
    const b = noise(n, 0.05);
    const l = Float32Array.from(x, (v, i) => 0.8 * v + a[i]!);
    const r = Float32Array.from(x, (v, i) => 0.5 * v + b[i]!);
    expect(readStereo(l, r, rate).kind).toBe('stereo');
  });
});
