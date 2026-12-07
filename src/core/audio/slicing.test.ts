import { describe, expect, it } from 'vitest';
import { evenCuts, nearestZero, onsets, sliceInfo, sliceTitles, soundingSpan } from './slicing';

const RATE = 48000;
/** Silence with a decaying burst of a tone at each of `at` seconds, `seconds` long. */
function hits(seconds: number, at: readonly number[], hz = 110): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (const t of at) {
    const a = Math.round(t * RATE);
    for (let i = a; i < out.length; i++) {
      const u = (i - a) / RATE;
      out[i]! += 0.8 * Math.sin(2 * Math.PI * hz * u) * Math.exp(-u * 20);
    }
  }
  return out;
}

describe('cuts suggested', () => {
  it('spreads n slices evenly', () => {
    expect(evenCuts(0, 1000, 4)).toEqual([250, 500, 750]);
    expect(evenCuts(100, 200, 1)).toEqual([]);
  });

  it('finds where each hit starts, just ahead of it', () => {
    const found = onsets(hits(2, [0, 0.5, 1, 1.5]), RATE, 0, 2 * RATE);
    expect(found).toHaveLength(3);
    found.forEach((f, i) => {
      expect(f).toBeLessThanOrEqual((i + 1) * 0.5 * RATE);
      expect(f).toBeGreaterThan((i + 1) * 0.5 * RATE - 0.011 * RATE);
    });
  });

  it('moves a cut to the nearest zero crossing', () => {
    const tone = hits(0.1, [0], 1000);
    const z = nearestZero(tone, 30, 48);
    expect(Math.sign(tone[z - 1]!)).not.toBe(Math.sign(tone[z]!));
    expect(Math.abs(z - 30)).toBeLessThanOrEqual(24);
  });

  it('keeps the stretch that sounds', () => {
    const [a, b] = soundingSpan(hits(2, [0.5]), RATE, 0, 2 * RATE);
    expect(a / RATE).toBeCloseTo(0.5, 1);
    expect(b / RATE).toBeGreaterThan(0.7);
    expect(b / RATE).toBeLessThan(1.2);
  });
});

describe('a slice measured', () => {
  it('says its length, its peak and a word for its name', () => {
    const s = sliceInfo(hits(0.5, [0], 55), RATE, 0, 0.5 * RATE);
    expect(s.seconds).toBe(0.5);
    expect(s.peakDb).toBeGreaterThan(-3);
    expect(s.word).toBe('kick');
    expect(s.tags.map((t) => t.tag)).toContain('percussive');
  });

  it('is titled by its number and its word', () => {
    expect(sliceTitles('beat', [{ word: 'kick' }, {}, undefined])).toEqual(['beat 1 kick', 'beat 2', 'beat 3']);
  });
});
