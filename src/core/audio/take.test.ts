import { describe, expect, it } from 'vitest';
import { TAKE_DEFAULTS, TakeMachine, type TakeEvent, type TakeSettings } from './take';

const RATE = 48000;
const ms = (m: number) => Math.round((m / 1000) * RATE);

/** Silence, then a 440 Hz tone at `amp` for `toneMs`, then silence: `before`, `toneMs`, `after` in ms. */
function burst(before: number, toneMs: number, after: number, amp = 0.5, channels = 1): Float32Array[] {
  const n = ms(before + toneMs + after);
  return Array.from({ length: channels }, (_, c) => {
    const x = new Float32Array(n);
    for (let i = ms(before); i < ms(before + toneMs); i++) x[i] = amp * Math.sin((2 * Math.PI * 440 * (i - ms(before))) / RATE + c);
    return x;
  });
}

/** The input through a machine in blocks of `size` (or the sizes given, in turn), arming at frame `armAt`. */
function run(input: Float32Array[], settings: Partial<TakeSettings>, { armAt, sizes = [128] }: { armAt?: number; sizes?: number[] } = {}) {
  const m = new TakeMachine(RATE, input.length, { ...TAKE_DEFAULTS, ...settings });
  const events: TakeEvent[] = [];
  const kept: number[][] = input.map(() => []);
  const n = input[0]!.length;
  for (let at = 0, k = 0; at < n; k++) {
    if (armAt !== undefined && at >= armAt && m.frame <= armAt) events.push(...m.arm(true));
    const size = Math.min(sizes[k % sizes.length]!, n - at);
    const step = m.push(input.map((ch) => ch.subarray(at, at + size)));
    events.push(...step.events);
    for (const chunk of step.keep) chunk.forEach((ch, c) => kept[c]!.push(...ch));
    at += size;
  }
  return { events, kept: kept.map((k) => Float32Array.from(k)), machine: m };
}

/** The first frame of the tone at or over `db` dBFS. */
function firstOver(x: Float32Array, db: number): number {
  const a = 10 ** (db / 20);
  return x.findIndex((v) => Math.abs(v) >= a);
}

describe('the take machine', () => {
  const input = burst(500, 300, 900);
  const settings = { trigger: -20, release: 200 };

  it('starts on the first sample at or over the trigger, and ends after the release', () => {
    const { events } = run(input, settings);
    const crossed = firstOver(input[0]!, -20);
    let lastLoud = input[0]!.length - 1;
    while (Math.abs(input[0]![lastLoud]!) < 0.1) lastLoud--;
    expect(events).toEqual([
      { kind: 'start', trigger: crossed, from: crossed - ms(50), armed: false },
      { kind: 'end', to: lastLoud + ms(200), why: 'release', armed: false },
    ]);
  });

  it('previews and records with the same events, and keeps nothing unarmed', () => {
    const preview = run(input, settings);
    const armed = run(input, settings, { armAt: 0 });
    expect(armed.events.map((e) => ({ ...e, armed: false }))).toEqual(preview.events);
    expect(preview.kept[0]!.length).toBe(0);
  });

  it('keeps the input sample for sample, from the pre-roll to the end, in any blocking', () => {
    const want = (() => {
      const { events } = run(input, settings);
      const s = events[0] as Extract<TakeEvent, { kind: 'start' }>;
      const e = events[1] as Extract<TakeEvent, { kind: 'end' }>;
      return input[0]!.slice(s.from, e.to);
    })();
    for (const sizes of [[128], [1], [4096], [7, 300, 128, 1, 2000]]) expect(run(input, settings, { armAt: 0, sizes }).kept[0]).toEqual(want);
  });

  it('keeps every channel, and starts on the loudest', () => {
    const stereo = burst(500, 300, 900, 0.5, 2);
    stereo[0]!.fill(0); // only the right channel sounds
    const { events, kept } = run(stereo, settings, { armAt: 0 });
    expect(events[0]).toMatchObject({ kind: 'start', trigger: firstOver(stereo[1]!, -20) });
    expect(kept).toHaveLength(2);
    expect(kept[0]!.length).toBe(kept[1]!.length);
  });

  it('sees the level after the gain: +12 dB starts a −30 dBFS tone at a −20 trigger', () => {
    const quiet = burst(100, 200, 400, 10 ** (-30 / 20) * Math.SQRT2);
    expect(run(quiet, { trigger: -20, gain: 0 }).events).toEqual([]);
    expect(run(quiet, { trigger: -20, gain: 12 }).events[0]).toMatchObject({ kind: 'start', trigger: firstOver(quiet[0]!, -32) });
  });

  it('ends at its length', () => {
    const long = burst(100, 3000, 100);
    const { events } = run(long, { trigger: -20, release: null, length: 1 });
    expect(events[1]).toMatchObject({ kind: 'end', why: 'length', to: (events[0] as { trigger: number }).trigger + RATE });
  });

  it('with no trigger, starts on arming and ends on disarming', () => {
    const m = new TakeMachine(RATE, 1, { ...TAKE_DEFAULTS, trigger: null });
    m.push([new Float32Array(1000)]);
    expect(m.arm(true)).toEqual([{ kind: 'start', trigger: 1000, from: 1000, armed: true }]);
    const step = m.push([new Float32Array(500).fill(0.001)]);
    expect(step.keep[0]![0]!.length).toBe(500);
    expect(m.arm(false)).toEqual([{ kind: 'end', to: 1500, why: 'disarm', armed: true }]);
  });

  it('keeps a take each time the trigger fires, until disarmed', () => {
    const twice = [Float32Array.from([...burst(200, 100, 400)[0]!, ...burst(200, 100, 400)[0]!])];
    const { events, machine } = run(twice, settings, { armAt: 0 });
    expect(events.map((e) => [e.kind, e.armed])).toEqual([
      ['start', true],
      ['end', true],
      ['start', true],
      ['end', true],
    ]);
    expect(machine.keepsTakes).toBe(true);
    expect(machine.arm(false)).toEqual([]);
    expect(machine.keepsTakes).toBe(false);
  });

  it('starts the next take in the next block when one ends in a block, its attack in the pre-roll', () => {
    // a take released, and loud again 60 ms later: in one block of 48000 the next waits for the next block
    const input = burst(0, 100, 0);
    const gap = burst(0, 0, 260);
    const again = burst(0, 100, 300);
    const m = new TakeMachine(RATE, 1, { ...TAKE_DEFAULTS, trigger: -20, release: 200 });
    m.arm(true);
    const one = m.push([Float32Array.from([...input[0]!, ...gap[0]!, ...again[0]!.subarray(0, ms(50))])]);
    expect(one.events.map((e) => e.kind)).toEqual(['start', 'end']);
    const two = m.push([again[0]!.subarray(ms(50))]);
    expect(two.events[0]).toMatchObject({ kind: 'start', armed: true });
    // the pre-roll: the 50 ms before the block, loud, the attack the block boundary would have cut
    expect(two.keep[0]![0]!.length).toBe(ms(50));
    expect(Math.max(...two.keep[0]![0]!)).toBeGreaterThan(0.4);
  });

  it('records a direct take whatever the trigger and the release, until stopped, then is disarmed', () => {
    const m = new TakeMachine(RATE, 1, { ...TAKE_DEFAULTS, trigger: -20, release: 200 });
    m.push([new Float32Array(1000)]);
    expect(m.arm(true, true)).toEqual([{ kind: 'start', trigger: 1000, from: 1000, armed: true, direct: true }]);
    // silence far past the release, then a burst over the trigger: one take, kept throughout
    const a = m.push([new Float32Array(ms(500))]);
    const b = m.push(burst(0, 100, 0));
    expect(a.events).toEqual([]);
    expect(b.events).toEqual([]);
    expect(b.state).toBe('recording');
    expect(m.arm(false)).toEqual([{ kind: 'end', to: 1000 + ms(600), why: 'disarm', armed: true }]);
    expect(m.keepsTakes).toBe(false);
  });

  it('ends a direct take at its length, and is disarmed after it', () => {
    const m = new TakeMachine(RATE, 1, { ...TAKE_DEFAULTS, trigger: -20, length: 1 });
    m.arm(true, true);
    const step = m.push([new Float32Array(RATE + 100)]);
    expect(step.events).toEqual([{ kind: 'end', to: RATE, why: 'length', armed: true }]);
    expect(m.keepsTakes).toBe(false);
    // the trigger previews again after it
    expect(m.push(burst(0, 50, 0)).events[0]).toMatchObject({ kind: 'start', armed: false });
  });

  it('reports releasing while below the trigger, and back when loud again', () => {
    const m = new TakeMachine(RATE, 1, { ...TAKE_DEFAULTS, trigger: -20, release: 500 });
    expect(m.push([Float32Array.of(0, 0.5)]).state).toBe('triggered');
    expect(m.push([Float32Array.of(0, 0)]).state).toBe('releasing');
    expect(m.push([Float32Array.of(0.5)]).state).toBe('triggered');
  });

  it('keeps the pre-roll set when the take starts, changed while the input is open', () => {
    const m = new TakeMachine(RATE, 1, { ...TAKE_DEFAULTS, trigger: -20, preRoll: 50 });
    m.arm(true);
    m.push([new Float32Array(RATE)]); // a second of silence: the ring full
    m.set({ ...TAKE_DEFAULTS, trigger: -20, preRoll: 400 });
    const step = m.push(burst(0, 100, 0));
    const start = step.events[0] as { trigger: number; from: number };
    expect(start.trigger - start.from).toBe(ms(400));
    expect(step.keep[0]![0]!.length).toBe(ms(400));
  });

  it('refuses settings outside its bounds', () => {
    for (const bad of [{ gain: 30 }, { trigger: -70 }, { release: 10 }, { length: 601 }]) expect(() => new TakeMachine(RATE, 1, { ...TAKE_DEFAULTS, ...bad })).toThrow(/outside/);
  });
});
