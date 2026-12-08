/**
 * Clock pulses heard on an audio input (decision 106): a pulse jack (a Sync out) patched into an interface's input, its
 * pulses found as rising edges and its tempo from the time between them at the rate the person or its driver says.
 * Pure: samples in, edges and words out.
 */

/** How long pulses are listened to, and the pulses a quarter they may come at (2 the Circuit Tracks' and the EP-133's default). */
export const PULSE_CHECK = { seconds: 4, rates: [1, 2, 4, 24], rate: 2, least: 4 } as const;

/** The level an edge rises past, against the loudest: half of it, and never under −40 dBFS. */
const FLOOR = 0.01;

/**
 * The times its pulses rise, seconds from the first sample: each where the signal rises past half its loudest, once it
 * fell under a quarter of it since the last (a pulse's own ringing isn't another), at least 4 ms after the last.
 */
export function pulseEdges(x: Float32Array, rate: number): number[] {
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]!));
  if (peak < FLOOR) return [];
  const high = peak / 2;
  const low = peak / 4;
  const gap = Math.round(rate * 0.004);
  const edges: number[] = [];
  let armed = Math.abs(x[0]!) < low;
  let last = -Infinity;
  for (let i = 1; i < x.length; i++) {
    const v = Math.abs(x[i]!);
    if (armed && v >= high && i - last >= gap) {
      edges.push(i / rate);
      last = i;
      armed = false;
    } else if (!armed && v < low) armed = true;
  }
  return edges;
}

export interface PulsesHeard {
  readonly pulses: number;
  /** Quarter notes a minute, to a tenth, from the middle time between pulses. */
  readonly bpm?: number;
  /** Whether every pulse came within a tenth of the middle time after the last. */
  readonly steady: boolean;
  readonly ok: boolean;
  readonly words: string;
}

/** What the edges heard say: a tempo at `perQuarter` pulses a quarter, steady or not, or too few to say. */
export function pulsesHeard(edges: readonly number[], perQuarter: number): PulsesHeard {
  const pulses = edges.length;
  if (pulses < PULSE_CHECK.least) {
    const words = pulses
      ? `Only ${pulses} pulse${pulses === 1 ? '' : 's'} heard: is the clock running, and its jack patched to this input?`
      : 'No pulse heard: is the clock running, and its jack patched to this input?';
    return { pulses, steady: false, ok: false, words };
  }
  const gaps = edges.slice(1).map((t, i) => t - edges[i]!);
  const sorted = [...gaps].sort((a, b) => a - b);
  const mid = sorted[sorted.length >> 1]!;
  const steady = gaps.every((g) => Math.abs(g - mid) <= mid / 10);
  const bpm = Math.round((60 / (mid * perQuarter)) * 10) / 10;
  const words = `${pulses} pulses heard: ${bpm} BPM at ${perQuarter} a quarter${steady ? '' : ', unsteady: some came early or late, or some were missed'}.`;
  return { pulses, bpm, steady, ok: steady, words };
}
