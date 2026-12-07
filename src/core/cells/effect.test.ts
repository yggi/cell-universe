import { describe, expect, it } from 'vitest';
import { readWav, writeWav } from '@yggi/cells';
import { renderCells } from './cells';
import { EFFECT_SOUND, EFFECT_TAIL, effectClamped, effectPiece, effectTrimmed } from './effect';

const rate = 44100;
const noise = (n: number) => {
  let s = 1;
  return Float32Array.from({ length: n }, () => ((s = (s * 16807) % 2147483647) / 2147483647) * 1.6 - 0.8);
};
const rms = (x: Float32Array, from = 0, to = x.length) => {
  let t = 0;
  for (let i = from; i < to; i++) t += x[i]! ** 2;
  return Math.sqrt(t / Math.max(1, to - from));
};

describe("a recipe's effect in cells", () => {
  it('writes one voice playing the sound once, its parameters in order and in range', () => {
    expect(effectPiece({ room: 0.4, lpf: 800 })).toBe(`&rec s=sound(${EFFECT_SOUND}) oneshot=1 lpf=800 room=0.4\n&out map=sample [&rec]\n`);
    expect(effectClamped({ lpf: 5, nope: 3 })).toEqual({ lpf: 20 });
    expect(effectClamped({})).toBeUndefined();
  });

  it('cuts the silent tail, never below the sound', () => {
    const x = new Float32Array(100);
    x[10] = 0.5;
    expect(effectTrimmed([x, x], 5)[0]!.length).toBe(11);
    expect(effectTrimmed([x], 50)[0]!.length).toBe(50);
    const y = new Float32Array(100);
    y[30] = 0.5;
    const two = effectTrimmed([x, y], 5, 2);
    expect(two.length).toBe(2);
    expect(two[1]!.length).toBe(31);
  });

  it('renders the sound through a low-pass at its own rate, darker, as long as it was', () => {
    const n = rate / 2;
    const sound = readWav(writeWav([noise(n), noise(n)], rate, 'float32'));
    const r = renderCells({ role: 'piece', text: effectPiece({ lpf: 300 }), sounds: new Map([[EFFECT_SOUND, sound]]), rate, seconds: n / rate, tail: 0 });
    if ('problem' in r) throw new Error(r.problem);
    expect(r.rate).toBe(rate);
    const out = effectTrimmed(r.channels, n)[0]!;
    expect(Math.abs(out.length - n)).toBeLessThan(rate / 10);
    const dry = renderCells({ role: 'piece', text: effectPiece({}), sounds: new Map([[EFFECT_SOUND, sound]]), rate, seconds: n / rate, tail: 0 });
    if ('problem' in dry) throw new Error(dry.problem);
    // a high frequency's energy: the difference of neighbours
    const hf = (x: Float32Array) => rms(Float32Array.from(x.subarray(1), (v, i) => v - x[i]!));
    expect(hf(out)).toBeLessThan(hf(dry.channels[0]) / 4);
  });

  it('keeps a stereo sound stereo through the effect, each side its own', () => {
    const n = rate / 4;
    const left = noise(n);
    const right = new Float32Array(n); // silent: what comes out on the right stays silent
    const sound = readWav(writeWav([left, right], rate, 'float32'));
    const r = renderCells({ role: 'piece', text: effectPiece({ lpf: 2000 }), sounds: new Map([[EFFECT_SOUND, sound]]), rate, seconds: n / rate, tail: 0 });
    if ('problem' in r) throw new Error(r.problem);
    const [l, rr] = effectTrimmed(r.channels, n, 2);
    expect(rms(l!)).toBeGreaterThan(0.01);
    expect(rms(rr!)).toBeLessThan(rms(l!) / 100);
  });

  it('lets a room ring after the sound, within the tail', () => {
    const n = rate / 4;
    const sound = readWav(writeWav([noise(n)], rate, 'float32'));
    const r = renderCells({ role: 'piece', text: effectPiece({ room: 0.9 }), sounds: new Map([[EFFECT_SOUND, sound]]), rate, seconds: n / rate, tail: EFFECT_TAIL });
    if ('problem' in r) throw new Error(r.problem);
    expect(r.channels[0].length).toBeGreaterThan(n + rate / 10);
    expect(rms(r.channels[0], n + rate / 20, n + rate / 10)).toBeGreaterThan(1e-3);
  });
});
