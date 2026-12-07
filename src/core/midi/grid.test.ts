import { describe, expect, it } from 'vitest';
import { ClockFollower } from './clock';
import { gridFrom, retempo, tickAt, tickOf, ticksIn } from './grid';

describe('the clock’s grid (decision 080)', () => {
  it('gives a window’s ticks as ClockOut takes them, 24 a quarter note, none before tick 0', () => {
    const g = gridFrom(120, 1); // a tick each 1/48 s
    const w = ticksIn(g, 0.9, 1 + 2.5 / 48)!;
    expect(w.first).toBe(0);
    expect(w.at.map((t) => Math.round((t - 1) * 48 * 1000) / 1000)).toEqual([0, 1, 2]);
    expect(w.before).toBe(-Infinity);
    const later = ticksIn(g, 1 + 3 / 48, 1 + 4.5 / 48)!;
    expect(later.first).toBe(3);
    expect(later.before).toBeCloseTo(1 + 2 / 48, 9);
    expect(ticksIn(g, 2, 2)).toBeNull();
  });

  it('keeps its tick through a change of tempo, and starts at a Song Position', () => {
    const g = gridFrom(120, 0);
    const h = retempo(g, 1, 60);
    expect(tickOf(h, 1)).toBeCloseTo(48, 9);
    expect(tickAt(h, 72)).toBeCloseTo(2, 9);
    expect(tickOf(gridFrom(120, 10, 4), 10)).toBeCloseTo(24, 9);
  });
});

describe('a clock followed and locked (decision 080)', () => {
  it('says where its tick 0 fell, from a Start or a Song Position', () => {
    const f = new ClockFollower();
    const tick = 1000 / 48; // 120 BPM in ms
    f.take([0xfa], 99);
    for (let k = 0; k < 30; k++) f.take([0xf8], 100 + k * tick);
    const s = f.state(100 + 29 * tick);
    expect(s.bpm).toBe(120);
    expect(s.origin).toBeCloseTo(100, 6);
    f.take([0xfc], 800);
    expect(f.state(800).origin).toBeUndefined();
    f.take([0xf2, 4, 0], 900);
    f.take([0xfb], 901);
    for (let k = 0; k < 3; k++) f.take([0xf8], 910 + k * tick);
    // Song Position 4 is tick 24: the first clock after it is tick 24, so tick 0 fell 24 ticks before it
    expect(f.state(910 + 2 * tick).origin).toBeCloseTo(910 - 24 * tick, 6);
  });
});
