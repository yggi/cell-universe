import { describe, expect, it } from 'vitest';
import { cablesOf, cablesYaml, jackSaid, plugOf, plugText } from './cables';
import { inp, jack, outp, type Jack } from '../devices/jacks';
import { migrateLibrary, readEntry, type Route, type SetupPage } from './library';
import { setupFrontmatter, withCables } from '../setups/setup';
import { writePage } from './page';
import { relinked } from '../library/organize';

// the EP-133's one stereo socket, a mixer's mono sockets, a synth's pair of sockets, and an interface with two MIDI ports
const JACKS: Record<string, readonly Jack[]> = {
  'devices/ep': [jack('output', 'Output', '3.5 mm TRS', [outp('audio', 2)], 't')],
  'devices/mixer': [jack('input-1', 'INPUT 1', '¼″ TS', [inp('audio', 1)], 't'), jack('input-2', 'INPUT 2', '¼″ TS', [inp('audio', 1)], 't')],
  'devices/synth': [jack('inputs', 'Inputs 1/2', '¼″ TS ×2', [inp('audio', 2)], 't')],
  'devices/ports': [jack('usb', 'USB', 'USB-C', [{ ...inp('midi', undefined, 'Port B'), id: 'b' }, inp('midi')], 't')],
};
const jacksOf = (p: string) => JACKS[p];
const read = (routes: readonly Route[]) => {
  const text = writePage({ frontmatter: setupFrontmatter('T', '2026-12-30', { devices: [], routes }, undefined, { jacksOf }), body: '' });
  const r = readEntry('setups/t', text);
  if (!('page' in r)) throw new Error(JSON.stringify(r));
  return (r.page as SetupPage).routes;
};
const left: Route = { from: 'devices/ep', to: 'devices/mixer', signal: 'audio', out: 'output', in: 'input-1', channels: { out: [1] } };
const right: Route = { from: 'devices/ep', to: 'devices/mixer', signal: 'audio', out: 'output', in: 'input-2', channels: { out: [2] } };

describe('a setup’s cables (decision 209)', () => {
  it('says a plug as its address and reads it back, whatever its words hold', () => {
    for (const p of [
      { page: 'devices/ep' },
      { page: 'computer' },
      { page: 'computer', jack: 'USB' },
      { page: 'devices/ep', jack: 'output', channels: [1] },
      { page: 'devices/ep', jack: 'output', channels: [1, 2] },
      { page: 'devices/ep', jack: 'Aux [2] | 100% #1 / left' },
    ])
      expect(plugOf(plugText(p))).toEqual(p);
    expect(plugText({ page: 'devices/ep', jack: 'output', channels: [1] })).toBe('[[devices/ep#output]]/1');
    for (const no of ['devices/ep', '[[devices/ep]] and more', '[[devices/ep]]/0', 'computers', '']) expect(plugOf(no)).toBeUndefined();
  });

  it('writes one socket to two as one cable, a splitter, and reads its two routes back', () => {
    expect(cablesYaml([left, right], jacksOf)).toEqual([
      { from: ['[[devices/ep#output]]/1', '[[devices/ep#output]]/2'], to: ['[[devices/mixer#input-1]]', '[[devices/mixer#input-2]]'], signal: 'audio' },
    ]);
    expect(cablesOf([left, right], jacksOf)).toEqual([{ routes: [left, right], plugs: 3 }]);
    expect(read([left, right])).toEqual([left, right]);
  });

  it('says the side all share once', () => {
    const { channels: _a, ...l } = left;
    const { channels: _b, ...r } = right;
    expect(cablesYaml([l, r], jacksOf)).toEqual([{ from: '[[devices/ep#output]]', to: ['[[devices/mixer#input-1]]', '[[devices/mixer#input-2]]'], signal: 'audio' }]);
    expect(read([l, r])).toEqual([l, r]);
  });

  it('keeps two cables into a pair of sockets two', () => {
    const into = (from: string, n: number): Route => ({ from, to: 'devices/synth', signal: 'audio', out: 'main', in: 'inputs', channels: { in: [n] } });
    expect(cablesOf([into('devices/a', 1), into('devices/b', 2)], jacksOf).map((c) => c.plugs)).toEqual([2, 2]);
    expect(cablesOf([into('devices/a', 1), into('devices/b', 1)], jacksOf)).toHaveLength(1);
  });

  it('keeps cables with no jack said apart, and those of two notes', () => {
    const bare: Route = { from: 'devices/ep', to: 'devices/mixer', signal: 'audio' };
    expect(cablesOf([bare, { ...bare, to: 'computer' }], jacksOf)).toHaveLength(2);
    const noted = [left, { ...right, note: 'the right side' }];
    expect(cablesOf(noted, jacksOf)).toHaveLength(2);
    expect(read(noted)).toEqual(noted);
  });

  it('names a jack by its driver’s id, and says it by its label; words no jack is known by stay', () => {
    const r: Route = { from: 'devices/ep', to: 'devices/synth', signal: 'audio', out: 'Output', in: 'inputs 1/2' };
    expect(cablesYaml([r], jacksOf)).toEqual([{ from: '[[devices/ep#output]]', to: '[[devices/synth#inputs]]', signal: 'audio' }]);
    expect(cablesYaml([{ ...r, in: 'the back one' }], jacksOf)).toEqual([{ from: '[[devices/ep#output]]', to: '[[devices/synth#the back one]]', signal: 'audio' }]);
    expect(cablesYaml([{ from: 'computer', to: 'devices/ports', signal: 'midi', in: 'Port B' }], jacksOf)).toEqual([
      { from: 'computer', to: '[[devices/ports#usb/b]]', signal: 'midi' },
    ]);
    expect(jackSaid(jacksOf('devices/ports'), 'midi', 'in', 'usb/b')).toBe('Port B');
    expect(jackSaid(jacksOf('devices/ep'), 'audio', 'out', 'output')).toBe('Output');
  });

  it('says what is wrong with a cable that can’t be read, and passes by a signal it doesn’t know', () => {
    const page = (cables: string) => readEntry('setups/t', `---\nkind: setup\ntitle: T\ncables:\n${cables}---\n`);
    expect(page("  - from: '[[devices/ep#output]]'\n    to: '[[devices/mixer]]'\n    signal: dmx\n")).toMatchObject({ page: { routes: [] } });
    expect(JSON.stringify(page('  - from: somewhere\n    to: computer\n    signal: audio\n'))).toContain("a cable's `from`");
    expect(JSON.stringify(page("  - from: ['[[a]]', '[[b]]']\n    to: ['[[c]]', '[[d]]', '[[e]]']\n    signal: audio\n"))).toContain('2 plugs at one side and 3');
  });
});

describe('a device’s page renamed', () => {
  it('moves the plugs at it, their jacks and channels kept', () => {
    const text = writePage({ frontmatter: setupFrontmatter('T', '2026-12-30', { devices: ['devices/ep'], routes: [left, right] }, undefined, { jacksOf }), body: '' });
    const now = readEntry('setups/t', relinked(text, 'devices/ep', 'studio/ep')!) as { page: SetupPage };
    expect(now.page.routes).toEqual([left, right].map((r) => ({ ...r, from: 'studio/ep' })));
  });
});

describe('format 15', () => {
  const v14 = `---
kind: setup
title: T
devices: ['[[devices/ep]]']
routes:
  - from: '[[devices/ep]]'
    to: '[[devices/mixer]]'
    signal: audio
    out: Output
    in: INPUT 1
    channels:
      out: [1]
  - from: '[[devices/ep]]'
    to: '[[devices/mixer]]'
    signal: audio
    out: output
    in: input-2
    channels:
      out: [2]
  - from: '[[devices/ep]]'
    to: computer
    signal: dmx
absent:
  - device: '[[devices/x]]'
  - route:
      from: '[[devices/ep]]'
      to: computer
      signal: audio
mine: kept
---
Its words.
`;
  const root = '---\nformat: cell-universe/14\n---\n';

  it('turns version 14’s routes into cables, their channels kept, a route it can’t read left as it was', () => {
    const files = migrateLibrary({ 'universe.md': root, 'setups/t.md': v14, 'notes/n.md': '---\ntitle: N\n---\n' }, jacksOf);
    expect(files.map((f) => f.path)).toEqual(['universe.md', 'setups/t.md']);
    const text = files[1]!.data;
    expect(text).toContain('from: ["[[devices/ep#output]]/1", "[[devices/ep#output]]/2"]');
    expect(text).toContain('signal: dmx');
    expect(text).toContain('mine: kept');
    expect(text.endsWith('Its words.\n')).toBe(true);
    const page = (t: string) => (readEntry('setups/t', t) as { page: SetupPage }).page;
    expect(page(text).routes).toEqual([left, right]);
    expect(page(text).absent).toEqual(page(v14).absent);
    expect(text).toContain('- cable:');
    expect(migrateLibrary({ 'universe.md': files[0]!.data, 'setups/t.md': text }, jacksOf)).toEqual([]);
  });

  it('reads the same routes where no driver is known', () => {
    const text = migrateLibrary({ 'universe.md': root, 'setups/t.md': v14 })[1]!.data;
    const words = (t: string) => (readEntry('setups/t', t) as { page: SetupPage }).page.routes;
    expect(words(text)).toEqual(words(v14));
  });

  it('writes a library of version 14 as version 14 does, until it is upgraded', () => {
    const of = (format: 'cell-universe/14' | 'cell-universe/15') =>
      setupFrontmatter('T', '', { devices: [], routes: [left], absent: [{ route: { from: 'devices/ep', to: 'computer', signal: 'audio' } }] }, undefined, { format, jacksOf });
    expect(of('cell-universe/14')).toMatchObject({ routes: [{ out: 'output', channels: { out: [1] } }], absent: [{ route: {} }] });
    expect(of('cell-universe/14')).not.toHaveProperty('cables');
    expect(of('cell-universe/15')).toMatchObject({ cables: [{ from: '[[devices/ep#output]]/1' }], absent: [{ cable: {} }] });
    const now = withCables(v14, of('cell-universe/15'));
    expect('text' in now && now.text).not.toContain('routes:');
  });
});
