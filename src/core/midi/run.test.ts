import { describe, expect, it } from 'vitest';
import { tickAt, ticksIn } from './grid';
import { continueRun, placeAt, placeRun, retempoRun, running, startRun, stoppedRun, stopRun, tapTempo } from './run';

describe('the run', () => {
  it('starts from the top, its tick 0 at the start', () => {
    const r = startRun(stoppedRun(120, 9), 10);
    expect(running(r)).toBe(true);
    expect(tickAt(r.grid!, 0)).toBe(10);
    expect(placeAt(r, 10.5)).toBeCloseTo(4); // half a second at 120 is a beat, four sixteenths
  });

  it('stops at the first sixteenth none of whose ticks was sent, and continues from there', () => {
    // ticks sent up to 0.6 s at 120: 0 to 28, so the follower is into its fifth sixteenth and goes on from the sixth
    const stopped = stopRun(startRun(stoppedRun(120), 0), 0.6);
    expect(running(stopped)).toBe(false);
    expect(stopped.place).toBe(5);
    expect(stopRun(startRun(stoppedRun(120), 0), 0.5).place).toBe(4);
    const again = continueRun(stopped, 5);
    // the place's first tick (30) falls at the moment it continues: Song Position 5, then Continue
    expect(tickAt(again.grid!, 30)).toBeCloseTo(5);
  });

  it('keeps the tick it is on when its tempo moves', () => {
    const r = startRun(stoppedRun(120), 0);
    const faster = retempoRun(r, 1, 240);
    expect(placeAt(faster, 1)).toBeCloseTo(placeAt(r, 1));
    expect(placeAt(faster, 1.5)).toBeCloseTo(placeAt(r, 1) + 8);
    expect(retempoRun(stoppedRun(100, 3), 0, 90)).toEqual({ bpm: 90, place: 3 });
  });

  it('is placed only while stopped', () => {
    expect(placeRun(stoppedRun(120), 16).place).toBe(16);
    const r = startRun(stoppedRun(120), 0);
    expect(placeRun(r, 16)).toBe(r);
  });
});

describe('tap tempo', () => {
  it('reads the median gap from three taps on', () => {
    expect(tapTempo([0, 0.5])).toBeUndefined();
    expect(tapTempo([0, 0.5, 1])).toBe(120);
    expect(tapTempo([0, 0.5, 1.02, 1.5, 2])).toBe(120);
  });

  it('starts again after a long gap', () => {
    expect(tapTempo([0, 0.4, 0.8, 5, 5.6, 6.2])).toBe(100);
    expect(tapTempo([0, 0.4, 0.8, 5, 5.6])).toBeUndefined();
  });
});

describe('the run on the wire, through webmidi’s ClockOut (decision 095)', () => {
  it('sends Start, Stop, then Song Position and Continue from where it stopped, its tempo moved without a doubled tick', async () => {
    const { ClockOut } = await import('@yggi/webmidi/core');
    const sent: { data: number[]; at: number }[] = [];
    const out = new ClockOut({ send: (data: readonly number[], at?: number) => sent.push({ data: [...data], at: at ?? 0 }) });
    const ms = (s: number) => s * 1000;
    const feed = (r: ReturnType<typeof startRun>, from: number, to: number) => out.play(ticksIn(r.grid!, from, to), ms);
    let r = startRun(stoppedRun(120), 1);
    feed(r, 0.999, 1.5); // a beat at 120: 24 ticks
    r = retempoRun(r, 1.5, 60);
    feed(r, 1.5, 2.5); // a beat at 60: 24 more
    out.stop(2.5, ms);
    r = stopRun(r, 2.5);
    expect(r.place).toBe(8);
    r = continueRun(r, 10);
    feed(r, 9.999, 10.1);
    const kinds = sent.map((s) => s.data[0]);
    expect(kinds[0]).toBe(0xfa);
    const firstStop = kinds.indexOf(0xfc);
    expect(kinds.slice(1, firstStop).every((k) => k === 0xf8)).toBe(true);
    expect(firstStop - 1).toBe(48);
    expect(sent[firstStop + 1]!.data).toEqual([0xf2, 8, 0]);
    expect(kinds[firstStop + 2]).toBe(0xfb);
    expect(kinds[firstStop + 3]).toBe(0xf8);
    expect(sent[firstStop + 3]!.at).toBeCloseTo(10_000);
  });
});

describe('a clock heard back (decision 106)', () => {
  it('passes from 90 of 96', async () => {
    const { clockBackWords } = await import('./run');
    expect(clockBackWords(96)).toEqual({ ok: true, words: '96 of 96 clocks came back' });
    expect(clockBackWords(89)).toEqual({ ok: false, words: '89 of 96 clocks came back: 90 are needed' });
  });
});
