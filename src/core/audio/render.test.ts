import { describe, expect, it } from 'vitest';
import { decodeWav, encodeWav16, readWavInfo } from '../wav';
import { applyRecipe, fits, peaks, render, renditionKey, CIRCUIT_TRACKS } from './render';
import { FILTER, resample, resampledLength } from './resample';
import { signal } from './signals';

/** The level of `hz` in `x` at `rate`, by correlation over whole cycles (0 to 1 for a sine of amplitude 1). */
function level(x: Float32Array, hz: number, rate: number, from = 0, to = x.length): number {
  let re = 0;
  let im = 0;
  for (let i = from; i < to; i++) {
    re += x[i]! * Math.cos((2 * Math.PI * hz * i) / rate);
    im += x[i]! * Math.sin((2 * Math.PI * hz * i) / rate);
  }
  return (2 * Math.hypot(re, im)) / (to - from);
}

describe('the resampler', () => {
  it('keeps the same rate as it is', () => {
    const x = signal({ shape: 'sine', hz: 440, amplitude: 0.5, rate: 48000, frames: 100 });
    expect(resample(x, 48000, 48000)).toEqual(x);
  });

  it("scales a sample's length by the rates' ratio: 48,000 / 46,875", () => {
    expect(resampledLength(46875, 46875, 48000)).toBe(48000);
    expect(resample(new Float32Array(4688), 46875, 48000).length).toBe(4801);
  });

  it('passes a constant exactly, away from the ends', () => {
    const y = resample(new Float32Array(2000).fill(0.5), 46875, 48000);
    for (let i = 100; i < y.length - 100; i++) expect(y[i]).toBeCloseTo(0.5, 6);
  });

  it("keeps a sine's frequency and level: 1 kHz from 46,875 Hz to 48,000 Hz", () => {
    const y = resample(signal({ shape: 'sine', hz: 1000, amplitude: 0.5, rate: 46875, frames: 46875 }), 46875, 48000);
    expect(level(y, 1000, 48000, 1000, 47000)).toBeCloseTo(0.5, 3);
    expect(level(y, 1024, 48000, 1000, 47000)).toBeLessThan(0.001);
  });

  it('keeps the top of the band from 44,100 Hz to 48,000 Hz: 18 kHz within 0.1 dB, 20 kHz within 1 dB', () => {
    const at = (hz: number) => level(resample(signal({ shape: 'sine', hz, amplitude: 0.5, rate: 44100, frames: 44100 }), 44100, 48000), hz, 48000, 1000, 47000);
    expect(at(18000)).toBeGreaterThan(0.5 * 10 ** (-0.1 / 20));
    expect(at(20000)).toBeGreaterThan(0.5 * 10 ** (-1 / 20));
  });

  it('removes what the new rate cannot hold: 20 kHz down to 24,000 Hz, 80 dB under', () => {
    const y = resample(signal({ shape: 'sine', hz: 20000, amplitude: 0.5, rate: 48000, frames: 48000 }), 48000, 24000);
    const peak = Math.max(...y.subarray(500, y.length - 500).map(Math.abs));
    expect(peak).toBeLessThan(0.5 * 1e-4);
  });

  it('names its filter', () => expect(FILTER).toEqual({ zeros: 32, rolloff: 0.95, beta: 9 }));
});

describe('a WAV file', () => {
  it('decodes 24-bit stereo and 32-bit float', () => {
    const pcm24 = new Uint8Array([...encodeWav16([0], 8000).bytes.subarray(0, 44)]);
    const v = new DataView(pcm24.buffer);
    v.setUint16(22, 2, true);
    v.setUint16(34, 24, true);
    v.setUint16(32, 6, true);
    v.setUint32(40, 6, true);
    const wav = new Uint8Array(50);
    wav.set(pcm24);
    wav.set([0x00, 0x00, 0x40, 0x00, 0x00, 0xc0], 44); // 0.5 left, -0.5 right
    expect(decodeWav(wav)).toEqual({ rate: 8000, channels: [new Float32Array([0.5]), new Float32Array([-0.5])] });
    v.setUint16(20, 3, true);
    v.setUint16(22, 1, true);
    v.setUint16(34, 32, true);
    v.setUint32(40, 4, true);
    const f32 = new Uint8Array(48);
    f32.set(pcm24);
    new DataView(f32.buffer).setFloat32(44, -0.25, true);
    expect(decodeWav(f32)).toEqual({ rate: 8000, channels: [new Float32Array([-0.25])] });
  });

  it('round-trips 16-bit samples exactly', () => {
    const { bytes } = encodeWav16([0, 0.5, -1, 32767 / 32768], 48000);
    const back = decodeWav(bytes);
    expect('problem' in back ? back : encodeWav16(back.channels[0]!, 48000).bytes).toEqual(bytes);
  });
});

describe('a rendition', () => {
  const wav = encodeWav16(signal({ shape: 'sine', hz: 440, amplitude: 0.5, rate: 48000, frames: 480 }), 48000).bytes;

  it('of a file that fits, with no recipe, is the same bytes', () => {
    expect(fits(readWavInfo(wav) as never, {}, CIRCUIT_TRACKS)).toBe(true);
    expect(render(wav, {}, CIRCUIT_TRACKS)).toMatchObject({ wav, frames: 480, clipped: 0 });
  });

  it('applies its recipe: trimmed, reversed, faded', () => {
    const x = new Float32Array([1, 2, 3, 4, 5, 6]);
    expect(applyRecipe([x], { start: 1, end: 5 })).toEqual(new Float32Array([2, 3, 4, 5]));
    expect(applyRecipe([x], { start: 1, end: 5, reverse: true, fadeIn: 2 })).toEqual(new Float32Array([0, 0.5 * 4, 3, 2]));
    expect(applyRecipe([x, x.map((v) => -v)], {})).toEqual(new Float32Array(6));
    expect(applyRecipe([x], { start: 6 })).toEqual({ problem: expect.stringContaining('nothing') });
  });

  it('normalises to the top of the range without clipping, then applies its gain', () => {
    const n = render(wav, { normalise: true }, CIRCUIT_TRACKS);
    const g = render(wav, { normalise: true, gain: -6.0206 }, CIRCUIT_TRACKS);
    if ('problem' in n || 'problem' in g) throw new Error('rendered');
    const peak = (b: Uint8Array) => Math.max(...(decodeWav(b) as { readonly channels: readonly Float32Array[] }).channels[0]!.map(Math.abs));
    expect(n.clipped).toBe(0);
    expect(peak(n.wav)).toBeCloseTo(32767 / 32768, 4);
    expect(peak(g.wav)).toBeCloseTo(0.5, 3);
  });

  it('is cached by a key that orders the recipe', () => {
    expect(renditionKey('sha256:ab', { gain: 1, start: 2 }, CIRCUIT_TRACKS)).toBe(renditionKey('sha256:ab', { start: 2, gain: 1 }, CIRCUIT_TRACKS));
    expect(renditionKey('sha256:ab', {}, CIRCUIT_TRACKS)).toBe('sha256:ab||48000/1/16|r1');
  });

  it("draws a waveform's outline", () => {
    const p = peaks(new Float32Array([0, 1, -1, 0.5]), 2);
    expect([...p.min, ...p.max]).toEqual([0, -1, 1, 0.5]);
  });
});
