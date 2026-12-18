import { describe, expect, it } from 'vitest';
import { FORMAT, linkedPage, migrateLibrary, readLibrary, type SetupPage } from './library';
import { readPage, writePage } from './page';
import { chainOf, crossingsOf, mixOf, partsOf, partsOfCrossings, partYaml, type PlayPart } from './play';
import { setupFrontmatter } from '../setups/setup';
import { performanceOf } from '../perform/performance';

const fm = (text: string) => {
  const p = readPage(text);
  if ('problems' in p) throw new Error('unreadable');
  return p.frontmatter;
};

describe('a chain (decision 184)', () => {
  it('reads events, an instrument and audio, each stage kept to three', () => {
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

  it('a part is a score’s or a live one, never both, and the mix keeps strips in range and a main chain of three', () => {
    const parts = partsOf(
      [
        { part: '0:1', chain: { instrument: { to: 'computer' } } },
        { from: '[[devices/keystep]]', channel: 2, name: 'Keys', chain: { instrument: { to: '[[devices/ct]]', channel: 1 } } },
        { part: '0:2', from: 'computer' },
        { part: 'x' },
      ],
      linkedPage,
    );
    expect(parts.map((p) => p.part ?? p.from)).toEqual(['0:1', 'devices/keystep']);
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
    expect(play).toMatchObject({ kind: 'play', title: 'S, live', source: '[[scores/s]]', transpose: 2, tempo: 1.5, loop: true });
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
