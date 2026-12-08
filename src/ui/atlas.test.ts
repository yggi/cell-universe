import { describe, expect, it } from 'vitest';
import { cartouche, cut, fitting, held, levelsOf, toScreen, wavePath, WHOLE, wordOf, zoomAbout, type AtlasPoint } from './atlas';

const point = (key: string, u: number, v: number, word?: string): AtlasPoint => ({ key, u, v, seconds: 1, colour: 'red', weight: 0.5, label: key, ...(word ? { word } : {}) });
let seed = 3;
const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32;
const many = Array.from({ length: 400 }, (_, i) => point(String(i), rnd(), rnd(), i % 3 ? 'kick' : 'hat'));

describe('the atlas’s view (decision 101)', () => {
  it('zooms about the point under the pointer, which stays put', () => {
    const before = toScreen({ u: 0.3, v: 0.6 }, WHOLE, 800, 600);
    const v = zoomAbout(WHOLE, 2, before[0], before[1], 800, 600);
    const after = toScreen({ u: 0.3, v: 0.6 }, v, 800, 600);
    expect(after[0]).toBeCloseTo(before[0], 6);
    expect(after[1]).toBeCloseTo(before[1], 6);
  });

  it('never zooms out past the whole, and holds a pan to a third past each edge', () => {
    expect(zoomAbout(WHOLE, 0.5, 100, 100, 800, 600)).toEqual(WHOLE);
    const v = held({ k: 4, x: 5000, y: -9000 }, 800, 600);
    expect(v.x).toBe(240);
    expect(v.y).toBe(600 - 2400 - 180);
  });

  it('fits a cluster’s points, zooming in at least a step', () => {
    const v = fitting([point('a', 0.4, 0.4), point('b', 0.45, 0.42)], WHOLE, 800, 600);
    expect(v.k).toBeGreaterThan(1.6);
    const [x, y] = toScreen({ u: 0.425, v: 0.41 }, v, 800, 600);
    expect(x).toBeCloseTo(400, 0);
    expect(y).toBeCloseTo(300, 0);
  });
});

describe('the atlas’s clusters', () => {
  const levels = levelsOf(many);

  it('keep every point at every level', () => {
    for (const l of levels) expect([...l.cells.values()].reduce((s, c) => s + c.length, 0)).toBe(400);
  });

  it('gather many at the whole atlas and resolve them as it zooms', () => {
    const whole = cut(levels, WHOLE, 900);
    expect(whole.clusters.length).toBeGreaterThan(0);
    expect(whole.clusters.every((c) => c.points.length >= 6)).toBe(true);
    expect(whole.clusters.reduce((s, c) => s + c.points.length, 0) + whole.points.length).toBe(400);
    const deep = cut(levels, { k: 64, x: 0, y: 0 }, 900);
    expect(deep.clusters).toEqual([]);
    expect(deep.points.length).toBe(400);
  });

  it('name a cluster by the word most share, or its two commonest', () => {
    expect(wordOf([point('a', 0, 0, 'kick'), point('b', 0, 0, 'kick'), point('c', 0, 0, 'hat')])).toBe('kick');
    expect(wordOf([point('a', 0, 0, 'kick'), point('b', 0, 0, 'hat'), point('c', 0, 0, 'pad'), point('d', 0, 0, 'pad')])).toBe('pad, hat');
    expect(wordOf([point('a', 0, 0)])).toBeUndefined();
  });
});

describe('a cartouche', () => {
  it('is a circle while its length at the zoom is shorter than it is tall', () => {
    const c = cartouche(1, 1);
    expect(c.w).toBe(c.h);
  });

  it('stretches into a pill as the zoom makes its length wider than its height', () => {
    const c = cartouche(60, 1);
    expect(c.w).toBe(30);
    expect(c.w).toBeGreaterThan(c.h);
    expect(cartouche(10, 16).w).toBeGreaterThan(cartouche(10, 16).h);
    expect(cartouche(4, 1).w).toBe(cartouche(4, 1).h);
  });

  it('draws a waveform inside, mirrored about its middle, inside its height', () => {
    const d = wavePath(Uint8Array.from([0, 255, 128, 64]), 100, 50, 120, 40);
    const ys = [...d.matchAll(/M[\d.]+ ([\d.]+)V([\d.]+)/g)].flatMap((m) => [Number(m[1]), Number(m[2])]);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(30);
    expect(Math.max(...ys)).toBeLessThanOrEqual(70);
    expect(wavePath([], 0, 0, 10, 10)).toBe('');
  });
});
