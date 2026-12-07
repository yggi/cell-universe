import { describe, expect, it } from 'vitest';
import { MarkerJob, markersOf } from './markers';
import { HueJob } from './hue';

const RATE = 8000;
const tone = (n: number, hz: number, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / RATE));

describe("a recording's markers (decision 084)", () => {
  it('marks its peak, a clipped run, a silence, a start and an offset', () => {
    const x = new Float32Array(RATE * 2);
    x.set(tone(RATE / 2, 220), 0);
    x.set(tone(RATE / 2, 220), RATE * 1.25);
    x.fill(1, 1000, 1010);
    const m = markersOf(x, RATE);
    expect(m.find((k) => k.kind === 'peak')?.at).toBe(1000);
    expect(m.filter((k) => k.kind === 'clip').map((k) => [k.at, k.to])).toEqual([[1000, 1010]]);
    const s = m.filter((k) => k.kind === 'silence');
    expect(s).toHaveLength(2); // between the notes, and the last quarter second
    expect(s[0]!.at).toBeGreaterThanOrEqual(RATE / 2);
    expect(s[0]!.to).toBeLessThanOrEqual(RATE * 1.25 + 80);
    expect(m.some((k) => k.kind === 'onset' && Math.abs(k.at - RATE * 1.25) < 100)).toBe(true);
    expect(m.some((k) => k.kind === 'dc')).toBe(false);
    expect(markersOf(new Float32Array(1000).fill(0.2), RATE, 0, 1000, { kinds: ['dc'] })[0]?.label).toContain('20.0 %');
  });
});

describe("a long recording's markers, a stretch at a time", () => {
  it('finds what one pass finds, spans joined across stretches', () => {
    const x = new Float32Array(RATE * 3);
    x.set(tone(RATE, 220), 0);
    x.set(tone(RATE / 2, 220, 0.8), RATE * 2);
    const job = new MarkerJob(x, RATE, { kinds: ['peak', 'silence'] }, 1000);
    while (job.step());
    const whole = markersOf(x, RATE, 0, x.length, { kinds: ['peak', 'silence'] });
    expect(job.found.filter((m) => m.kind === 'silence').map((m) => [m.at, m.to])).toEqual(whole.filter((m) => m.kind === 'silence').map((m) => [m.at, m.to]));
    expect(job.found.find((m) => m.kind === 'peak')?.at).toBe(whole.find((m) => m.kind === 'peak')?.at);
  });
});

describe('the colour a sound casts', () => {
  it("colours a clear note in its pitch's hue and leaves noise grey", () => {
    const x = new Float32Array(RATE * 2);
    x.set(tone(RATE, 440), 0);
    let s = 1;
    for (let i = RATE; i < 2 * RATE; i++) x[i] = ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 0.8;
    const job = new HueJob(x, RATE, 0, x.length, 8);
    while (job.step(3));
    const c = job.columns.map((k) => k!);
    expect(c[1]!.sat).toBeGreaterThan(0.8);
    expect(c[1]!.hue).toBeCloseTo(270, 0); // A, violet
    expect(c[6]!.sat).toBeLessThan(0.2);
    expect(c[1]!.hi).toBeCloseTo(0.5, 1);
  });
});
