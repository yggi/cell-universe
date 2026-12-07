import { describe, expect, it } from 'vitest';
import { decodeWav, encodeWav16, encodeWav16Channels, encodeWavFloat32, readWavInfo } from '../wav';
import { applyRecipe, bounced, envelopeAt, fits, render, renditionKey, shaped, CIRCUIT_TRACKS } from './render';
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
    expect(renditionKey('sha256:ab', {}, CIRCUIT_TRACKS)).toBe('sha256:ab||48000/1/16|r3');
  });
});

describe('a bounce', () => {
  const source = encodeWav16(signal({ shape: 'sine', hz: 1000, amplitude: 0.5, rate: 44100, frames: 4410 }), 44100).bytes;

  it("writes the rendition's samples at a rate and depth of its own: float 32 unrounded, 16-bit as a rendition", () => {
    const recipe = { gain: 3, fadeIn: 400 };
    const r16 = render(source, recipe, { rate: 46875 });
    const f32 = bounced(source, recipe, 46875, 'float32');
    const p24 = bounced(source, recipe, 46875, 'pcm24');
    const p16 = bounced(source, recipe, 46875, 'pcm16');
    if ('problem' in r16 || 'problem' in f32 || 'problem' in p24 || 'problem' in p16) throw new Error('did not render');
    expect(p16.wav).toEqual(r16.wav);
    expect([readWavInfo(f32.wav), readWavInfo(p24.wav)]).toMatchObject([
      { encoding: 3, bits: 32, rate: 46875, channels: 1, frames: r16.frames },
      { encoding: 1, bits: 24, rate: 46875, channels: 1, frames: r16.frames },
    ]);
    const a = decodeWav(f32.wav);
    const b = decodeWav(r16.wav);
    if ('problem' in a || 'problem' in b) throw new Error('did not read');
    // the 16-bit one is the float one rounded: within half a step
    expect(Math.max(...a.channels[0]!.map((v, i) => Math.abs(v - b.channels[0]![i]!)))).toBeLessThanOrEqual(0.5 / 32768 + 1e-9);
  });

  it('keeps a gain past full scale in float 32, where 16-bit holds and counts it', () => {
    const f32 = bounced(source, { gain: 12 }, 44100, 'float32');
    const p16 = bounced(source, { gain: 12 }, 44100, 'pcm16');
    if ('problem' in f32 || 'problem' in p16) throw new Error('did not render');
    expect(f32.clipped).toBe(0);
    expect(p16.clipped).toBeGreaterThan(0);
    const a = decodeWav(f32.wav);
    if ('problem' in a) throw new Error(a.problem);
    expect(Math.max(...a.channels[0]!)).toBeGreaterThan(1);
  });

  describe('of a stereo recording (decision 086)', () => {
    const n = 4410;
    const l = signal({ shape: 'sine', hz: 440, amplitude: 0.5, rate: 44100, frames: n });
    const r = signal({ shape: 'sine', hz: 660, amplitude: 0.25, rate: 44100, frames: n });
    const stereo = encodeWavFloat32([l, r], 44100);
    const read = (w: Uint8Array) => {
      const d = decodeWav(w);
      if ('problem' in d) throw new Error(d.problem);
      return d.channels;
    };
    const peak = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

    it('keeps both channels at every depth and rate, each its own', () => {
      for (const depth of ['float32', 'pcm24', 'pcm16'] as const) {
        const b = bounced(stereo, { fadeIn: 100 }, 48000, depth);
        if ('problem' in b) throw new Error(b.problem);
        expect(readWavInfo(b.wav)).toMatchObject({ channels: 2, rate: 48000 });
        const [a, c] = read(b.wav);
        expect(peak(a!)).toBeCloseTo(0.5, 1);
        expect(peak(c!)).toBeCloseTo(0.25, 1);
      }
    });

    it('normalises both sides by one gain, so the picture holds', () => {
      const b = bounced(stereo, { normalise: true }, 44100, 'float32');
      if ('problem' in b) throw new Error(b.problem);
      const [a, c] = read(b.wav);
      expect(peak(a!)).toBeCloseTo(1, 2);
      expect(peak(c!) / peak(a!)).toBeCloseTo(0.5, 2);
    });

    it('folds to mono by a pan, or takes one side, as its recipe says (decision 088)', () => {
      const left = bounced(stereo, { channels: 'mono', pan: -1 }, 44100, 'float32');
      const mid = bounced(stereo, { channels: 'mono' }, 44100, 'float32');
      const right = bounced(stereo, { channels: 'right' }, 44100, 'float32');
      if ('problem' in left || 'problem' in mid || 'problem' in right) throw new Error('did not bounce');
      for (const b of [left, mid, right]) expect(readWavInfo(b.wav)).toMatchObject({ channels: 1 });
      expect(read(left.wav)[0]).toEqual(l);
      expect(read(right.wav)[0]).toEqual(r);
      expect(read(mid.wav)[0]![100]).toBeCloseTo((l[100]! + r[100]!) / 2, 6);
    });

    it('picks channels by number from a multichannel take, a rendition its mono of them', () => {
      const ch = (k: number) => Float32Array.from({ length: 100 }, () => k / 10);
      const four = encodeWavFloat32([ch(1), ch(2), ch(3), ch(4)], 8000);
      const pair = bounced(four, { channels: [3, 4] }, 8000, 'float32');
      if ('problem' in pair) throw new Error(pair.problem);
      expect(read(pair.wav).map((c) => +c[50]!.toFixed(3))).toEqual([0.3, 0.4]);
      const r = render(four, { channels: [2] }, { rate: 8000 });
      if ('problem' in r) throw new Error(r.problem);
      expect(+read(r.wav)[0]![50]!.toFixed(3)).toBe(0.2);
      expect(bounced(four, { channels: [7] }, 8000, 'float32')).toEqual({ problem: 'the recipe plays channel 7; the recording has 4' });
    });

    it('writes 16-bit stereo interleaved, its header saying two channels', () => {
      const w = encodeWav16Channels([Float32Array.of(0.5, -0.5), Float32Array.of(0.25, 0)], 8000);
      expect(readWavInfo(w.bytes)).toMatchObject({ channels: 2, bits: 16, rate: 8000, frames: 2 });
      const [a, c] = read(w.bytes);
      expect([...a!].map((v) => +v.toFixed(3))).toEqual([0.5, -0.5]);
      expect([...c!].map((v) => +v.toFixed(3))).toEqual([0.25, 0]);
    });
  });
});

describe("a recipe's curves and envelope (decision 084)", () => {
  it('shapes each curve from 0 to 1', () => {
    for (const c of ['linear', 'power', 'exp', 'log', 's'] as const) {
      expect(shaped(c, 0)).toBeCloseTo(0);
      expect(shaped(c, 1)).toBeCloseTo(1);
    }
    expect(shaped('exp', 0.5)).toBeLessThan(0.5);
    expect(shaped('log', 0.5)).toBeGreaterThan(0.5);
    expect(shaped('power', 0.5)).toBeCloseTo(Math.SQRT1_2);
    expect(shaped('hold', 0.99)).toBe(0);
  });

  it('reads the envelope between its points, held before the first and after the last', () => {
    const pts = [
      { at: 100, db: 0 },
      { at: 200, db: -12 },
      { at: 300, db: 0, curve: 'hold' as const },
    ];
    expect(envelopeAt(pts, 0)).toBe(0);
    expect(envelopeAt(pts, 150)).toBeCloseTo(-6);
    expect(envelopeAt(pts, 250)).toBe(-12);
    expect(envelopeAt(pts, 400)).toBe(0);
  });

  it('applies the envelope in the recording’s time and each fade along its curve; a plain recipe is as before', () => {
    const one = new Float32Array(400).fill(1);
    const r = applyRecipe([one], {
      start: 100,
      end: 300,
      envelope: [
        { at: 100, db: 0 },
        { at: 300, db: -20 },
      ],
      fadeOut: 100,
      fadeOutCurve: 'power',
    });
    if ('problem' in r) throw new Error(r.problem);
    expect(r[0]).toBeCloseTo(1);
    expect(r[100]).toBeCloseTo(10 ** (-10 / 20) * Math.sin((99 / 100) * (Math.PI / 2)) * 1, 2);
    const plain = applyRecipe([one], { fadeIn: 100 });
    if ('problem' in plain) throw new Error(plain.problem);
    expect(plain[50]).toBeCloseTo(0.5);
  });
});
