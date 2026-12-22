import { compileSource, createPlayer } from '@yggi/cells';
import { controlsOf } from '@yggi/cells/edit';
import { describe, expect, it } from 'vitest';
import { freeKeyOf } from '../perform/face';
import { AUDIO_INPUT, takesInput } from './audio';
import { SEED_AUDIO_PROCESSORS } from '../seed';

const RATE = 48000;
/** The tape echo over a click of 5 ms at 0.1 s: its loudest sample in each 50 ms, above −40 dB, by its start in seconds. */
function heard(text: string, sets: readonly [number, number][] = []): Map<number, number> {
  const player = createPlayer({ sampleRate: RATE });
  expect(player.load(text).ok).toBe(true);
  for (const [free, value] of sets) expect(player.set(free, value)).toBe(true);
  const click = new Float32Array(RATE * 3);
  for (let i = 0; i < 240; i++) click[Math.round(RATE * 0.1) + i] = Math.sin(i / 3) * 0.8;
  player.input(AUDIO_INPUT, 0, [click]);
  const mix = player.render(RATE * 3).mix[0];
  const out = new Map<number, number>();
  for (let w = 0; w < 60; w++) {
    let peak = 0;
    for (let i = w * 2400; i < (w + 1) * 2400; i++) peak = Math.max(peak, Math.abs(mix[i]!));
    if (peak > 0.01) out.set(Math.round(w * 50) / 1000, peak);
  }
  return out;
}

describe('a processor of audio written in cells (decision 180)', () => {
  it('plays over the live input named in, on a line of its own', () => {
    expect(takesInput('&in s=input(in)\n&out map=sample [&in]')).toBe(true);
    expect(takesInput('&guitar lpf=900 s=input(in)\n&out map=sample [&guitar]')).toBe(true);
    expect(takesInput('&ep s=input(EP-133)\n&out map=sample [&ep]')).toBe(false);
    expect(takesInput('# s=input(in)\n&lead s=saw loop=C4')).toBe(false);
  });

  const echo = SEED_AUDIO_PROCESSORS.find((p) => p.slug === 'tape-echo')!;
  it('the seed’s tape echo compiles with no diagnostic, over the input, its four controls moved live', () => {
    const r = compileSource(echo.text);
    expect(r.diagnostics.map((d) => d.message)).toEqual([]);
    expect(takesInput(echo.text)).toBe(true);
    expect(controlsOf(r, echo.text).map((c) => [c.label, c.played])).toEqual([
      [expect.any(String), true],
      [expect.any(String), true],
      [expect.any(String), true],
      [expect.any(String), true],
    ]);
  });
  it('the tape echo with its `dry` at 0 brings back the echo alone, as a shared effect does (decision 197)', () => {
    const controls = controlsOf(compileSource(echo.text), echo.text);
    const dry = controls.find((c) => freeKeyOf(c, controls) === 'dry')!;
    const wet = heard(echo.text, [[dry.index, 0]]);
    const both = heard(echo.text);
    expect(both.has(0.1)).toBe(true);
    expect(wet.has(0.1)).toBe(false);
    // (what comes back is what came back with the input beside it, to the sample's level)
    both.delete(0.1);
    expect(wet.size).toBeGreaterThan(3);
    expect([...wet]).toEqual([...both]);
  });
  it('the tape echo repeats a click each lap of its loop, 0.4 s at 150 bpm, each repeat quieter; a lap of 0.6 s at 100 bpm, set live', () => {
    // (a repeat's start: the first of a run of windows, the head's wander moving it a window either way)
    const at = (h: Map<number, number>) => [...h.keys()].filter((t) => !h.has(Math.round((t - 0.05) * 1000) / 1000));
    const near = (got: number[], want: number[]) => expect(got.slice(0, want.length).map((t, i) => Math.abs(t - want[i]!) < 0.06)).toEqual(want.map(() => true));
    const first = heard(echo.text);
    near(at(first), [0.1, 0.5, 0.9, 1.3]);
    const levels = at(first).map((t) => Math.max(first.get(t)!, first.get(Math.round((t + 0.05) * 1000) / 1000) ?? 0));
    for (let i = 2; i < 4; i++) expect(levels[i]!).toBeLessThan(levels[i - 1]!);
    near(at(heard(echo.text, [[0, 100]])), [0.1, 0.7, 1.3]);
  });

  it('the reverb lets its input through as it came, and with its `dry` at 0 is the room alone (decision 197)', () => {
    const reverb = SEED_AUDIO_PROCESSORS.find((p) => p.slug === 'reverb')!;
    const r = compileSource(reverb.text);
    expect(r.diagnostics.map((d) => d.message)).toEqual([]);
    const controls = controlsOf(r, reverb.text);
    expect(controls.map((c) => [freeKeyOf(c, controls), c.played])).toEqual([
      ['tone', true],
      ['in', true],
      ['dry', true],
    ]);
    const at = (key: string) => controls.find((c) => freeKeyOf(c, controls) === key)!.index;
    const play = (sets: readonly [number, number][]) => {
      const player = createPlayer({ sampleRate: RATE });
      player.load(reverb.text);
      for (const [free, value] of sets) player.set(free, value);
      const click = new Float32Array(RATE);
      for (let i = 0; i < 240; i++) click[4800 + i] = Math.sin(i / 3) * 0.8;
      player.input(AUDIO_INPUT, 0, [click]);
      const mix = player.render(RATE).mix[0];
      const peak = (from: number, to: number) => mix.slice(from, to).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
      return { click: peak(4800, 5040), tail: peak(9600, RATE) };
    };
    const both = play([]);
    const wet = play([[at('dry'), 0]]);
    const none = play([
      [at('dry'), 0],
      [at('in'), 0],
    ]);
    expect(both.click).toBeGreaterThan(1);
    // (the room starts 10 ms after the click: nothing of the click itself is left)
    expect(wet.click).toBeLessThan(both.click / 1000);
    expect(wet.tail).toBeGreaterThan(0.005);
    expect(wet.tail).toBeCloseTo(both.tail, 6);
    expect(none.tail).toBeLessThan(1e-6);
  });

  /** A sine of `hz` at `amp` through a text, its controls set: its level over the second half of a second, as an RMS. */
  function rms(text: string, hz: number, amp: number, sets: readonly [number, number][] = []): number {
    const player = createPlayer({ sampleRate: RATE });
    expect(player.load(text).ok).toBe(true);
    for (const [free, value] of sets) expect(player.set(free, value)).toBe(true);
    const sine = new Float32Array(RATE);
    for (let i = 0; i < RATE; i++) sine[i] = amp * Math.sin((2 * Math.PI * hz * i) / RATE);
    player.input(AUDIO_INPUT, 0, [sine]);
    const mix = player.render(RATE).mix[0]!;
    let sum = 0;
    for (let i = RATE / 2; i < RATE; i++) sum += mix[i]! * mix[i]!;
    return Math.sqrt(sum / (RATE / 2));
  }
  const filter = SEED_AUDIO_PROCESSORS.find((p) => p.slug === 'filter')!;
  const compressor = SEED_AUDIO_PROCESSORS.find((p) => p.slug === 'compressor')!;
  it('the seed’s filter and compressor compile with no diagnostic, over the input, every control moved live, cutoffs turned as frequencies', () => {
    for (const [p, n] of [
      [filter, 6],
      [compressor, 6],
    ] as const) {
      const r = compileSource(p.text);
      expect(r.diagnostics.map((d) => d.message)).toEqual([]);
      expect(takesInput(p.text)).toBe(true);
      const controls = controlsOf(r, p.text);
      expect(controls.map((c) => c.played)).toEqual(Array(n).fill(true));
      if (p === filter) expect(controls.filter((c) => c.scale === 'log').map((c) => c.label)).toEqual(['hpf', 'lpf']);
    }
  });
  it('the filter passes 100 Hz and 5 kHz open, loses 5 kHz under a high cut of 500 Hz and 100 Hz over a low cut of 1 kHz', () => {
    const open = [rms(filter.text, 100, 0.3), rms(filter.text, 5000, 0.3)];
    expect(Math.min(...open)).toBeGreaterThan(0.1);
    expect(rms(filter.text, 5000, 0.3, [[2, 500]])).toBeLessThan(open[1]! / 100);
    expect(rms(filter.text, 100, 0.3, [[0, 1000]])).toBeLessThan(open[0]! / 100);
  });
  it('the compressor squeezes a loud sine harder at a lower threshold', () => {
    const at = (threshold: number) => rms(compressor.text, 440, 0.8, [[0, threshold]]);
    expect(at(-60)).toBeLessThan(at(-24));
    expect(at(-24)).toBeLessThan(at(0));
  });
});
