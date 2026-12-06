import { describe, expect, it } from 'vitest';
import { readLibrary, type BundlePage } from '../format/library';
import { insertAt, layoutOf, listFor, movePlan, newBundle, normalName, ordered, putIn, relinked, slotsOf, swapSlots, takenOut, withSlots } from './organize';

const HASH = `sha256:${'0'.repeat(64)}`;
const KICK = `---\nkind: recording\ntitle: Kick\ntags: []\nformat: wav\nattachment: kick.wav\nhash: ${HASH}\n---\n`;
const SNARE = `---\nkind: recording\ntitle: Snare 10\ntags: []\nadded: "2026-12-01"\n---\n`;
const HAT = `---\nkind: recording\ntitle: Snare 9\ntags: []\nadded: "2026-12-03"\n---\n`;
const CRATE = `---\nkind: crate\ntitle: Favs\ntags: []\nmembers: ["[[recordings/kick]]", "[[recordings/snare]]"]\n---\n\nMy favourites.\n`;
const BUNDLE = `---\nkind: bundle\ntitle: Set\ntags: []\nslots:\n  items: ["[[recordings/kick]]", null, "[[recordings/snare]]"]\n---\n`;
const PACK = `---\nkind: bundle\ntitle: Pack\ntags: []\nlayout: circuit-tracks/pack\nslots:\n  samples: ["[[recordings/kick]]"]\n---\n`;

const library = () =>
  readLibrary(
    {
      'universe.md': '---\nformat: cell-universe/2\n---\n',
      'recordings/kick.md': KICK,
      'recordings/snare.md': SNARE,
      'recordings/hat.md': HAT,
      'crates/favs.md': CRATE,
      'bundles/set.md': BUNDLE,
      'packs/pack.md': PACK,
    },
    ['recordings/kick.wav'],
  );
const bundle = (name: string) => library().pages.get(name) as BundlePage;
const ok = (r: { text: string } | { problem: string }) => {
  if ('problem' in r) throw new Error(r.problem);
  return r.text;
};

describe('a bundle’s slots by its layout (decision 026)', () => {
  it('lays a pack out in its fixed lists, a plain bundle in its own growing ones', () => {
    expect(library().problems).toEqual([]);
    const pack = slotsOf(bundle('packs/pack'));
    expect(Object.keys(pack)).toEqual(['samples', 'patches', 'projects']);
    expect(pack.samples).toHaveLength(64);
    expect(pack.samples![0]).toBe('recordings/kick');
    expect(slotsOf(bundle('bundles/set'))).toEqual({ items: ['recordings/kick', null, 'recordings/snare'] });
    expect(layoutOf(bundle('bundles/set')).title).toBe('Plain bundle');
    expect(layoutOf(bundle('packs/pack')).lists[0]!.fits(library().pages.get('recordings/snare'))).toBe(false);
  });

  it('puts, swaps and inserts, and writes only the slots back, their empty tails left out', () => {
    let s = slotsOf(bundle('bundles/set'));
    s = putIn(s, 'items', 1, 'recordings/hat');
    s = swapSlots(s, { key: 'items', at: 0 }, { key: 'items', at: 2 });
    s = insertAt(s, 'items', 0, 'recordings/kick');
    s = putIn(s, 'items', 6, null);
    expect(s.items).toEqual(['recordings/kick', 'recordings/snare', 'recordings/hat', 'recordings/kick', null, null, null]);
    expect(ok(withSlots(BUNDLE, s))).toBe(
      `---\nkind: bundle\ntitle: Set\ntags: []\nslots:\n  items: ["[[recordings/kick]]", "[[recordings/snare]]", "[[recordings/hat]]", "[[recordings/kick]]"]\n---\n`,
    );
  });

  it('names the list that takes a page, and takes pages out: a fixed slot emptied, a growing list closing up', () => {
    const lib = library();
    expect(listFor(bundle('packs/pack'), lib.pages.get('recordings/kick')!)?.key).toBe('samples');
    expect(listFor(bundle('packs/pack'), lib.pages.get('recordings/snare')!)).toBeUndefined();
    expect(listFor(bundle('bundles/set'), lib.pages.get('recordings/snare')!)?.key).toBe('items');
    expect(takenOut(bundle('packs/pack'), ['recordings/kick']).samples![0]).toBeNull();
    expect(takenOut(bundle('bundles/set'), ['recordings/kick']).items).toEqual([null, 'recordings/snare']);
  });

  it('makes a plain bundle under bundles/, at a free name', () => {
    const f = newBundle('My Set', ['recordings/kick'], (n) => n === 'bundles/my-set');
    expect(f.path).toBe('bundles/my-set-2.md');
    expect(f.data).toContain('slots:\n  items: ["[[recordings/kick]]"]');
  });
});

describe('a crate put in order once (decision 026)', () => {
  const lib = library();
  const get = (n: string) => lib.pages.get(n);
  const members = ['recordings/kick', 'recordings/snare', 'recordings/hat', 'gone'];
  it('orders by title with numbers as numbers, the newest added first, and turned round', () => {
    expect(ordered(members, 'title', get, () => undefined)).toEqual(['recordings/kick', 'recordings/hat', 'recordings/snare', 'gone']);
    expect(ordered(members, 'added', get, () => undefined).slice(0, 2)).toEqual(['recordings/hat', 'recordings/snare']);
    expect(ordered(members, 'reverse', get, () => undefined)).toEqual([...members].reverse());
  });
});

describe('a page moved (decision 026)', () => {
  it('rewrites links at any depth, and leaves a page without one alone', () => {
    expect(relinked(BUNDLE, 'recordings/kick', 'drums/kick')).toContain('items: ["[[drums/kick]]", null, "[[recordings/snare]]"]');
    expect(relinked(SNARE, 'recordings/kick', 'drums/kick')).toBeUndefined();
    expect(normalName(' Drums/Big Kick.md ')).toBe('drums/big-kick');
  });

  it('moves the page and its file, and every page that links to it', () => {
    const lib = library();
    const texts = new Map([
      ['crates/favs', CRATE],
      ['bundles/set', BUNDLE],
      ['packs/pack', PACK],
    ]);
    const plan = movePlan(lib.pages.get('recordings/kick')!, 'drums/kick', { own: KICK, linking: texts }, () => false);
    if ('problem' in plan) throw new Error(plan.problem);
    expect(plan.write.map((w) => w.path)).toEqual(['drums/kick.md', 'drums/kick.wav', 'crates/favs.md', 'bundles/set.md', 'packs/pack.md']);
    expect(plan.write[1]!.data).toEqual({ copyOf: 'recordings/kick.wav' });
    expect(plan.remove).toEqual(['recordings/kick.md', 'recordings/kick.wav']);
    expect(plan.write[2]!.data).toContain('My favourites.');
  });

  it('refuses a taken name, and a file already where the attachment would go', () => {
    const kick = library().pages.get('recordings/kick')!;
    expect(movePlan(kick, 'recordings/snare', { own: KICK, linking: new Map() }, (p) => p === 'recordings/snare.md')).toEqual({ problem: 'recordings/snare is taken' });
    expect(movePlan(kick, 'drums/kick', { own: KICK, linking: new Map() }, (p) => p === 'drums/kick.wav')).toEqual({ problem: 'drums/kick.wav already holds another file' });
  });
});
