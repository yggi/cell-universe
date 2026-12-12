import { describe, expect, it } from 'vitest';
import { arrangementOf, PAD_GRIDS, standings } from './arrangements';
import type { Features } from './features';

const f = (seconds: number, flatness = 0.1): Features => ({
  seconds,
  peakDb: -3,
  loudnessDb: -12,
  attackMs: 5,
  fallDb: 10,
  tailDb: -20,
  sustain: 0.5,
  centroidHz: 1000,
  flatness,
  lowShare: 0.1,
  clarity: 0.5,
  slopeDb: -3,
  clips: 0,
});

describe('arrangements on an atlas (decision 103)', () => {
  it('by sound: length down, tone across', () => {
    const [short, long] = standings([f(0.1), f(100)], { kind: 'sound' });
    expect(short!.v).toBeLessThan(long!.v);
  });

  it('as an album: a row each, in order or shortest first, gaps skipped', () => {
    const list = [f(300), undefined, f(120), f(200)];
    expect(standings(list, { kind: 'album', by: 'order', across: 'tone' }).map((s) => s?.v)).toEqual([0, undefined, 1, 2]);
    expect(standings(list, { kind: 'album', by: 'length', across: 'left' }).map((s) => s?.v)).toEqual([2, undefined, 0, 1]);
  });

  it('as the EP-133’s pads: a group’s first sample on its “.” pad, bottom left, groups side by side', () => {
    const at = standings(
      Array.from({ length: 50 }, () => f(1)),
      { kind: 'pads', device: 'ep-133' },
    );
    expect(at[0]).toEqual({ u: 0, v: 3 });
    expect(at[2]).toEqual({ u: 2, v: 3 });
    expect(at[11]).toEqual({ u: 2, v: 0 });
    expect(at[12]).toEqual({ u: 3, v: 3 });
    expect(at[48]).toBeUndefined();
    expect(PAD_GRIDS['ep-133']!.word!(0, 0)).toBe('7');
  });

  it('as the Circuit Tracks’ pads: eight across, a slot’s place kept past a gap', () => {
    const at = standings([f(1), undefined, f(1), ...Array.from({ length: 6 }, () => f(1))], { kind: 'pads', device: 'circuit-tracks' });
    expect(at[1]).toBeUndefined();
    expect(at[2]).toEqual({ u: 2, v: 0 });
    expect(at[8]).toEqual({ u: 0, v: 1 });
  });

  it('knows an arrangement by its id, by sound otherwise', () => {
    expect(arrangementOf('ep-133')).toEqual({ kind: 'pads', device: 'ep-133' });
    expect(arrangementOf('nonsense')).toEqual({ kind: 'sound' });
  });
});
