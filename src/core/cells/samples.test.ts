import { describe, expect, it } from 'vitest';
import { samplePerformance, sampleKeys, sampleSpread, SAMPLES_SECONDS, spreadProblem, spreadSeconds } from './samples';

describe('an instrument sampled note by note', () => {
  it('starts from its range, or C2 to C6', () => {
    expect(sampleSpread({ lo: 28, hi: 55 })).toMatchObject({ lo: 28, hi: 55, step: 3, seconds: 1, tail: 1, velocity: 100 });
    expect(sampleSpread(null)).toMatchObject({ lo: 36, hi: 84 });
  });

  it('takes every step from the lowest, the highest always among them', () => {
    expect(sampleKeys({ ...sampleSpread(null), lo: 36, hi: 48 })).toEqual([36, 39, 42, 45, 48]);
    expect(sampleKeys({ ...sampleSpread(null), lo: 36, hi: 47 })).toEqual([36, 39, 42, 45, 47]);
    expect(sampleKeys({ ...sampleSpread(null), lo: 60, hi: 60 })).toEqual([60]);
    expect(sampleKeys({ ...sampleSpread(null), lo: 61, hi: 60 })).toEqual([]);
  });

  it('says what is out of bounds, and refuses more seconds than its most', () => {
    const s = sampleSpread(null);
    expect(spreadProblem(s)).toBeNull();
    expect(spreadProblem({ ...s, lo: 90 })).toMatch(/above/);
    expect(spreadProblem({ ...s, hi: 128 })).toMatch(/0 to 127/);
    expect(spreadProblem({ ...s, step: 0 })).toMatch(/step/);
    expect(spreadProblem({ ...s, seconds: 0 })).toMatch(/held/);
    expect(spreadProblem({ ...s, lo: 0, hi: 127, step: 1, seconds: 2 })).toContain(`384 s is more than ${SAMPLES_SECONDS}`);
    expect(spreadProblem({ ...s, lo: 0, hi: 127, step: 1, seconds: 2, tail: 0 })).toBeNull();
  });

  it('counts its seconds, notes and tails', () => {
    expect(spreadSeconds({ ...sampleSpread(null), lo: 36, hi: 48 })).toBe(10);
  });

  it('is a one-note piece per key, held its seconds, its knobs set', () => {
    const p = samplePerformance(40, { ...sampleSpread(null), seconds: 1.5, velocity: 90 }, 'saw_bass', 'Saw bass E2', { cutoff: 0.3 });
    expect(p.end).toBe(1440);
    expect(p.voices).toEqual([{ notes: [{ track: 0, channel: 0, key: 40, velocity: 90, tick: 0, ticks: 1440 }], instrument: 'saw_bass', drums: false, knobs: { cutoff: 0.3 } }]);
    expect(samplePerformance(40, sampleSpread(null), 'saw_bass', 'x').voices[0]).not.toHaveProperty('knobs');
  });
});
