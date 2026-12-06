// A selection's pitch, for the harmonograph's fork across in the sample editor (decision 028): the median of what
// cell-ui's estimator (McLeod's) finds clearly, at a clarity of 0.8, in up to 40 windows of 4096 frames across the
// selection, when at least half the windows have one; none for a sound with no pitch (noise finds one now and then),
// or a selection shorter than a window.
import { estimatePitch } from '@yggi/cell-ui/dsp';

const WINDOW = 4096;
const WINDOWS = 40;

export function selectionPitch(mono: Float32Array, rate: number, start: number, end: number): number | undefined {
  const span = Math.min(end, mono.length) - start - WINDOW;
  if (span < 0) return undefined;
  const found: number[] = [];
  const windows = Math.min(WINDOWS, 1 + Math.floor(span / (WINDOW / 2)));
  for (let w = 0; w < windows; w++) {
    const at = start + Math.round((span * w) / Math.max(1, windows - 1));
    const p = estimatePitch(mono.subarray(at, at + WINDOW), rate, { minHz: 30, maxHz: 2000, minClarity: 0.8 });
    if (p) found.push(p.hz);
  }
  found.sort((a, b) => a - b);
  return found.length * 2 >= windows ? found[found.length >> 1] : undefined;
}
