// A sequencer played live: on the transport's clock while it runs, else on one of its own its keys start.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withSequence } from '../core/cells/sequence';
import { patternOf } from '../core/cells/sequencer';
import type { PlayedBy } from '../core/perform/play-rules';
import { SEED_CELLS_PROCESSORS } from '../core/seed';
import { ownClock, runPlayClock } from './play-clock';
import { SequencerRun, type TakesKeys } from './sequencer-run';

const seed = SEED_CELLS_PROCESSORS.find((p) => p.slug === 'sequencer')!.text;
const step = (note: number, gate = 0.5) => ({ notes: [note], velocity: 1, gate, chance: 0, repeats: 1 });
const pattern = patternOf(withSequence(seed, { steps: [step(0), step(3), step(7), step(10)] }))!;

describe('a sequencer run live', () => {
  let now = 0;
  let sent: [ms: number, key: number, down: boolean][] = [];
  let run: SequencerRun | null = null;
  const start = (by: PlayedBy, of = pattern) =>
    (run = new SequencerRun(
      { pattern: of, by },
      (key, v, ms) => sent.push([Math.round(ms), key, v > 0]),
      () => 120,
      () => now,
    ));
  const pass = (ms: number) => {
    for (const to = now + ms; now < to; now += 10) vi.advanceTimersByTime(10);
  };
  const struck = () => sent.filter((x) => x[2]).map(([ms, key]) => [ms, key]);
  beforeEach(() => {
    vi.useFakeTimers();
    now = 0;
    sent = [];
  });
  afterEach(() => {
    run?.stop();
    vi.useRealTimers();
  });

  it('starts with its first key where no transport runs, and stops with the last', () => {
    const r = start({ run: 'trigger', transpose: 'beat' });
    pass(500);
    expect(sent).toEqual([]);
    now = 500;
    r.strike(48, 100);
    pass(400);
    // (a sixteenth at 120 is 125 ms, its clock 40 ms after the key)
    expect(struck()).toEqual([
      [540, 48],
      [665, 51],
      [790, 55],
      [915, 58],
    ]);
    expect(Math.floor(r.place()! / 6)).toBe(2);
    r.letGo(48);
    pass(400);
    expect(struck()).toHaveLength(4);
    expect(r.place()).toBeUndefined();
    // (every note it struck let go, half its step after)
    expect(sent.filter((x) => !x[2]).map(([ms, key]) => [ms, key])).toEqual([
      [603, 48],
      [728, 51],
      [853, 55],
      [978, 58],
    ]);
  });

  it('keeps the transport’s time, and is silent with it once it stops', () => {
    start({ run: 'transport', transpose: 'bar' });
    pass(300);
    expect(sent).toEqual([]);
    const stop = runPlayClock(ownClock(60, 320));
    pass(800);
    expect(struck()).toEqual([
      [320, 60],
      [570, 63],
      [820, 67],
      [1070, 70],
    ]);
    stop();
    pass(800);
    expect(struck()).toHaveLength(4);
  });

  it('lets a note go before the same key is struck again, and everything as it is stopped', () => {
    const r = start({ run: 'trigger', transpose: 'off' }, patternOf(withSequence(seed, { steps: [step(0, 1), step(0, 1)] }))!);
    r.strike(72, 100);
    pass(300);
    const downs = sent.map((x) => x[2]);
    expect(downs.slice(0, 4)).toEqual([true, false, true, false]);
    r.stop();
    const left = sent.reduce((n, x) => n + (x[2] ? 1 : -1), 0);
    expect(left).toBe(0);
  });

  it('while its keys are written, hears them as they are struck and lets them neither move nor start the pattern', () => {
    let takes: TakesKeys | undefined = { strike: () => 9, letGo: () => {} };
    run = new SequencerRun(
      { pattern, by: { run: 'trigger', transpose: 'beat' } },
      (key, v, ms) => sent.push([Math.round(ms), key, v > 0]),
      () => 120,
      () => now,
      { by: () => takes },
    );
    // (while it stands: heard, and nothing starts)
    run.strike(72, 90);
    pass(300);
    run.letGo(72);
    expect(sent).toEqual([
      [0, 72, true],
      [300, 72, false],
    ]);
    // (with the transport it plays over C4, a key left to the hand for as long as is said: 9 ticks, 187 ms at 120)
    const stop = runPlayClock(ownClock(120, 400));
    pass(200);
    sent = [];
    run.strike(67, 90);
    run.letGo(67);
    pass(600);
    expect(struck()).toEqual([
      [500, 67],
      [775, 70],
      [900, 60],
      [1025, 63],
    ]);
    // (switched off, it is silent till a key starts it again)
    takes = undefined;
    pass(100);
    sent = [];
    pass(600);
    expect(struck()).toEqual([]);
    stop();
  });
});
