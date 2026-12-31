import { describe, expect, it } from 'vitest';
import { FORMAT, migrateLibrary, readLibrary, type SetupPage } from '../format/library';
import { setupsAsLayers } from '../format/layer';
import { readPage } from '../format/page';
import { driverFor } from '../devices';
import { foldSetup, inheritedFrom } from './layers';
import type { ParameterState } from '../devices/state';
import { deviceSets, planLoads } from './loads';
import { layerKeys, setupFrontmatter } from './setup';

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
      layers: [studio.name],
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
    expect(f.setup).toMatchObject({ name: phones.name, layers: [studio.name], absent: [{ device: 'devices/monitors' }] });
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
    expect(foldSetup(setup('setups/x', { layers: ['setups/gone'], devices: ['devices/a'] }), pageOf)).toMatchObject({
      setup: { devices: ['devices/a'] },
      problems: ['setups/x: its layer setups/gone isn’t in the library'],
    });
    const a = setup('setups/a', { layers: ['setups/b'] });
    const b = setup('setups/b', { layers: ['setups/a'] });
    const loop = new Map([
      [a.name, a],
      [b.name, b],
    ]);
    expect(foldSetup(a, (n) => loop.get(n)).problems[0]).toMatch(/go round/);
    const deep = new Map(Array.from({ length: 12 }, (_, i) => [`s/${i}`, setup(`s/${i}`, i < 11 ? { layers: [`s/${i + 1}`] } : {})]));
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
      { page: 'scores/melody', path: 'tempo', value: 1.5 },
      { page: 'scores/melody', path: 'swing', value: 0.6 },
    ]);
    const { setup: folded, armed } = foldSetup(live, (n) => pages.get(n));
    expect(folded.changes?.map((c) => `${c.path}=${String(c.value)}`).sort()).toEqual(['swing=0.6', 'tempo=1.5']);
    expect(armed).toEqual(['scores/melody']);
    const fm = setupFrontmatter('Live', '2026-12-23', { ...folded, layers: ['setups/studio', 'scores/melody'] }, (n) => pages.get(n)?.kind);
    expect(fm.changes).toEqual([
      { page: '[[scores/melody]]', of: 'its stage', path: 'tempo', value: 1.5 },
      { page: '[[scores/melody]]', of: 'its stage', path: 'swing', value: 0.6 },
    ]);
    expect([fm.base, fm.stage]).toEqual(['[[setups/studio]]', ['[[scores/melody]]']]);
  });
  it('is version 14’s: a library of version 13 with no routes changes its own page alone', () => {
    expect(migrateLibrary({ 'universe.md': '---\nformat: cell-universe/13\n---\n' })).toEqual([{ path: 'universe.md', data: `---\nformat: ${FORMAT}\n---\n` }]);
  });
});

describe('a setup as a set of layers (decision 210)', () => {
  const texts = {
    'universe.md': '---\nformat: cell-universe/15\n---\n',
    'devices/l6max.md': '---\nkind: device\ntitle: L6max\ndriver: zoom-livetrak-l6max\n---\n',
    'scores/melody.md': '---\nkind: score\ntitle: Melody\n---\n',
    'packs/take.md': '---\nkind: bundle\ntitle: Take\nslots: {}\n---\n',
    'presets/podcast.md': '---\nkind: layer\ntitle: Podcast\nset:\n  "[[devices/l6max]].level-1": 96\n  "[[devices/l6max]].level-2": 50\n  "[[scores/melody]].tempo": 1.1\n---\n',
    'setups/studio.md': '---\nkind: setup\ntitle: Studio\ndevices: ["[[devices/l6max]]"]\ncables: []\nset:\n  "[[scores/melody]].tempo": 1.2\n---\n',
    'setups/clocked.md': '---\nkind: setup\ntitle: Clocked\nlayers: ["[[setups/studio]]"]\ndevices: []\ncables: []\nclock:\n  leader: computer\n---\n',
    'setups/evening.md':
      '---\nkind: setup\ntitle: Evening\nlayers: ["[[setups/studio]]", "[[setups/clocked]]", "[[presets/podcast]]", "[[scores/melody]]"]\ndevices: []\ncables: []\nset:\n  "[[devices/l6max]].level-2": 60\n  "[[scores/melody]].loop": null\nwas:\n  "[[scores/melody]].loop": true\n---\n',
  };
  const read = (more: Record<string, string> = {}) => readLibrary({ ...texts, ...more });

  it('folds them in order, the later winning, its own values over all, a setup named twice once', () => {
    const { pages, problems } = read();
    expect(problems).toEqual([]);
    const f = foldSetup(pages.get('setups/evening') as SetupPage, (n) => pages.get(n));
    expect(f.problems).toEqual([]);
    expect(f.layers).toEqual(['setups/studio', 'setups/clocked', 'presets/podcast', 'setups/evening']);
    expect(f.armed).toEqual(['scores/melody']);
    expect(f.setup.devices).toEqual(['devices/l6max']);
    expect(f.setup.clock?.leader).toBe('computer');
    expect(f.setup.changes).toEqual([
      { page: 'scores/melody', path: 'tempo', value: 1.1 },
      { page: 'devices/l6max', path: 'level-1', value: 96 },
      { page: 'devices/l6max', path: 'level-2', value: 60 },
      { page: 'scores/melody', path: 'loop', was: true },
    ]);
    expect(inheritedFrom(f, 'changes', 'devices/l6max#level-1')).toBe('presets/podcast');
    expect(inheritedFrom(f, 'changes', 'devices/l6max#level-2')).toBeUndefined();
    expect(deviceSets(f.setup.changes!, (n) => pages.get(n))).toEqual([{ device: 'devices/l6max', set: { 'level-1': 96, 'level-2': 60 } }]);
  });

  it('says what can’t be a layer, and names a missing one by its key', () => {
    const { pages, problems } = read({ 'setups/odd.md': '---\nkind: setup\ntitle: Odd\nlayers: ["[[devices/l6max]]", "[[gone]]"]\ndevices: []\ncables: []\n---\n' });
    expect(problems).toEqual([{ page: 'setups/odd', line: 4, message: '`layers` names gone, which is no page of the library' }]);
    expect(foldSetup(pages.get('setups/odd') as SetupPage, (n) => pages.get(n)).problems).toEqual([
      'Odd: L6max is a device, not a layer',
      'Odd: its layer gone isn’t in the library',
    ]);
  });

  it('loads what is set on a device after its loads, though a preset before moved it', () => {
    const { pages } = read();
    const known: ParameterState = { values: { 'level-1': { value: 96, how: 'heard' as const, at: '' }, 'level-2': { value: 1, how: 'heard' as const, at: '' } } };
    const preset = readLibrary({ 'p.md': '---\nkind: layer\ntags: [device-preset]\nset:\n  "[[devices/l6max]].level-1": 10\n---\n' }).pages.get('p')!;
    const plans = planLoads(
      {
        loads: [{ device: 'devices/l6max', preset: 'p' }],
        changes: [
          { page: 'devices/l6max', path: 'level-1', value: 96 },
          { page: 'scores/melody', path: 'tempo', value: 2 },
        ],
      },
      (n) => (n === 'p' ? preset : pages.get(n)),
      driverFor,
      () => known,
      () => ({}),
    );
    expect(plans.map((p) => [p.problems, p.changes.map((c) => [c.parameter.id, c.to])])).toEqual([
      [[], [['level-1', 10]]],
      [[], [['level-1', 96]]],
    ]);
    // nothing loaded before it: it is so already
    const alone = planLoads(
      { changes: [{ page: 'devices/l6max', path: 'level-1', value: 96 }] },
      (n) => pages.get(n),
      driverFor,
      () => known,
      () => ({}),
    );
    expect(alone.map((p) => [p.changes.length, p.same])).toMatchObject([[0, ['level-1']]]);
  });

  it('is what a setup of version 15 becomes, the same folded, and can be written as either', () => {
    const old = {
      ...texts,
      'setups/evening.md':
        '---\nkind: setup\ntitle: Evening\ndevices: []\ncables: []\nbase: "[[setups/studio]]"\nchanges:\n  - page: "[[scores/melody]]"\n    of: its stage\n    path: tempo\n    value: 1.5\n    was: 1\n  - page: "[[packs/take]]"\n    of: its mix\n    path: tracks.0.gain\n    value: -6\n  - page: "[[scores/melody]]"\n    of: its stage\n    path: swing\n    was: 0.6\nstage: ["[[scores/melody]]"]\nmine: kept\n---\nWords.\n',
    };
    const files = setupsAsLayers(old);
    expect(files.map((f) => f.path)).toEqual(['setups/evening.md']);
    expect(files[0]!.data).toBe(
      '---\nkind: setup\ntitle: Evening\ndevices: []\ncables: []\nmine: kept\nlayers: ["[[setups/studio]]", "[[scores/melody]]"]\nset:\n  "[[scores/melody]].tempo": 1.5\n  "[[packs/take]].mix.tracks.0.gain": -6\n  "[[scores/melody]].swing": null\nwas:\n  "[[scores/melody]].tempo": 1\n  "[[scores/melody]].swing": 0.6\n---\nWords.\n',
    );
    const [before, after] = [old, { ...old, [files[0]!.path]: files[0]!.data }].map((t) => {
      const { pages, problems } = readLibrary(t);
      expect(problems).toEqual([]);
      const page = pages.get('setups/evening') as SetupPage;
      const f = foldSetup(page, (n) => pages.get(n));
      const kindOf = (n: string) => pages.get(n)?.kind;
      return { setup: { ...f.setup, meta: {} }, armed: f.armed, old: layerKeys(page, kindOf), now: layerKeys(page, kindOf, { layered: true }) };
    });
    expect(after).toEqual(before);
    const fm = (t: string) => {
      const p = readPage(t);
      return 'problems' in p ? {} : p.frontmatter;
    };
    expect(fm(old['setups/evening.md'])).toMatchObject(before!.old);
    expect(fm(files[0]!.data)).toMatchObject(before!.now);
    expect(setupsAsLayers({ 'a.md': files[0]!.data })).toEqual([]);
  });
});
