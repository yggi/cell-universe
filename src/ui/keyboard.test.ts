import { describe, expect, it } from 'vitest';
import { fitSpan, hueOf, keyboardLayout, keyName, shiftSpan, spanOf, whitesIn } from './keyboard';
import { velocityAt } from './surface.svelte';

describe('a keyboard’s geometry (decision 178)', () => {
  it('lays out 88 keys, 52 white, each black straddling the line after its white', () => {
    const keys = keyboardLayout(21, 108);
    expect(keys).toHaveLength(88);
    expect(keys.filter((k) => !k.black)).toHaveLength(52);
    const cs = keys.find((k) => k.note === 61)!;
    const c = keys.find((k) => k.note === 60)!;
    expect(cs.left).toBeCloseTo(c.left + c.width - c.width * 0.3);
    expect(Math.max(...keys.map((k) => k.left + k.width))).toBeCloseTo(100);
  });
  it('shows the whole span where its keys fit, else whole octaves about its middle', () => {
    const two = { low: 48, high: 72 };
    expect(whitesIn(48, 72)).toBe(15);
    expect(fitSpan(two, 15 * 28)).toEqual(two);
    expect(fitSpan(two, 15 * 28 - 1)).toEqual({ low: 60, high: 72 });
    const one = fitSpan(two, 300, 44);
    expect(one.high - one.low).toBe(12);
    expect(one.low % 12).toBe(0);
    expect(fitSpan({ low: 0, high: 127 }, 10, 44)).toEqual({ low: 60, high: 72 });
  });
  it('moves by octaves inside MIDI’s notes, else stays', () => {
    expect(shiftSpan({ low: 48, high: 72 }, 1)).toEqual({ low: 60, high: 84 });
    const top = { low: 108, high: 120 };
    expect(shiftSpan(top, 1)).toBe(top);
    expect(shiftSpan({ low: 0, high: 12 }, -1)).toEqual({ low: 0, high: 12 });
  });
  it('a span of 1 to 8 octaves from an octave’s C', () => {
    expect(spanOf(3, 2)).toEqual({ low: 48, high: 72 });
    expect(spanOf(3, 20)).toEqual({ low: 24, high: 120 });
    expect(spanOf(-5, 1)).toEqual({ low: 0, high: 12 });
  });
  it('names, velocities and hues', () => {
    expect(keyName(60)).toBe('C4');
    expect(keyName(70)).toBe('B♭4');
    expect(velocityAt(0, 100)).toBe(32);
    expect(velocityAt(100, 100)).toBe(127);
    expect(hueOf(60)).toBe(0);
    expect(hueOf(71)).toBe(320);
    expect(new Set(Array.from({ length: 12 }, (_, i) => hueOf(i))).size).toBe(12);
  });
});
