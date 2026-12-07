import { describe, expect, it } from 'vitest';
import { FORMAT, readLibrary } from '../format/library';
import { edgesOf, mentionsOf, relationsOf } from './relations';

const lib = readLibrary({
  'universe.md': `---\nformat: ${FORMAT}\n---\n`,
  'devices/ct.md': '---\nkind: device\ntitle: Circuit Tracks\ndriver: circuit-tracks\n---\n',
  'devices/ko.md': '---\nkind: device\ntitle: EP-133\ndriver: ep-133\n---\n',
  'packs/a.md': '---\nkind: bundle\ntitle: Pack A\nlayout: circuit-tracks/pack\nslots:\n  samples: ["[[s/kick]]", null, "[[s/kick]]"]\n---\n',
  'bundles/plain.md': '---\nkind: bundle\ntitle: Plain\nslots:\n  parts: ["[[s/kick]]"]\n---\n',
  'snapshots/old.md': '---\nkind: bundle\ntitle: Old\ndevice: "[[devices/ct]]"\ntaken: 2026-01-01\nslots: {}\n---\n',
  'patches/pad.md': '---\nkind: instrument\ntitle: Pad\nengine: circuit\n---\n',
  'patches/dx.md': '---\nkind: instrument\ntitle: DX\nengine: dx7\n---\n',
  's/kick.md': '---\nkind: recording\ntitle: Kick\n---\n',
  'crates/fav.md': '---\nkind: crate\ntitle: Fav\nmembers: ["[[s/kick]]", "[[packs/a]]"]\n---\n',
  'processors/live.md':
    '---\nkind: processor\ntitle: Live\nengine: perform\nstream: events\nsource: "[[s/kick]]"\nparameters:\n  voices:\n    - part: \"0:0\"\n      to: "devices/ct#synth-2"\n    - part: \"0:0\"\n      to: patches/pad\n    - part: \"0:9\"\n      to: browser\n    - part: \"0:9\"\n      to: "devices/gone#drums"\n---\n',
  'notes/n.md': '---\ntitle: N\n---\nTry [[s/kick]] in [[packs/a|the pack]], not [[nowhere]]; [[s/kick]] again.\n',
});
const rel = relationsOf(lib);
const keyed = (list: readonly { key: string; from: string; to: string }[]) => list.map((e) => `${e.from} ${e.key} ${e.to}`).sort();

describe('the library as relations', () => {
  it('reads the fixture without problems', () => expect(lib.problems).toEqual([]));

  it('keeps every link a page writes, once each', () => {
    expect(keyed(rel.from('crates/fav'))).toEqual(['crates/fav members packs/a', 'crates/fav members s/kick']);
    expect(keyed(rel.from('packs/a').filter((e) => e.key === 'slots'))).toEqual(['packs/a slots s/kick']);
    expect(keyed(rel.from('snapshots/old'))).toEqual(['snapshots/old device devices/ct']);
  });

  it("reads a body's wiki links as mentions, of pages there are", () => {
    expect(mentionsOf(lib.pages.get('notes/n')!)).toEqual(['s/kick', 'packs/a', 'nowhere']);
    expect(keyed(rel.from('notes/n'))).toEqual(['notes/n mentions packs/a', 'notes/n mentions s/kick']);
  });

  it('derives what is for a device: the bundles laid out for its driver, the instruments of its engines', () => {
    const toCt = rel.to('devices/ct');
    expect(keyed(toCt.filter((e) => e.key !== 'voices'))).toEqual(['packs/a for devices/ct', 'patches/pad for devices/ct', 'snapshots/old device devices/ct']);
    expect(toCt.filter((e) => e.key === 'for').every((e) => e.derived)).toBe(true);
    expect(rel.to('devices/ko')).toEqual([]);
  });

  it("derives what a kept performance plays on from its voices: a device's voice its device, an instrument its page", () => {
    expect(keyed(rel.from('processors/live').filter((e) => e.key === 'voices'))).toEqual(['processors/live voices devices/ct', 'processors/live voices patches/pad']);
    expect(rel.to('devices/ct').some((e) => e.from === 'processors/live' && e.derived)).toBe(true);
  });

  it('asks the same of the whole list as of the index', () => {
    expect(keyed(edgesOf(lib))).toEqual(keyed(rel.edges));
  });
});
