import { describe, expect, it } from 'vitest';
import { selectionPitch } from './selection-pitch';

const RATE = 48000;
const tone = (hz: number, secs: number, partials = [1, 0.5, 0.25]) =>
  Float32Array.from({ length: secs * RATE }, (_, i) => partials.reduce((s, a, k) => s + 0.3 * a * Math.sin((2 * Math.PI * hz * (k + 1) * i) / RATE), 0));

describe("a selection's pitch", () => {
  it('finds a harmonic tone within 1 cent, at A2, C4 and A5', () => {
    for (const hz of [110, 261.63, 880]) {
      const found = selectionPitch(tone(hz, 1), RATE, 0, RATE)!;
      expect(Math.abs(1200 * Math.log2(found / hz))).toBeLessThan(1);
    }
  });

  it('reads only the selection: a C4 after an A3 is found where it is selected', () => {
    const both = new Float32Array(2 * RATE);
    both.set(tone(220, 1));
    both.set(tone(261.63, 1), RATE);
    expect(selectionPitch(both, RATE, RATE, 2 * RATE)).toBeCloseTo(261.63, 0);
    expect(selectionPitch(both, RATE, 0, RATE)).toBeCloseTo(220, 0);
  });

  it('finds a tone in noise 5 dB and 2 dB below it, within 5 cents', () => {
    for (const amount of [0.2, 0.3]) {
      let seed = 1;
      const noisy = Float32Array.from({ length: 2 * RATE }, (_, i) => {
        seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
        return 0.3 * Math.sin((2 * Math.PI * 220 * i) / RATE) + amount * (seed / 2 ** 31 - 1);
      });
      const found = selectionPitch(noisy, RATE, 0, noisy.length)!;
      expect(Math.abs(1200 * Math.log2(found / 220))).toBeLessThan(5);
    }
  });

  it('finds none in noise low-passed at 200 Hz, nor in pink-ish noise', () => {
    let seed = 7;
    const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32 - 0.5;
    const k = 1 - Math.exp((-2 * Math.PI * 200) / RATE);
    let a = 0;
    let b = 0;
    const low = Float32Array.from({ length: 4 * RATE }, () => ((a += k * (rnd() - a)), (b += k * (a - b))));
    let y = 0;
    const pink = Float32Array.from({ length: 4 * RATE }, () => (y = 0.95 * y + rnd()));
    expect(selectionPitch(low, RATE, 0, low.length)).toBeUndefined();
    expect(selectionPitch(pink, RATE, 0, pink.length)).toBeUndefined();
  });

  it('finds none in noise, or in a selection shorter than a window', () => {
    let seed = 1;
    const noise = Float32Array.from({ length: RATE }, () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32 - 0.5) * 0.5);
    expect(selectionPitch(noise, RATE, 0, RATE)).toBeUndefined();
    expect(selectionPitch(tone(440, 1), RATE, 0, 4000)).toBeUndefined();
  });
});
