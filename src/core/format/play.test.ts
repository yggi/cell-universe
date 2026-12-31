import { describe, expect, it } from 'vitest';
import { FORMAT, linkedPage, migrateLibrary, readLibrary, type SetupPage } from './library';
import { readYaml, writeYaml, yamlValue, type YamlValue } from './yaml';
import { readPage, writePage } from './page';
import {
  chainOf,
  chainYaml,
  crossingsOf,
  engineOfFeature,
  mixOf,
  mixYaml,
  outputsOf,
  outputsYaml,
  partsOf,
  partsOfCrossings,
  partYaml,
  onPanel,
  PANEL_KEY,
  chainFeaturesOf,
  featuresYaml,
  withPanel,
  type PlayPart,
} from './play';
import { setupFrontmatter } from '../setups/setup';
import { performanceOf } from '../perform/performance';

const fm = (text: string) => {
  const p = readPage(text);
  if ('problems' in p) throw new Error('unreadable');
  return p.frontmatter;
};

describe('a chain (decision 184)', () => {
  it('reads events, an instrument and audio, each feature kept to three', () => {
    const c = chainOf(
      {
        events: ['[[processors/a]]', '[[processors/b]]', '[[processors/c]]', '[[processors/d]]', 'no link'],
        instrument: { to: '[[devices/ct]]', voice: 'synth1', knobs: { cutoff: 2 }, chosen: { synth1_patch: '6' } },
        audio: ['[[processors/room]]'],
      },
      linkedPage,
    );
    expect(c).toEqual({
      events: ['processors/a', 'processors/b', 'processors/c'],
      instrument: { to: 'devices/ct', voice: 'synth1', knobs: { cutoff: 1 }, chosen: { synth1_patch: 6 } },
      audio: ['processors/room'],
    });
  });

  it('takes layers of 2 to 8 in an instrument’s place, nested at most 4 deep, and a chain’s page by its link, a loop cut', () => {
    const leaf = { instrument: { to: 'computer' } };
    expect(chainOf({ layers: [leaf] }, linkedPage)).toBeUndefined();
    expect(chainOf({ layers: Array(10).fill(leaf) }, linkedPage)?.layers).toHaveLength(8);
    const deep = (n: number): unknown => (n === 0 ? leaf : { layers: [deep(n - 1), leaf] });
    expect(chainOf(deep(3), linkedPage)).toBeDefined();
    expect(chainOf(deep(4), linkedPage)).toBeUndefined();
    const pages: Record<string, Record<string, unknown>> = {
      'chains/pad': { kind: 'chain', instrument: { to: '[[instruments/pad]]' } },
      'chains/loop': { kind: 'chain', layers: ['[[chains/loop]]', '[[chains/pad]]'] },
    };
    const page = (n: string) => pages[n] as never;
    expect(chainOf('[[chains/pad]]', linkedPage, page)).toEqual({ events: [], instrument: { to: 'instruments/pad' }, audio: [], page: 'chains/pad' });
    expect(chainOf('[[chains/loop]]', linkedPage, page)).toBeUndefined();
  });

  it('a part is a score’s, a live one, both, or an audio one, and the mix keeps strips in range and a main chain of three', () => {
    const parts = partsOf(
      [
        { part: '0:1', chain: { instrument: { to: 'computer' } } },
        { from: '[[devices/keystep]]', channel: 2, name: 'Keys', chain: { instrument: { to: '[[devices/ct]]', channel: 1 } } },
        { part: '0:2', from: 'computer' },
        { part: 'x' },
        { audio: { recording: '[[recordings/take]]' }, name: 'Take', chain: { audio: ['[[processors/echo]]'], instrument: { to: 'computer' } } },
        { audio: { input: [1, 2, 2] } },
        { audio: { after: 'Keys' } },
        { audio: {} },
      ],
      linkedPage,
    );
    expect(parts.map((p) => p.part ?? p.from ?? p.audio)).toEqual(['0:1', 'devices/keystep', '0:2', { recording: 'recordings/take' }, { input: [1, 2] }, { after: 'Keys' }]);
    // (a score's part with a controller played into it, decision 186)
    expect(parts[2]).toEqual({ part: '0:2', from: 'computer' });
    expect(partYaml(parts[2]!)).toEqual({ part: '0:2', from: 'computer' });
    // (an audio part's chain is its audio features alone)
    expect(parts[3]).toEqual({ audio: { recording: 'recordings/take' }, name: 'Take', chain: { events: [], audio: ['processors/echo'] } });
    expect(partYaml(parts[3]!)).toEqual({ audio: { recording: '[[recordings/take]]' }, name: 'Take', chain: { audio: ['[[processors/echo]]'] } });
    expect(partYaml(parts[4]!)).toEqual({ audio: { input: [1, 2] } });
    expect(parts.map(partYaml)[1]).toEqual({ from: '[[devices/keystep]]', channel: 2, name: 'Keys', chain: { instrument: { to: '[[devices/ct]]', channel: 1 } } });
    expect(mixOf({ strips: [{ part: '0:1', level: 2, pan: -3, mute: true }, { part: '0:1' }], main: ['[[processors/room]]'] }, linkedPage)).toEqual({
      strips: [{ part: '0:1', level: 1, pan: -1, mute: true }],
      main: ['processors/room'],
    });
  });
});

describe('a setup’s parts and its crossings (decisions 133, 183, 184)', () => {
  const patch = [
    { from: 'devices/keystep', to: 'processors/chord', channel: 2 },
    { from: 'processors/chord', to: 'devices/ct', channel: 1 },
    { from: 'computer', to: 'devices/ep', channel: 0 },
    { from: 'devices/keystep', to: 'instruments/pad', channel: 0 },
    { from: 'processors/stray', to: 'devices/ct', channel: 3 },
  ];
  const kinds: Record<string, string> = {
    'devices/keystep': 'device',
    'devices/ct': 'device',
    'devices/ep': 'device',
    'processors/chord': 'processor',
    'processors/stray': 'processor',
    'instruments/pad': 'instrument',
  };

  it('are followed from each source through its processors, and make the same crossings back; one no source reaches is stranded', () => {
    const { parts, stranded } = partsOfCrossings(
      patch,
      (n) => kinds[n] === 'processor',
      (n) => n === 'computer' || kinds[n] === 'device',
    );
    expect(parts).toEqual([
      { from: 'devices/keystep', channel: 2, chain: { events: ['processors/chord'], instrument: { to: 'devices/ct', channel: 1 }, audio: [] } },
      { from: 'computer', chain: { events: [], instrument: { to: 'devices/ep' }, audio: [] } },
      { from: 'devices/keystep', chain: { events: [], instrument: { to: 'instruments/pad' }, audio: [] } },
    ]);
    expect(stranded).toEqual([patch[4]]);
    expect(crossingsOf(parts)).toEqual(patch.slice(0, 4));
  });

  it('are written as parts, a part kept as written where its crossings still stand, and read back as the same patch', () => {
    const layered: PlayPart = {
      from: 'computer',
      name: 'Stack',
      chain: {
        events: [],
        layers: [
          { events: [], instrument: { to: 'devices/ep' }, audio: [] },
          { events: [], instrument: { to: 'devices/ct', channel: 4 }, audio: [] },
        ],
        audio: [],
      },
    };
    const before = crossingsOf([layered]);
    const yaml = setupFrontmatter('Studio', '2026-12-18T12:00:00Z', { devices: [], routes: [], patch: [...patch.slice(0, 2), ...before], parts: [layered] }, (n) => kinds[n]);
    expect(yaml.patch).toBeUndefined();
    expect((yaml.parts as { name?: string }[]).map((p) => p.name)).toEqual(['Stack', undefined]);
    const lib = readLibrary({ 'universe.md': `---\nformat: ${FORMAT}\n---\n`, 'setups/studio.md': writeSetup(yaml) });
    const page = lib.pages.get('setups/studio') as SetupPage;
    expect(lib.problems).toEqual([]);
    expect(new Set(page.patch!.map((r) => `${r.from}>${r.to}:${r.channel}`))).toEqual(new Set([...patch.slice(0, 2), ...before].map((r) => `${r.from}>${r.to}:${r.channel}`)));
    expect(page.parts?.[0]).toMatchObject({ name: 'Stack' });
  });
});

const writeSetup = (frontmatter: Record<string, unknown>) => writePage({ frontmatter: frontmatter as never, body: '' });

describe('version 7 to 8 (decision 184)', () => {
  const v7 = {
    'universe.md': '---\nformat: cell-universe/7\n---\n',
    'devices/ct.md': '---\nkind: device\ndriver: circuit-tracks\n---\n',
    'devices/keystep.md': '---\nkind: device\ndriver: generic\n---\n',
    'processors/chord.md': '---\nkind: processor\nstream: events\nengine: autochord\n---\n',
    'scores/s.md': '---\nkind: score\n---\n',
    'processors/performances/s.md': writePage({
      frontmatter: {
        kind: 'processor',
        title: 'S, live',
        tags: ['performance'],
        engine: 'perform',
        stream: 'events',
        source: '[[scores/s]]',
        parameters: {
          transpose: 2,
          tempo: 1.5,
          swing: 0.5,
          loop: true,
          voices: [
            { part: '0:1', to: 'devices/ct#synth1', chosen: { synth1_patch: 6 }, through: '[[processors/chord]]' },
            { part: '0:2', to: 'browser', sweeps: { cutoff: { step: '64n', values: [0, 1] } } },
            { part: '0:2', to: 'devices/ct#synth2' },
          ],
        },
      },
      body: '\nHow it is performed.\n',
    }),
    'setups/s.md': writePage({
      frontmatter: {
        kind: 'setup',
        title: 'S',
        devices: ['[[devices/ct]]', '[[devices/keystep]]'],
        routes: [],
        patch: [
          { from: '[[devices/keystep]]', to: '[[processors/chord]]', channel: 2 },
          { from: '[[processors/chord]]', to: '[[devices/ct]]', channel: 1 },
        ],
      },
      body: '',
    }),
  };

  it('rewrites a performance as a play and a setup’s patch as its parts, and plays them as before', () => {
    const before = readLibrary(v7);
    const files = Object.fromEntries(migrateLibrary(v7).map((f) => [f.path, f.data]));
    expect(Object.keys(files).sort()).toEqual(['processors/performances/s.md', 'setups/s.md', 'universe.md']);
    const play = fm(files['processors/performances/s.md']!);
    expect(play).toMatchObject({ kind: 'layer', title: 'S, live', source: '[[scores/s]]', tempo: 1.5, loop: true });
    // (then version 9's: its transposition the first of its own features, decision 186; version 10's: cells' Transpose, decision 188)
    expect(play.transpose).toBeUndefined();
    expect(play.events).toEqual([{ page: '[[processors/seed/transpose]]', values: { shift: 2 } }]);
    expect(play.engine).toBeUndefined();
    expect(play.parts).toEqual([
      { part: '0:1', chain: { events: ['[[processors/chord]]'], instrument: { to: '[[devices/ct]]', voice: 'synth1', chosen: { synth1_patch: 6 } } } },
      { part: '0:2', chain: { layers: [{ instrument: { to: 'computer' } }, { instrument: { to: '[[devices/ct]]', voice: 'synth2' } }] } },
    ]);
    expect(files['processors/performances/s.md']).toContain('How it is performed.');
    expect(fm(files['setups/s.md']!).patch).toBeUndefined();

    const after = readLibrary({ ...v7, ...files });
    expect(after.problems).toEqual([]);
    expect(after.format).toBe(FORMAT);
    const was = performanceOf(before.pages.get('processors/performances/s')!.meta);
    const now = performanceOf(after.pages.get('processors/performances/s')!.meta);
    // (a part's sweeps go with it where it is one voice; on layers they are passed by)
    expect(now).toEqual({ ...was, voicings: was.voicings.map((v) => (v.part === '0:2' ? { part: v.part, to: v.to } : v)) });
    expect((after.pages.get('setups/s') as SetupPage).patch).toEqual((before.pages.get('setups/s') as SetupPage).patch);
    expect(migrateLibrary({ ...v7, ...files })).toEqual([]);
  });
});

describe('version 8 to 9 (decision 186)', () => {
  const v8: Record<string, string> = {
    'universe.md': '---\nformat: cell-universe/8\n---\n',
    'processors/performances/s.md': writePage({
      frontmatter: {
        kind: 'play',
        title: 'S, live',
        source: '[[scores/s]]',
        transpose: -3,
        tempo: 1,
        parts: [
          { part: '0:1', chain: { events: ['[[processors/chord]]'], instrument: { to: 'computer', transpose: 12 } } },
          { part: '0:2', chain: { layers: [{ instrument: { to: 'computer', transpose: 7 } }, { instrument: { to: '[[instruments/pad]]' } }] } },
          { part: '0:3', chain: { events: ['[[processors/a]]', '[[processors/b]]', '[[processors/c]]'], instrument: { to: 'computer', transpose: 5 } } },
        ],
      },
      body: '',
    }),
    'chains/up.md': writePage({ frontmatter: { kind: 'chain', title: 'Up', instrument: { to: 'computer', transpose: 12 } }, body: '' }),
    'scores/s.md': writePage({ frontmatter: { kind: 'score', title: 'S', transpose: 4 }, body: '' }),
  };

  it('moves every transposition into a feature where there is room, and plays as before', () => {
    const before = readLibrary(v8);
    const files = Object.fromEntries(migrateLibrary(v8).map((f) => [f.path, f.data]));
    expect(Object.keys(files).sort()).toEqual(['chains/up.md', 'processors/performances/s.md', 'universe.md']);
    const play = fm(files['processors/performances/s.md']!);
    // (and on to version 10: each cells' Transpose, its shift, decision 188)
    const t = (shift: number) => ({ page: '[[processors/seed/transpose]]', values: { shift } });
    expect(play.transpose).toBeUndefined();
    expect(play.events).toEqual([t(-3)]);
    expect(play.parts).toEqual([
      { part: '0:1', chain: { events: ['[[processors/chord]]', t(12)], instrument: { to: 'computer' } } },
      { part: '0:2', chain: { layers: [{ instrument: { to: 'computer' }, events: [t(7)] }, { instrument: { to: '[[instruments/pad]]' } }] } },
      // (no room for a fourth feature: kept on the instrument, as version 8 wrote it)
      { part: '0:3', chain: { events: ['[[processors/a]]', '[[processors/b]]', '[[processors/c]]'], instrument: { to: 'computer', transpose: 5 } } },
    ]);
    expect(fm(files['chains/up.md']!)).toEqual({ kind: 'chain', title: 'Up', instrument: { to: 'computer' }, events: [t(12)] });
    const after = readLibrary({ ...v8, ...files });
    expect(after.problems).toEqual([]);
    expect(performanceOf(after.pages.get('processors/performances/s')!.meta)).toEqual(performanceOf(before.pages.get('processors/performances/s')!.meta));
    expect(migrateLibrary({ ...v8, ...files })).toEqual([]);
  });
});

describe('features with their own values (decision 186)', () => {
  it('keeps a value named in several words, as a piece whose cell has several controls names them', () => {
    const values = { 'in lpf': 300, 'arp choice 2': 2, drive: 0.4 };
    const read = readYaml(writeYaml({ audio: featuresYaml(['processors/filter'], [values]) }));
    if (!('node' in read)) throw new Error('not read');
    expect(chainFeaturesOf((yamlValue(read.node) as { audio: YamlValue }).audio, linkedPage).values).toEqual([values]);
    // (what carries a toggle or a group is none of a page's to write)
    expect(chainFeaturesOf([{ page: '[[processors/filter]]', values: { '#panel': true } }], linkedPage).values).toBeUndefined();
  });
  it('names a page or an engine, each with what it is set to where it is used, at most three', () => {
    const st = chainFeaturesOf(
      [
        '[[processors/arp]]',
        { page: '[[processors/arp]]', values: { octaves: 2, '2 much': 1 } },
        { engine: 'transpose', values: { semitones: -12 } },
        { engine: 'not a word' },
        '[[processors/fourth]]',
      ],
      linkedPage,
    );
    expect(st).toEqual({ features: ['processors/arp', 'processors/arp', 'engine:transpose'], values: [undefined, { octaves: 2 }, { semitones: -12 }] });
    expect(featuresYaml(st.features, st.values)).toEqual([
      '[[processors/arp]]',
      { page: '[[processors/arp]]', values: { octaves: 2 } },
      { engine: 'transpose', values: { semitones: -12 } },
    ]);
    expect(chainFeaturesOf(['[[processors/arp]]'], linkedPage)).toEqual({ features: ['processors/arp'] });
    expect(engineOfFeature('engine:transpose')).toBe('transpose');
    expect(engineOfFeature('processors/arp')).toBeUndefined();
  });

  it('keeps a chain’s features’ values, a layer’s level, a main chain’s values and a play’s outputs', () => {
    const c = chainOf(
      {
        events: [{ engine: 'transpose', values: { semitones: 7 } }],
        layers: [
          { instrument: { to: 'computer' }, level: 0.5 },
          { instrument: { to: '[[instruments/pad]]' }, audio: [{ page: '[[processors/echo]]', values: { time: 0.3 } }], level: 2 },
        ],
      },
      linkedPage,
    )!;
    expect(c.eventValues).toEqual([{ semitones: 7 }]);
    expect(c.layers!.map((l) => l.level)).toEqual([0.5, undefined]);
    expect(c.layers![1]!.audioValues).toEqual([{ time: 0.3 }]);
    expect(chainYaml(c)).toEqual({
      events: [{ engine: 'transpose', values: { semitones: 7 } }],
      layers: [
        { instrument: { to: 'computer' }, level: 0.5 },
        { instrument: { to: '[[instruments/pad]]' }, audio: [{ page: '[[processors/echo]]', values: { time: 0.3 } }] },
      ],
    });
    const m = mixOf({ main: [{ page: '[[processors/room]]', values: { size: 0.8 } }] }, linkedPage)!;
    expect(mixYaml(m)).toEqual({ main: [{ page: '[[processors/room]]', values: { size: 0.8 } }] });
    expect(outputsOf(['computer', '[[devices/interface]]', 'computer', 'plain'], linkedPage)).toEqual(['computer', 'devices/interface']);
    expect(outputsYaml(['computer', 'devices/interface'])).toEqual(['computer', '[[devices/interface]]']);
  });
});

describe('version 9 to 10 (decision 188)', () => {
  const v9 = {
    'universe.md': '---\nformat: cell-universe/9\n---\n',
    'processors/arp.md': '---\nkind: processor\ntitle: Arp\nstream: events\nengine: arpeggiator\nparameters:\n  mode: updown\n  octaves: 3\n---\n\nMy arpeggio.\n',
    'processors/chord.md': '---\nkind: processor\ntitle: Chord\nstream: events\nengine: autochord\n---\n',
    'plays/p.md': '---\nkind: play\nsource: "[[scores/s]]"\nevents:\n  - engine: transpose\n    values:\n      semitones: 3\n---\n',
    'setups/s.md':
      '---\nkind: setup\nparts:\n  - from: computer\n    chain:\n      events:\n        - "[[processors/arp]]"\n        - engine: transpose\n          values:\n            semitones: -2\n            drums: move\n      instrument:\n        to: computer\n---\n',
  };
  it('writes the arpeggiator’s page as cells’ own processor, its prose kept, and every transposition as cells’ Transpose', () => {
    const files = Object.fromEntries(migrateLibrary(v9).map((f) => [f.path, f.data]));
    expect(Object.keys(files).sort()).toEqual(['plays/p.md', 'processors/arp.md', 'setups/s.md', 'universe.md']);
    expect(fm(files['universe.md']!).format).toBe(FORMAT);
    const arp = files['processors/arp.md']!;
    expect(fm(arp)).toMatchObject({ kind: 'processor', title: 'Arp', engine: 'cells', stream: 'events' });
    expect(fm(arp).parameters).toBeUndefined();
    expect(arp).toContain('My arpeggio.');
    // (its order up and down, over three octaves: the starts of its controls)
    expect(arp).toMatch(/figure\(free\(2, 0\.\.4, "up down updown played pick"\), free\(3, 1\.\.4\)\)/);
    expect(fm(files['plays/p.md']!).events).toEqual([{ page: '[[processors/seed/transpose]]', values: { shift: 3 } }]);
    expect((fm(files['setups/s.md']!).parts as { chain: { events: unknown[] } }[])[0]!.chain.events).toEqual([
      '[[processors/arp]]',
      { page: '[[processors/seed/transpose]]', values: { shift: -2, drums: 'move' } },
    ]);
    // (the autochord runs here still: its page as it was)
    expect(files['processors/chord.md']).toBeUndefined();
    expect(migrateLibrary({ ...v9, ...files })).toEqual([]);
  });
});

describe('a feature on the front panel (decision 190 step 6, format 11)', () => {
  const linked = (v: string) => linkedPage(v);
  it('reads `panel: true` beside its values, and writes it back so', () => {
    const st = chainFeaturesOf(['[[processors/a]]', { page: '[[processors/b]]', panel: true }, { page: '[[processors/c]]', values: { rate: 2 }, panel: true }], linked);
    expect(st.values?.map(onPanel)).toEqual([false, true, true]);
    expect(st.values?.[2]).toEqual({ rate: 2, [PANEL_KEY]: true });
    expect(featuresYaml(st.features, st.values)).toEqual([
      '[[processors/a]]',
      { page: '[[processors/b]]', panel: true },
      { page: '[[processors/c]]', values: { rate: 2 }, panel: true },
    ]);
  });
  it('toggles without touching its values', () => {
    expect(withPanel({ rate: 2 }, true)).toEqual({ rate: 2, [PANEL_KEY]: true });
    expect(withPanel({ rate: 2, [PANEL_KEY]: true }, false)).toEqual({ rate: 2 });
    expect(withPanel({ [PANEL_KEY]: true }, false)).toBeUndefined();
  });
  it('a library of version 10 is written as 11 by its page alone', () => {
    const v10 = { 'universe.md': '---\nformat: cell-universe/10\n---\n', 'plays/a.md': '---\nkind: play\ntitle: A\n---\n' };
    // (and version 16's: a play a layer, decision 210)
    expect(migrateLibrary(v10)).toEqual([
      { path: 'universe.md', data: `---\nformat: ${FORMAT}\n---\n` },
      { path: 'plays/a.md', data: '---\nkind: layer\ntitle: A\nparts: []\n---\n' },
    ]);
  });
});
