import { describe, expect, it } from 'vitest';
import { filtered, filtering, shown, toggled, type Facet } from './facets';

interface P {
  name: string;
  cat: string;
  tags: string[];
}
const items: P[] = [
  { name: 'Deep bass', cat: 'Bass', tags: ['dark'] },
  { name: 'Acid line', cat: 'Bass', tags: ['acid', 'dark'] },
  { name: 'Glass pad', cat: 'Pad', tags: ['bright'] },
  { name: 'Choir', cat: 'Pad', tags: [] },
];
const facets: Facet<P>[] = [
  { id: 'cat', label: 'Category', of: (p) => [p.cat] },
  { id: 'tag', label: 'Tag', of: (p) => p.tags },
];
const text = (p: P) => p.name;

describe('facets (decision 165)', () => {
  it('lets through any value of a facet, and every facet', () => {
    expect(filtered(items, facets, { cat: ['Bass', 'Pad'] }, '', text)).toHaveLength(4);
    expect(filtered(items, facets, { cat: ['Bass'], tag: ['acid'] }, '', text).map((p) => p.name)).toEqual(['Acid line']);
  });

  it('searches every word, in any case', () => {
    expect(filtered(items, facets, {}, 'PAD glass', text).map((p) => p.name)).toEqual(['Glass pad']);
  });

  it("counts a facet's values over what the others let through", () => {
    const [cat, tag] = shown(items, facets, { tag: ['dark'] }, '', text);
    expect(cat!.values).toEqual([
      { value: 'Bass', count: 2, picked: false },
      { value: 'Pad', count: 0, picked: false },
    ]);
    // its own pick does not narrow its own counts
    expect(tag!.values.find((v) => v.value === 'bright')).toEqual({ value: 'bright', count: 1, picked: false });
    expect(tag!.values.find((v) => v.value === 'dark')!.picked).toBe(true);
  });

  it('keeps a given order', () => {
    const [cat] = shown(items, [{ ...facets[0]!, order: ['Pad', 'Bass'] }], {}, '', text);
    expect(cat!.values.map((v) => v.value)).toEqual(['Pad', 'Bass']);
  });

  it('presses and lets go', () => {
    const one = toggled({}, 'cat', 'Bass');
    expect(one).toEqual({ cat: ['Bass'] });
    expect(toggled(one, 'cat', 'Bass')).toEqual({});
    expect(filtering({}, '  ')).toBe(false);
    expect(filtering(one, '')).toBe(true);
  });
});
