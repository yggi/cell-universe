import { describe, expect, it } from 'vitest';
import { featuresOf, noteWord, suggestTags } from './features';

const RATE = 48000;
let seed = 7;
const rand = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32) * 2 - 1;

/** `seconds` of `f(t, i)`, as a mono recording. */
const make = (seconds: number, f: (t: number, i: number) => number) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => f(i / RATE, i));
const tags = (x: Float32Array) => suggestTags(featuresOf(x, RATE)).map((s) => s.tag);

// a one-pole high-pass, so a hat's noise has its energy high
function highPass(x: Float32Array, hz: number): Float32Array {
  const a = 1 / (1 + (2 * Math.PI * hz) / RATE);
  const y = new Float32Array(x.length);
  for (let i = 1; i < x.length; i++) y[i] = a * (y[i - 1]! + x[i]! - x[i - 1]!);
  return y;
}

// a one-pole low-pass, so a snare's noise sits under a few kHz
function lowPass(x: Float32Array, hz: number): Float32Array {
  const a = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  const y = new Float32Array(x.length);
  for (let i = 1; i < x.length; i++) y[i] = y[i - 1]! + a * (x[i]! - y[i - 1]!);
  return y;
}

describe('a recording’s features', () => {
  it('measure a held sine: its pitch, its level, flat envelope, a spectrum of one line', () => {
    const f = featuresOf(
      make(2, (t) => 0.5 * Math.sin(2 * Math.PI * 220 * t)),
      RATE,
    );
    expect(f.seconds).toBeCloseTo(2, 6);
    expect(f.peakDb).toBeCloseTo(-6.02, 1);
    expect(f.loudnessDb).toBeCloseTo(-9.03, 0);
    expect(f.pitchHz).toBeCloseTo(220, 0);
    expect(f.sustain).toBeGreaterThan(0.95);
    expect(f.flatness).toBeLessThan(0.05);
    expect(f.centroidHz).toBeGreaterThan(180);
    expect(f.centroidHz).toBeLessThan(400);
    expect(f.clips).toBe(0);
  });

  it('measure white noise as flat, with no pitch', () => {
    const f = featuresOf(
      make(1, () => 0.3 * rand()),
      RATE,
    );
    expect(f.pitchHz).toBeUndefined();
    expect(f.flatness).toBeGreaterThan(0.5);
    expect(f.centroidHz).toBeGreaterThan(8000);
  });

  it('measure a hit: loudest at once, falling fast, silent at its end', () => {
    const f = featuresOf(
      make(0.6, (t) => Math.exp(-t / 0.04) * Math.sin(2 * Math.PI * 60 * t)),
      RATE,
    );
    expect(f.attackMs).toBeLessThanOrEqual(20);
    expect(f.fallDb).toBeGreaterThan(40);
    expect(f.tailDb).toBeLessThan(-60);
  });

  it('count runs at full scale', () => {
    expect(
      featuresOf(
        make(0.5, (t) => (Math.sin(2 * Math.PI * 100 * t) > 0 ? 1 : -1)),
        RATE,
      ).clips,
    ).toBe(100);
  });

  it('measure silence without failing', () => {
    const f = featuresOf(new Float32Array(4800), RATE);
    expect(f.peakDb).toBe(-Infinity);
    expect(suggestTags(f)).toEqual([]);
    expect(featuresOf(new Float32Array(0), RATE).seconds).toBe(0);
  });
});

describe('a spectrum’s slope and a pitch’s clarity', () => {
  // integrated noise, leaky so it stays near zero: its power falls 6 dB an octave
  const brown = () => {
    let y = 0;
    return make(1, () => (y = 0.995 * y + 0.05 * rand()));
  };

  it('measure white noise level and unclear', () => {
    const f = featuresOf(
      make(1, () => 0.3 * rand()),
      RATE,
    );
    expect(f.slopeDb).toBeGreaterThan(-1);
    expect(f.slopeDb).toBeLessThan(1);
    expect(f.clarity).toBeLessThan(0.5);
  });

  it('measure brown noise falling about 6 dB an octave', () => {
    const f = featuresOf(brown(), RATE);
    expect(f.slopeDb).toBeGreaterThan(-7.5);
    expect(f.slopeDb).toBeLessThan(-4.5);
  });

  it('measure a held sine as clear', () => {
    const f = featuresOf(
      make(1, (t) => 0.5 * Math.sin(2 * Math.PI * 330 * t)),
      RATE,
    );
    expect(f.clarity).toBeGreaterThan(0.9);
  });
});

describe('tags suggested from them', () => {
  it('call a held A3 pitched, tonal, sustained, note/a3', () => {
    const t = tags(make(2, (t) => 0.5 * Math.sin(2 * Math.PI * 220 * t)));
    expect(t).toEqual(expect.arrayContaining(['pitched', 'note/a3', 'tonal', 'sustained']));
    expect(t).not.toContain('percussive');
    expect(t).not.toContain('noisy');
  });

  it('guess a kick: a low decaying sine', () => {
    const t = tags(make(0.6, (t) => 0.9 * Math.exp(-t / 0.06) * Math.sin(2 * Math.PI * (50 + 80 * Math.exp(-t / 0.02)) * t)));
    expect(t).toEqual(expect.arrayContaining(['one-shot', 'percussive', 'low', 'drum', 'kick']));
    expect(t).not.toContain('hat');
  });

  it('guess a hat: a short burst of high noise', () => {
    const noise = make(0.25, (t) => 0.8 * Math.exp(-t / 0.02) * rand());
    const t = tags(highPass(noise, 7000));
    expect(t).toEqual(expect.arrayContaining(['one-shot', 'percussive', 'noisy', 'bright', 'drum', 'hat']));
    expect(t).not.toContain('kick');
  });

  it('guess a snare: noise under a few kHz over a body, falling fast', () => {
    const noise = lowPass(
      make(0.4, () => rand()),
      3000,
    );
    const t = tags(make(0.4, (t, i) => 0.8 * Math.exp(-t / 0.05) * (2 * noise[i]! + 0.3 * Math.sin(2 * Math.PI * 190 * t))));
    expect(t).toEqual(expect.arrayContaining(['percussive', 'drum', 'snare']));
    expect(t).not.toContain('kick');
    expect(t).not.toContain('hat');
  });

  it('call long noise long and noisy, never a drum', () => {
    const t = tags(make(12, () => 0.2 * rand()));
    expect(t).toEqual(expect.arrayContaining(['long', 'noisy', 'sustained']));
    expect(t).not.toContain('drum');
  });

  it('flag a quiet take and a clipped one', () => {
    expect(tags(make(1, (t) => 0.05 * Math.sin(2 * Math.PI * 440 * t)))).toContain('quiet');
    expect(tags(make(1, (t) => Math.max(-1, Math.min(1, 1.5 * Math.sin(2 * Math.PI * 440 * t)))))).toContain('clipped');
  });

  it('give every tag its reason', () => {
    for (const s of suggestTags(
      featuresOf(
        make(0.6, (t) => Math.exp(-t / 0.05) * Math.sin(2 * Math.PI * 55 * t)),
        RATE,
      ),
    ))
      expect(s.why.length).toBeGreaterThan(5);
  });

  it('name notes as a tag can hold them, a sharp spelled s', () => {
    expect(noteWord(440)).toBe('a4');
    expect(noteWord(261.63)).toBe('c4');
    expect(noteWord(277.18)).toBe('cs4');
    expect(noteWord(55)).toBe('a1');
  });
});
