import { describe, expect, it } from 'vitest';
import { PULSE_CHECK, pulseEdges, pulsesHeard } from './pulses';

const RATE = 48_000;
/** Pulses of 5 ms at `every` seconds for `seconds`, a little noise under them, each with a ring after. */
function pulses(every: number, seconds: number, skip: readonly number[] = []): Float32Array {
  const x = new Float32Array(RATE * seconds);
  for (let i = 0; i < x.length; i++) x[i] = (((i * 7919) % 101) / 101 - 0.5) * 0.002;
  for (let k = 0, t = 0.01; t < seconds - 0.01; k++, t += every) {
    if (skip.includes(k)) continue;
    const at = Math.round(t * RATE);
    for (let i = 0; i < RATE * 0.005; i++) x[at + i] = 0.8;
    for (let i = 0; i < RATE * 0.002; i++) x[at + RATE * 0.005 + i] = -0.3 * (1 - i / (RATE * 0.002));
  }
  return x;
}

describe('clock pulses heard on an audio input (decision 106)', () => {
  it('finds each pulse once, and its tempo at the pulses a quarter said', () => {
    // 120 BPM at 2 a quarter: a pulse each 250 ms
    const edges = pulseEdges(pulses(0.25, PULSE_CHECK.seconds), RATE);
    expect(edges.length).toBe(16);
    expect(edges[1]! - edges[0]!).toBeCloseTo(0.25, 3);
    expect(pulsesHeard(edges, 2)).toEqual({ pulses: 16, bpm: 120, steady: true, ok: true, words: '16 pulses heard: 120 BPM at 2 a quarter.' });
    expect(pulsesHeard(edges, 4).bpm).toBe(60);
  });

  it('says a pulse missed as unsteady, and too few or none as not heard', () => {
    const edges = pulseEdges(pulses(0.25, PULSE_CHECK.seconds, [5]), RATE);
    expect(pulsesHeard(edges, 2)).toMatchObject({ bpm: 120, steady: false, ok: false });
    expect(pulseEdges(new Float32Array(RATE), RATE)).toEqual([]);
    expect(pulsesHeard([], 2).words).toBe('No pulse heard: is the clock running, and its jack patched to this input?');
    expect(pulsesHeard([0, 0.25, 0.5], 2)).toMatchObject({ ok: false, words: expect.stringMatching(/^Only 3 pulses heard/) });
  });
});
