// A selection's pitch, for the harmonograph's fork across in the sample editor (decision 028): what cell-ui's estimator
// (McLeod's) finds at a clarity of 0.5 in up to 40 windows of 4096 frames across the selection, the median of those
// within 50 cents of their median, when at least half the windows agree so; none for a sound with no pitch, or a
// selection shorter than a window. Agreement rather than clarity tells a pitch from noise: in broadband noise a tone's
// clarity falls to its share of the power (0.77 at 5 dB above it, 0.6 at 2 dB), while noise alone, white or low-passed
// at 200 Hz, stays under 0.45 and wanders by octaves from one window to the next.
import { estimatePitch } from '@yggi/cell-ui/dsp';

const WINDOW = 4096;
const WINDOWS = 40;
const CLARITY = 0.5;
const AGREE_CENTS = 50;

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]!;

export function selectionPitch(mono: Float32Array, rate: number, start: number, end: number): number | undefined {
  const span = Math.min(end, mono.length) - start - WINDOW;
  if (span < 0) return undefined;
  const found: number[] = [];
  const windows = Math.min(WINDOWS, 1 + Math.floor(span / (WINDOW / 2)));
  for (let w = 0; w < windows; w++) {
    const at = start + Math.round((span * w) / Math.max(1, windows - 1));
    const p = estimatePitch(mono.subarray(at, at + WINDOW), rate, { minHz: 30, maxHz: 2000, minClarity: CLARITY });
    if (p) found.push(p.hz);
  }
  if (found.length * 2 < windows) return undefined;
  const middle = median(found);
  const agree = found.filter((hz) => Math.abs(1200 * Math.log2(hz / middle)) <= AGREE_CENTS);
  return agree.length * 2 >= windows ? median(agree) : undefined;
}
