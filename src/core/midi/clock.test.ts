import { describe, expect, it } from 'vitest';
import { ClockFollower, positionText, tempoOf } from './clock';

const clocks = (f: ClockFollower, n: number, bpm: number, from = 0): number => {
  const gap = 60_000 / (24 * bpm);
  let t = from;
  for (let i = 0; i < n; i++) f.take([0xf8], (t = from + i * gap));
  return t;
};

describe('a MIDI clock followed (decision 075)', () => {
  it('reads a tempo from 24 clocks a quarter, once enough came', () => {
    const f = new ClockFollower();
    clocks(f, 5, 120);
    expect(f.state(100).bpm).toBeUndefined();
    const t = clocks(f, 48, 120);
    expect(f.state(t).bpm).toBe(120);
  });

  it('keeps its tempo through one late clock', () => {
    const times = Array.from({ length: 30 }, (_, i) => i * 20.8333 + (i === 10 ? 9 : 0));
    expect(tempoOf(times)).toBeCloseTo(120, 0);
  });

  it('forgets its tempo once clocks stop coming', () => {
    const f = new ClockFollower();
    const t = clocks(f, 30, 90);
    expect(f.state(t + 500).bpm).toBe(90);
    expect(f.state(t + 1500).bpm).toBeUndefined();
  });

  it('follows Start, Stop, Continue and Song Position, counting sixteenths while it runs', () => {
    const f = new ClockFollower();
    expect(f.take([0xfa], 0)).toBe(true);
    expect(f.state(0)).toMatchObject({ running: true, position: 0 });
    clocks(f, 24, 120, 1);
    expect(f.state(600).position).toBe(4);
    f.take([0xfc], 600);
    clocks(f, 12, 120, 601);
    expect(f.state(900)).toMatchObject({ running: false, position: 4 });
    f.take([0xf2, 0x10, 0x01], 901);
    expect(f.state(901).position).toBe(144);
    f.take([0xfb], 902);
    expect(f.state(902).running).toBe(true);
  });

  it('ignores what is not the clock, Start, Stop or a position', () => {
    expect(new ClockFollower().take([0x90, 60, 100], 0)).toBe(false);
    expect(new ClockFollower().take([0xfe], 0)).toBe(false);
  });

  it('says a position as bars, beats and sixteenths', () => {
    expect(positionText(0)).toBe('1.1.1');
    expect(positionText(144)).toBe('10.1.1');
    expect(positionText(23)).toBe('2.2.4');
  });
});
