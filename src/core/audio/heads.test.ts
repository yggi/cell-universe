import { describe, expect, it } from 'vitest';
import { decodeWav, encodeWavFloat32 } from '../wav';
import { HEAD_SECONDS, headOf, headPath, headRecipe, headsOverBudget } from './heads';
import { bounced, render } from './render';

const RATE = 48000;
/** Three seconds of a tone and a little noise on two channels, as a take is written. */
function take(): Float32Array[] {
  let seed = 7;
  const l = new Float32Array(3 * RATE);
  const r = new Float32Array(3 * RATE);
  for (let i = 0; i < l.length; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    l[i] = 0.4 * Math.sin((2 * Math.PI * 220 * i) / RATE) + 0.05 * (seed / 2 ** 31 - 1);
    r[i] = 0.3 * Math.sin((2 * Math.PI * 330 * i) / RATE);
  }
  return [l, r];
}

describe('a recording’s head (decision 121)', () => {
  const src = take();
  const wav = encodeWavFloat32(src, RATE);
  const recipe = {
    start: 4800,
    end: 130000,
    gain: -3,
    fadeIn: 2400,
    fadeOut: 9600,
    envelope: [
      { at: 20000, db: 0 },
      { at: 40000, db: -12 },
    ],
  };

  it('is the first second of the rendition, resampled too, made from as far as it reaches', () => {
    for (const rate of [RATE, 44100]) {
      const head = headOf(src, RATE, recipe, rate, false);
      if (!head || 'problem' in head) throw new Error('no head');
      const full = render(wav, recipe, { rate });
      if ('problem' in full) throw new Error(full.problem);
      const whole = decodeWav(full.wav);
      if ('problem' in whole) throw new Error(whole.problem);
      expect(head.whole).toBe(false);
      expect(head.channels[0]!.length).toBe(Math.round(HEAD_SECONDS * rate));
      let worst = 0;
      for (let i = 0; i < head.channels[0]!.length; i++) worst = Math.max(worst, Math.abs(head.channels[0]![i]! - whole.channels[0]![i]!));
      expect(worst).toBeLessThan(1.5 / 32768); // the rendition's 16 bits apart
    }
  });

  it('is each channel’s, as a bounce is', () => {
    const head = headOf(src, RATE, recipe, RATE, true);
    if (!head || 'problem' in head) throw new Error('no head');
    const full = bounced(wav, recipe, RATE, 'float32');
    if ('problem' in full) throw new Error(full.problem);
    const whole = decodeWav(full.wav);
    if ('problem' in whole) throw new Error(whole.problem);
    expect(head.channels.length).toBe(2);
    for (const c of [0, 1]) for (let i = 0; i < RATE; i += 97) expect(head.channels[c]![i]).toBeCloseTo(whole.channels[c]![i]!, 6);
  });

  it('is the whole sound when that is no longer than a head, and none where the whole is needed first', () => {
    const short = { start: 1000, end: 30000, normalise: false };
    expect(headRecipe(short, 3 * RATE, RATE)).toBe(short);
    const head = headOf(src, RATE, short, RATE, false);
    expect(head && !('problem' in head) && head.whole && head.channels[0]!.length).toBe(29000);
    expect(headRecipe({ normalise: true }, 3 * RATE, RATE)).toBeUndefined();
    expect(headRecipe({ reverse: true }, 3 * RATE, RATE)).toBeUndefined();
    expect(headRecipe({ effect: { lpf: 800 } }, 3 * RATE, RATE)).toBeUndefined();
    expect(headRecipe({ end: 60000, fadeOut: 20000 }, 3 * RATE, RATE)).toBeUndefined();
    expect(headRecipe({ fadeOut: 20000, fadeOutCurve: 's' }, 3 * RATE, RATE)).toEqual({ end: 50400 });
  });

  it('is kept by its file and its recipe as heard', () => {
    const a = headPath('sha256:abc', { gain: 1 }, RATE, false);
    expect(a).toMatch(/^\.heads\/abc\/[0-9a-f]{16}\.wav$/);
    expect(headPath('sha256:abc', { gain: 1 }, RATE, false)).toBe(a);
    expect(headPath('sha256:abc', { gain: 2 }, RATE, false)).not.toBe(a);
    expect(headPath('sha256:abc', { gain: 1 }, 44100, false)).not.toBe(a);
    expect(headPath('sha256:abc', { gain: 1 }, RATE, true)).not.toBe(a);
  });
});

describe('the heads kept', () => {
  it('are held to their budget, least recently played let go first', () => {
    const index = { a: { size: 40, at: 3 }, b: { size: 40, at: 1 }, c: { size: 40, at: 2 } };
    expect(headsOverBudget(index, 200)).toEqual([]);
    expect(headsOverBudget(index, 80)).toEqual(['b']);
    expect(headsOverBudget(index, 39)).toEqual(['b', 'c', 'a']);
  });
});
