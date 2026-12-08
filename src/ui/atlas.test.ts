import { describe, expect, it } from 'vitest';
import {
  between,
  fitting,
  frameOf,
  held,
  HOLD,
  layout,
  nextBasis,
  priorOf,
  transition,
  MARK_SIZE,
  overlap,
  placed,
  shadeStops,
  toScreen,
  wavePath,
  WHOLE,
  wordOf,
  zoomAbout,
  give,
  SLACK,
  slackened,
  stretched,
  zoomStretched,
  type AtlasPoint,
  type Item,
  type Shape,
} from './atlas';

const point = (key: string, u: number, v: number, o: Partial<AtlasPoint> = {}): AtlasPoint => ({ key, u, v, seconds: 0.5, colour: 'red', weight: 0.5, label: key, ...o });
let seed = 3;
const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 2 ** 32;
const scattered = (n: number) => Array.from({ length: n }, (_, i) => point(String(i), rnd(), rnd(), { word: i % 3 ? 'kick' : 'hat' }));
const W = 900;
const H = 640;
const moving = (i: Item) => ({ ...i, ax: i.x, ay: i.y });
const overlaps = (items: readonly Item[]) => {
  let n = 0;
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (overlap(moving(items[i]!), moving(items[j]!), -1).depth > 0) n++;
  return n;
};
const count = (items: readonly Item[]) => items.reduce((s, i) => s + i.points.length, 0);

describe('the atlas’s view (decision 103)', () => {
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

  it('fits a group’s points, zooming in at least a step', () => {
    const v = fitting([point('a', 0.4, 0.4), point('b', 0.45, 0.42)], WHOLE, 800, 600);
    expect(v.k).toBeGreaterThan(1.6);
    const [x, y] = toScreen({ u: 0.425, v: 0.41 }, v, 800, 600);
    expect(x).toBeCloseTo(400, 0);
    expect(y).toBeCloseTo(300, 0);
  });

  it('names a cluster by the word most share, or its two commonest', () => {
    expect(wordOf([point('a', 0, 0, { word: 'kick' }), point('b', 0, 0, { word: 'kick' }), point('c', 0, 0, { word: 'hat' })])).toBe('kick');
    expect(wordOf([point('a', 0, 0, { word: 'kick' }), point('b', 0, 0, { word: 'hat' }), point('c', 0, 0, { word: 'pad' }), point('d', 0, 0, { word: 'pad' })])).toBe('pad, hat');
    expect(wordOf([point('a', 0, 0)])).toBeUndefined();
  });
});

describe('a scatter finds its balance', () => {
  it('draws at most `max` marks, every point in one, none overlapping', () => {
    for (const n of [5, 60, 400, 3000]) {
      const laid = layout(scattered(n), { kind: 'scatter', max: 120 }, WHOLE, W, H);
      expect(laid.items.length).toBeLessThanOrEqual(120);
      expect(count(laid.items)).toBe(n);
      expect(overlaps(laid.items), `${n} points`).toBe(0);
    }
  });

  it('grows its marks where there are few, to the most it allows', () => {
    const few = layout(scattered(6), { kind: 'scatter' }, WHOLE, W, H);
    const many = layout(scattered(400), { kind: 'scatter' }, WHOLE, W, H);
    expect(few.size).toBe(MARK_SIZE.max);
    expect(many.size).toBeLessThan(few.size);
    expect(many.size).toBeGreaterThanOrEqual(MARK_SIZE.min);
  });

  it('keeps a mark near where it was placed', () => {
    const laid = layout(scattered(80), { kind: 'scatter' }, WHOLE, W, H);
    for (const it of laid.items.filter((i) => !i.cluster)) {
      const [x, y] = placed(it.points[0]!, { kind: 'scatter' }, W, H);
      expect(Math.hypot(it.x - x, it.y - y)).toBeLessThanOrEqual(2 * Math.max(it.w, it.h) + 1);
    }
  });

  it('pushes two at one place free rather than merging them, when there is room', () => {
    const laid = layout([point('a', 0.5, 0.5), point('b', 0.5, 0.5)], { kind: 'scatter' }, WHOLE, W, H);
    expect(laid.items.length).toBe(2);
    expect(overlaps(laid.items)).toBe(0);
  });

  it('makes a cluster of a crowd that can’t get free, and resolves it as the view zooms in', () => {
    const crowd = Array.from({ length: 300 }, (_, i) => point(String(i), 0.5 + (rnd() - 0.5) * 0.02, 0.5 + (rnd() - 0.5) * 0.02));
    const whole = layout(crowd, { kind: 'scatter' }, WHOLE, W, H);
    expect(whole.items.some((i) => i.cluster)).toBe(true);
    const [cx, cy] = toScreen({ u: 0.5, v: 0.5 }, WHOLE, W, H);
    const deep = layout(crowd, { kind: 'scatter' }, zoomAbout(WHOLE, 64, cx, cy, W, H), W, H);
    expect(deep.items.filter((i) => !i.cluster).length).toBeGreaterThan(whole.items.filter((i) => !i.cluster).length);
  });

  it('lays out only what is on or near the screen', () => {
    const v = zoomAbout(WHOLE, 8, 100, 100, W, H);
    expect(count(layout(scattered(400), { kind: 'scatter' }, v, W, H).items)).toBeLessThan(80);
  });

  it('stretches a long sound into a pill, a short one stays a circle', () => {
    const laid = layout([point('short', 0.2, 0.2), point('long', 0.8, 0.8, { seconds: 400 })], { kind: 'scatter' }, WHOLE, W, H);
    const by = Object.fromEntries(laid.items.map((i) => [i.key, i]));
    expect(by.short!.w).toBe(by.short!.h);
    expect(by.long!.w).toBeGreaterThan(by.long!.h);
  });
});

describe('rows, an album’s stack', () => {
  const shape = (across: 'tone' | 'centre' | 'left'): Shape => ({ kind: 'rows', count: 3, across });
  const album = [point('a', 0, 0, { seconds: 300 }), point('b', 1, 1, { seconds: 150 }), point('c', 0.5, 2, { seconds: 60 })];

  it('stacks a pill a row, as long as it lasts against the longest', () => {
    const laid = layout(album, shape('left'), WHOLE, W, H);
    const [a, b, c] = laid.items;
    expect(a!.y).toBeLessThan(b!.y);
    expect(b!.y).toBeLessThan(c!.y);
    expect(b!.w / a!.w).toBeCloseTo(0.5, 2);
    expect(a!.x - a!.w / 2).toBeCloseTo(b!.x - b!.w / 2, 6);
    expect(overlaps(laid.items)).toBe(0);
  });

  it('centres them, or shifts each by its tone', () => {
    const centred = layout(album, shape('centre'), WHOLE, W, H).items;
    expect(centred[0]!.x).toBeCloseTo(centred[1]!.x, 6);
    const toned = layout(album, shape('tone'), WHOLE, W, H).items;
    expect(toned[1]!.x + toned[1]!.w / 2).toBeCloseTo(W - 60, 0);
  });
});

describe('a grid, a device’s pads', () => {
  const pads: Shape = { kind: 'grid', columns: 12, rows: 4, gapsAfterColumns: [2, 5, 8], word: (c, r) => `${c},${r}` };

  it('draws every cell, a point in its own, none overlapping', () => {
    const laid = layout([point('a', 0, 3), point('b', 3, 3), point('c', 11, 0)], pads, WHOLE, W, H);
    expect(laid.cells.length).toBe(48);
    expect(laid.cells[0]!.word).toBe('0,0');
    expect(overlaps(laid.items)).toBe(0);
    const [a, b] = laid.items;
    expect(b!.x - a!.x).toBeGreaterThan(3 * laid.size);
  });
});

describe('a waveform inside a mark', () => {
  it('is mirrored about its middle, inside its height', () => {
    const d = wavePath(Uint8Array.from([0, 255, 128, 64]), 100, 50, 120, 40);
    const ys = [...d.matchAll(/M[\d.]+ ([\d.]+)V([\d.]+)/g)].flatMap((m) => [Number(m[1]), Number(m[2])]);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(30);
    expect(Math.max(...ys)).toBeLessThanOrEqual(70);
    expect(wavePath([], 0, 0, 10, 10)).toBe('');
  });

  it('is tinted along its time by its shade, grey where it casts none', () => {
    const stops = shadeStops(Uint8Array.from([0, 255, 128, 0]));
    expect(stops.map((s) => s.at)).toEqual([0, 1]);
    expect(stops[0]!.colour).toBe('hsl(0 85% 66%)');
    expect(stops[1]!.colour).toMatch(/ 0% 66%\)$/);
  });
});

describe('calm as it moves', () => {
  it('holds a scatter’s layout while a zoom wavers, and lays it out again once past the band', () => {
    const b = zoomAbout(WHOLE, 2, 400, 300, W, H);
    expect(nextBasis(b, zoomAbout(b, 1.1, 400, 300, W, H), W, H)).toBe(b);
    expect(nextBasis(b, zoomAbout(b, 1 / 1.1, 400, 300, W, H), W, H)).toBe(b);
    const past = zoomAbout(b, HOLD.zoom * 1.01, 400, 300, W, H);
    expect(nextBasis(b, past, W, H)).toBe(past);
    expect(nextBasis(b, WHOLE, W, H)).toBe(WHOLE);
  });

  it('holds it through a small pan, not a large one', () => {
    const b = zoomAbout(WHOLE, 4, 400, 300, W, H);
    expect(nextBasis(b, { ...b, x: b.x + W * 0.1 }, W, H)).toBe(b);
    const far = { ...b, x: b.x + W * 0.2 };
    expect(nextBasis(b, far, W, H)).toBe(far);
  });

  it('starts each mark where its points stood before, so a layout follows the last', () => {
    const pts = scattered(40);
    const first = layout(pts, { kind: 'scatter' }, WHOLE, W, H);
    const prior = priorOf(first, WHOLE, W, H);
    const more = [...pts, ...scattered(6)];
    const moved = (l: ReturnType<typeof layout>) => {
      const d = l.items.flatMap((i) => {
        const f = first.items.find((j) => j.key === i.key);
        return f ? [Math.hypot(f.x - i.x, f.y - i.y)] : [];
      });
      return d.reduce((s, x) => s + x, 0) / d.length;
    };
    const warm = layout(more, { kind: 'scatter' }, WHOLE, W, H, prior);
    expect(moved(warm)).toBeLessThan(moved(layout(more, { kind: 'scatter' }, WHOLE, W, H)));
    expect(overlaps(warm.items)).toBe(0);
  });

  it('keeps a crowd at the atlas’s edge apart, not clustered, as a zoom about it lays it out again and again', () => {
    const crowd = Array.from({ length: 12 }, (_, i) => point(`t${i}`, 0.88 + rnd() * 0.12, 0.35 + rnd() * 0.25));
    const [cx, cy] = toScreen(crowd[3]!, WHOLE, W, H);
    let view = WHOLE;
    let basis = WHOLE;
    let prior: ReturnType<typeof priorOf> | undefined;
    for (let step = 0; step < 6; step++) {
      const l = layout(crowd, { kind: 'scatter' }, basis, W, H, prior);
      expect(
        l.items.filter((i) => i.cluster),
        `at ×${basis.k.toFixed(2)}`,
      ).toEqual([]);
      prior = priorOf(l, basis, W, H);
      view = zoomAbout(view, 1.27, cx, cy, W, H);
      basis = nextBasis(basis, view, W, H);
    }
  });

  it('eases a split out of its cluster and a join into it', () => {
    const a = point('a', 0.5, 0.5);
    const b = point('b', 0.5, 0.5);
    const cluster: Item = { key: 'cluster:a:2', x: 100, y: 100, w: 30, h: 30, points: [a, b], cluster: true };
    const apart: Item[] = [
      { key: 'a', x: 80, y: 100, w: 20, h: 20, points: [a], cluster: false },
      { key: 'b', x: 120, y: 100, w: 20, h: 20, points: [b], cluster: false },
    ];
    const now = new Map([[cluster.key, frameOf(cluster, WHOLE)]]);
    const to = new Map(apart.map((i) => [i.key, frameOf(i, WHOLE)]));
    const split = transition(now, [cluster], apart, to);
    expect(split.from.get('a')).toMatchObject({ x: 100, y: 100 });
    expect(split.leaving.map((l) => l.item.key)).toEqual(['cluster:a:2']);
    const back = transition(new Map(apart.map((i) => [i.key, frameOf(i, WHOLE)])), apart, [cluster], new Map([[cluster.key, frameOf(cluster, WHOLE)]]));
    expect(back.from.get(cluster.key)).toMatchObject({ x: 80 });
    expect(back.leaving.find((l) => l.item.key === 'b')!.to).toMatchObject({ x: 100, o: 0 });
    expect(between(back.leaving[0]!.from, back.leaving[0]!.to, 0.5).o).toBe(0.5);
  });

  it('fades in a mark that comes from nowhere', () => {
    const c: Item = { key: 'c', x: 10, y: 10, w: 10, h: 10, points: [point('c', 0, 0)], cluster: false };
    expect(transition(new Map(), [], [c], new Map([['c', frameOf(c, WHOLE)]])).from.get('c')!.o).toBe(0);
  });
});

describe('the atlas’s rubber band', () => {
  it('stretches a zoom out past the whole, gives less the further it is pulled, and is taken in before the view moves', () => {
    const once = zoomStretched(WHOLE, SLACK, 0.8, 400, 300, 800, 600);
    expect(once.view).toEqual(WHOLE);
    expect(once.stretch.k).toBeCloseTo(0.8, 6);
    const twice = zoomStretched(once.view, once.stretch, 0.8, 400, 300, 800, 600);
    const a = stretched(WHOLE, once.stretch, 800, 600).k;
    const b = stretched(WHOLE, twice.stretch, 800, 600).k;
    expect(a).toBeLessThan(1);
    expect(b).toBeLessThan(a);
    expect(1 - b).toBeLessThan(2 * (1 - a));
    // zooming back in takes the stretch in first, the view still the whole
    const back = zoomStretched(twice.view, twice.stretch, 1.2, 400, 300, 800, 600);
    expect(back.view).toEqual(WHOLE);
    expect(back.stretch.k).toBeCloseTo(0.768, 6);
    // and once through it, zooms in
    const into = zoomStretched(back.view, back.stretch, 2, 400, 300, 800, 600);
    expect(into.view.k).toBeCloseTo(1.536, 6);
    expect(into.stretch.k).toBeCloseTo(1, 6);
  });

  it('never gives a pan more than its reach, and lets go to nothing', () => {
    expect(Math.abs(give(10000, 96))).toBeLessThan(96);
    expect(give(-20, 96)).toBeLessThan(0);
    const s = { ...SLACK, dx: 300, dy: -40 };
    expect(stretched(WHOLE, s, 800, 600).x).toBeGreaterThan(0);
    expect(stretched(WHOLE, slackened(s, 1), 800, 600)).toEqual({ k: 1, x: 0, y: 0 });
  });
});
