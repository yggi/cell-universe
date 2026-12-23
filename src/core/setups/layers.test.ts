import { describe, expect, it } from 'vitest';
import { FORMAT, migrateLibrary, readLibrary, type SetupPage } from '../format/library';
import { foldSetup, inheritedFrom } from './layers';
import { setupFrontmatter } from './setup';

const setup = (name: string, more: Partial<SetupPage> = {}): SetupPage => ({ kind: 'setup', name, title: name, tags: [], meta: {}, body: '', devices: [], routes: [], ...more });

const studio = setup('setups/studio', {
  devices: ['devices/ct', 'devices/card'],
  routes: [{ from: 'devices/ct', to: 'devices/card', signal: 'audio', out: 'Outputs', in: 'Inputs' }],
  loads: [{ device: 'devices/ct', part: 'synth1', slot: 1 }],
  clock: { leader: 'computer', followers: ['devices/ct'] },
});
const pages = new Map([[studio.name, studio]]);
const pageOf = (n: string) => pages.get(n);

describe('a setup in layers (decision 168)', () => {
  it('is everything its base says, then its own over it, each row remembering its layer', () => {
    const phones = setup('setups/phones', {
      base: studio.name,
      devices: ['devices/ep'],
      loads: [{ device: 'devices/ct', part: 'synth1', slot: 4 }],
      absent: [{ device: 'devices/monitors' }],
    });
    const f = foldSetup(phones, pageOf);
    expect(f.problems).toEqual([]);
    expect(f.layers).toEqual([studio.name, phones.name]);
    expect(f.setup.devices).toEqual(['devices/ct', 'devices/card', 'devices/ep']);
    expect(f.setup.routes).toHaveLength(1);
    // the upper layer's load in the base's place, the clock the base's
    expect(f.setup.loads).toEqual([{ device: 'devices/ct', part: 'synth1', slot: 4 }]);
    expect(f.setup.clock?.leader).toBe('computer');
    expect(f.setup).toMatchObject({ name: phones.name, base: studio.name, absent: [{ device: 'devices/monitors' }] });
    expect(inheritedFrom(f, 'devices', 'devices/ct')).toBe(studio.name);
    expect(inheritedFrom(f, 'devices', 'devices/ep')).toBeUndefined();
    expect(inheritedFrom(f, 'loads', 'devices/ct:synth1')).toBeUndefined();
    expect(inheritedFrom(f, 'clock', 'clock')).toBe(studio.name);
  });

  it('is itself where it names no base', () => {
    const f = foldSetup(studio, pageOf);
    expect(f.setup).toEqual(studio);
    expect(inheritedFrom(f, 'devices', 'devices/ct')).toBeUndefined();
  });

  it('names a base that is missing, a loop and a chain too deep, folding what it can', () => {
    expect(foldSetup(setup('setups/x', { base: 'setups/gone', devices: ['devices/a'] }), pageOf)).toMatchObject({
      setup: { devices: ['devices/a'] },
      problems: ['setups/x: its base setups/gone is no setup of the library'],
    });
    const a = setup('setups/a', { base: 'setups/b' });
    const b = setup('setups/b', { base: 'setups/a' });
    const loop = new Map([
      [a.name, a],
      [b.name, b],
    ]);
    expect(foldSetup(a, (n) => loop.get(n)).problems[0]).toMatch(/go round/);
    const deep = new Map(Array.from({ length: 12 }, (_, i) => [`s/${i}`, setup(`s/${i}`, i < 11 ? { base: `s/${i + 1}` } : {})]));
    expect(foldSetup(deep.get('s/0')!, (n) => deep.get(n)).problems[0]).toMatch(/more than 8/);
  });
});

describe('a layer’s changes to other pages (decision 201, format 14)', () => {
  const lib = (texts: Record<string, string>) => readLibrary(texts);
  it('reads, folds and writes its changes and its stage, the layer above winning a path', () => {
    const r = lib({
      'universe.md': '---\nformat: cell-universe/14\n---\n',
      'setups/studio.md':
        '---\nkind: setup\ntitle: Studio\ndevices: []\nroutes: []\nchanges:\n  - page: "[[scores/melody]]"\n    of: its stage\n    path: tempo\n    value: 1.2\n    was: 1\nstage:\n  - "[[scores/melody]]"\n---\n',
      'setups/live.md':
        '---\nkind: setup\ntitle: Live\nbase: "[[setups/studio]]"\ndevices: []\nroutes: []\nchanges:\n  - page: "[[scores/melody]]"\n    of: its stage\n    path: tempo\n    value: 1.5\n  - page: "[[scores/melody]]"\n    of: its stage\n    path: swing\n    value: 0.6\n  - bad: entry\n---\n',
      'scores/melody.md': '---\nkind: score\ntitle: Melody\n---\n',
    });
    const pages = r.pages;
    expect(r.problems).toEqual([]);
    const live = pages.get('setups/live') as SetupPage;
    expect(live.changes).toEqual([
      { page: 'scores/melody', of: 'its stage', path: 'tempo', value: 1.5 },
      { page: 'scores/melody', of: 'its stage', path: 'swing', value: 0.6 },
    ]);
    const folded = foldSetup(live, (n) => pages.get(n) as SetupPage | undefined).setup;
    expect(folded.changes?.map((c) => `${c.path}=${String(c.value)}`).sort()).toEqual(['swing=0.6', 'tempo=1.5']);
    expect(folded.stage).toEqual(['scores/melody']);
    const fm = setupFrontmatter('Live', '2026-12-23', folded);
    expect(fm.changes).toEqual([
      { page: '[[scores/melody]]', of: 'its stage', path: 'tempo', value: 1.5 },
      { page: '[[scores/melody]]', of: 'its stage', path: 'swing', value: 0.6 },
    ]);
    expect(fm.stage).toEqual(['[[scores/melody]]']);
  });
  it('is version 14’s: a library of version 13 changes its own page alone', () => {
    expect(FORMAT).toBe('cell-universe/14');
    expect(migrateLibrary({ 'universe.md': '---\nformat: cell-universe/13\n---\n' })).toEqual([{ path: 'universe.md', data: '---\nformat: cell-universe/14\n---\n' }]);
  });
});
