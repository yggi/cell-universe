import { describe, expect, it } from 'vitest';
import { ringSeconds, Sampler, type SamplerWrite } from './sampler';
import type { TakeSettings } from './take';

const RATE = 1000;
const BLOCK = 50;
const SETTINGS: TakeSettings = { gain: 0, trigger: -20, release: 100, preRoll: 0, length: 30 };

/** A mono input of `seconds`, silent but for hits of 0.5 from each start for `long` s, in blocks of 50 frames. */
function input(seconds: number, hits: readonly number[], long = 0.2): Float32Array[] {
  const x = new Float32Array(seconds * RATE);
  for (const h of hits) for (let i = Math.round(h * RATE); i < Math.round((h + long) * RATE); i++) x[i] = 0.5;
  const out: Float32Array[] = [];
  for (let i = 0; i < x.length; i += BLOCK) out.push(x.subarray(i, i + BLOCK));
  return out;
}

/** Each take's first frame, frames written, end and cuts, by running the blocks through. */
function run(s: Sampler, blocks: readonly Float32Array[], before?: (i: number) => SamplerWrite[]) {
  const takes = new Map<number, { from: number; frames: number; to?: number; cuts?: readonly number[]; why?: string; direct: boolean }>();
  const apply = (ws: readonly SamplerWrite[]) => {
    for (const w of ws)
      if (w.op === 'open') takes.set(w.take, { from: w.from, frames: 0, direct: w.direct });
      else if (w.op === 'append') takes.get(w.take)!.frames += w.data[0]!.length;
      else Object.assign(takes.get(w.take)!, { to: w.to, cuts: w.cuts, why: w.why });
  };
  blocks.forEach((b, i) => {
    if (before) apply(before(i));
    apply(s.push([b]).writes);
  });
  return [...takes.values()];
}

describe('the sample recorder (decision 090)', () => {
  it('previews: three slices named, nothing written', () => {
    const s = new Sampler(RATE, 1, SETTINGS, { seconds: 10, marginMs: 100 });
    expect(run(s, input(4, [0.5, 1.5, 2.5]))).toEqual([]);
    expect(s.slices.map((x) => [x.from, x.to])).toEqual([
      [500, 799],
      [1500, 1799],
      [2500, 2799],
    ]);
  });

  it('keeps a slice by hand while the ring holds it, its margin with it, and not once it has gone', () => {
    const s = new Sampler(RATE, 1, SETTINGS, { seconds: 5, marginMs: 100 });
    run(s, input(4, [0.5, 1.5, 2.5]));
    const kept = s.hand(1500, 1799);
    expect('problem' in kept ? kept.problem : [kept.from, kept.data[0]!.length]).toEqual([1400, 499]);
    run(s, input(4, []));
    expect(s.hand(500, 800)).toEqual({ problem: 'it has left the rolling buffer' });
  });

  it('armed: each slice kept with its margin, slices whose margins meet one take, the ring running on', () => {
    const s = new Sampler(RATE, 1, SETTINGS, { seconds: 10, marginMs: 150 });
    // a slice ends at its last loud frame and the release: 2.0 s's at 2.299, its tail to 2.449; 2.59's margin starts at 2.44
    const takes = run(s, input(5, [0.5, 2.0, 2.59, 4.0]), (i) => (i === 0 ? s.setMode('armed') : []));
    expect(takes.map((t) => [t.from, t.from + t.frames, t.why])).toEqual([
      [350, 949, 'release'],
      [1850, 3039, 'release'],
      [3850, 4449, 'release'],
    ]);
    expect(s.slices.map((x) => x.take)).toEqual([1, 2, 2, 3]);
  });

  it('paused, holds the ring: nothing goes in or is found, until let go; armed lets it go', () => {
    const s = new Sampler(RATE, 1, SETTINGS, { seconds: 5, marginMs: 100 });
    run(s, input(1, [0.5]));
    expect(s.pause(true)).toBe(true);
    run(s, input(2, [0.5, 1.5]));
    expect([s.ring.end, s.slices.length]).toEqual([1000, 1]);
    s.pause(false);
    run(s, input(1, [0.5]));
    expect([s.ring.end, s.slices.length]).toEqual([2000, 2]);
    s.pause(true);
    s.setMode('armed');
    expect(s.paused).toBe(false);
  });

  it('armed while a slice sounds keeps it from its start', () => {
    const s = new Sampler(RATE, 1, SETTINGS, { seconds: 10, marginMs: 100 });
    const takes = run(s, input(2, [0.5], 0.6), (i) => (i === 14 ? s.setMode('armed') : []));
    expect(takes.map((t) => [t.from, t.from + t.frames])).toEqual([[400, 1299]]);
  });

  it('direct: one take, nothing let go, each slice in it a cut', () => {
    const s = new Sampler(RATE, 1, SETTINGS, { seconds: 5, marginMs: 100 });
    const blocks = input(8, [1.0, 3.0, 5.5]);
    const takes = run(s, blocks, (i) => (i === 10 ? s.setMode('direct') : i === 140 ? s.setMode('preview') : []));
    expect(takes).toEqual([{ from: 500, frames: 6500, to: 7000, cuts: [500, 2500, 5000], why: 'disarm', direct: true }]);
    expect(s.mode).toBe('preview');
  });

  it('direct ends at its length, and back to previewing', () => {
    const s = new Sampler(RATE, 1, { ...SETTINGS, length: 2 }, { seconds: 5 });
    const takes = run(s, input(4, []), (i) => (i === 0 ? s.setMode('direct') : []));
    expect(takes.map((t) => [t.frames, t.why])).toEqual([[2000, 'length']]);
    expect(s.mode).toBe('preview');
  });

  it('armed with no trigger is direct', () => {
    const s = new Sampler(RATE, 1, { ...SETTINGS, trigger: null }, { seconds: 5 });
    s.setMode('armed');
    expect(s.mode).toBe('direct');
  });

  it('shortens a ring past 128 MiB', () => {
    expect(ringSeconds(300, 48000, 2)).toBe(300);
    expect(ringSeconds(300, 96000, 2)).toBe(174);
  });
});
