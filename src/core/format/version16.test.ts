// A library of version 15 written as version 16 (decision 210): presets, setups, auditions and plays all layers, by one
// upgrade, each saying what it said.
import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER } from '../devices';
import { givenBy } from './layer';
import { auditionFor } from './audition';
import { FORMAT, migrateLibrary, readLibrary, type SetupPage } from './library';
import { performanceOf } from '../perform/performance';
import { overPlay, playPlace } from '../perform/play-place';
import { foldSetup } from '../setups/layers';

const v15: Record<string, string> = {
  'universe.md': '---\nformat: cell-universe/15\ntitle: Studio\n---\n',
  'devices/ct.md': `---\nkind: device\ntitle: CT\ndriver: ${CIRCUIT_TRACKS_DRIVER.id}\n---\n`,
  'scores/line.md': '---\nkind: score\ntitle: Line\n---\n',
  'instruments/saw.md': '---\nkind: instrument\ntitle: Saw\nengine: cells\naudition:\n  over: "[[scores/line]]"\n  knobs:\n    cutoff: 0.6\n---\n\nWarm.\n',
  'presets/wide.md': `---\nkind: processor\ntitle: Wide\ntags: [device-preset]\nengine: ${CIRCUIT_TRACKS_DRIVER.id}\nstream: audio\nsource: "[[devices/ct]]"\nparameters:\n  synth1.macro1.position: 90\n---\n`,
  'plays/night.md':
    '---\nkind: play\ntitle: Night\nsource: "[[scores/line]]"\ntempo: 1.5\nparts:\n  - part: "0:1"\n    name: bass\n    chain:\n      instrument:\n        to: "[[instruments/saw]]"\n        knobs:\n          cutoff: 0.2\n---\n\nHow it goes.\n',
  'setups/studio.md': '---\nkind: setup\ntitle: Studio\ndevices: ["[[devices/ct]]"]\n---\n',
  'setups/night.md':
    '---\nkind: setup\ntitle: Night, live\nbase: "[[setups/studio]]"\nstage: ["[[plays/night]]"]\nloads:\n  - device: "[[devices/ct]]"\n    part: synth1\n    preset: "[[presets/wide]]"\nchanges:\n  - page: "[[plays/night]]"\n    of: its stage\n    path: voicings.0.knobs.cutoff\n    value: 0.9\n    was: 0.2\n---\n',
};

describe('version 16', () => {
  const before = readLibrary(v15);
  const old = (n: string) => before.pages.get(n);
  const play = (l = before) => performanceOf(l.pages.get('plays/night')!.meta);
  const files = migrateLibrary(v15, undefined, (page, path) => (page === 'plays/night' ? playPlace(play(), path) : path));
  const text: Record<string, string> = { ...v15, ...Object.fromEntries(files.map((f) => [f.path, f.data])) };
  const lib = readLibrary(text);
  const pageOf = (n: string) => lib.pages.get(n);

  it('is one upgrade, of the pages that change alone, and none after it', () => {
    expect(before.problems).toEqual([]);
    expect(lib.problems).toEqual([]);
    expect(lib.format).toBe(FORMAT);
    expect(files.map((f) => f.path).sort()).toEqual(['instruments/saw.md', 'instruments/saw/audition.md', 'plays/night.md', 'presets/wide.md', 'setups/night.md', 'universe.md']);
    expect(migrateLibrary(text)).toEqual([]);
  });

  it('writes a play by its kind alone, and plays it as before', () => {
    expect(text['plays/night.md']).toBe(v15['plays/night.md']!.replace('kind: play', 'kind: layer'));
    expect(pageOf('plays/night')).toMatchObject({ kind: 'play' });
    expect(play(lib)).toEqual(play());
  });

  it('says of every page what it said', () => {
    expect(auditionFor(pageOf('instruments/saw')!, pageOf)).toEqual(auditionFor(old('instruments/saw')!, old));
    expect(givenBy(pageOf('presets/wide')!.meta)).toEqual(givenBy(old('presets/wide')!.meta));
    const night = foldSetup(pageOf('setups/night') as SetupPage, pageOf);
    const was = foldSetup(old('setups/night') as SetupPage, old);
    expect(text['setups/night.md']).toContain('layers: ["[[setups/studio]]", "[[plays/night]]"]');
    expect(text['setups/night.md']).toContain('"[[plays/night]].parts.bass.knobs.cutoff": 0.9');
    expect([night.layers, night.armed, night.problems, night.setup.devices, night.setup.loads]).toEqual([was.layers, was.armed, [], was.setup.devices, was.setup.loads]);
    const heard = (l: typeof lib, s: typeof night) => overPlay(play(l), s.setup.changes ?? [], 'plays/night').voicings[0]!.knobs;
    expect(heard(lib, night)).toEqual({ cutoff: 0.9 });
    expect(heard(before, was)).toEqual({ cutoff: 0.9 });
  });

  it('reads a play that sets values besides: armed by a setup, and laid under it', () => {
    const both = readLibrary({ ...text, 'plays/night.md': text['plays/night.md']!.replace('parts:', 'set:\n  "[[devices/ct]].synth1.macro1.position": 12\nparts:') });
    const s = foldSetup(both.pages.get('setups/night') as SetupPage, (n) => both.pages.get(n));
    expect(s.armed).toEqual(['plays/night']);
    expect(s.setup.changes).toContainEqual({ page: 'devices/ct', path: 'synth1.macro1.position', value: 12 });
  });
});
