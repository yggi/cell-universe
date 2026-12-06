import { describe, expect, it } from 'vitest';
import { FORMAT, readLibrary } from '../core';
import { heldBy, membersOf, ownerOf } from './places';

const lib = readLibrary({
  'universe.md': `---\nformat: ${FORMAT}\n---\n`,
  'devices/ct.md': '---\nkind: device\ntitle: Circuit Tracks\ndriver: circuit-tracks\n---\n',
  'devices/ko.md': '---\nkind: device\ntitle: EP-133\ndriver: ep-133\n---\n',
  'packs/a.md': '---\nkind: bundle\ntitle: Pack A\nlayout: circuit-tracks/pack\nslots:\n  samples: ["[[s/kick]]", null, "[[s/kick]]"]\n---\n',
  'bundles/plain.md': '---\nkind: bundle\ntitle: Plain\nslots:\n  parts: ["[[s/kick]]"]\n---\n',
  'snapshots/old.md': '---\nkind: bundle\ntitle: Old\ndevice: "[[devices/ct]]"\ntaken: 2026-01-01\nslots: {}\n---\n',
  'snapshots/new.md': '---\nkind: bundle\ntitle: New\ndevice: "[[devices/ct]]"\ntaken: 2026-06-01\nslots: {}\n---\n',
  'patches/pad.md': '---\nkind: instrument\ntitle: Pad\nengine: circuit\n---\n',
  'patches/dx.md': '---\nkind: instrument\ntitle: DX\nengine: dx7\n---\n',
  's/kick.md': '---\nkind: recording\ntitle: Kick\n---\n',
  'crates/fav.md': '---\nkind: crate\ntitle: Fav\nmembers: ["[[s/kick]]", "[[packs/a]]", "[[s/kick]]"]\n---\n',
});
const page = (name: string) => lib.pages.get(name)!;
const device = (name: string) => {
  const p = page(name);
  if (p.kind !== 'device') throw new Error(`${name} is no device`);
  return p;
};

describe('where a page belongs', () => {
  it('reads the fixture without problems', () => expect(lib.problems).toEqual([]));

  it('gives a device the bundles laid out for its driver, its snapshots latest first, the instruments of its engines', () => {
    const held = heldBy(device('devices/ct'), lib.pages.values());
    expect(held.bundles.map((b) => b.name)).toEqual(['packs/a']);
    expect(held.snapshots.map((b) => b.name)).toEqual(['snapshots/new', 'snapshots/old']);
    expect(held.instruments.map((b) => b.name)).toEqual(['patches/pad']);
  });

  it('gives another driver none of them', () => {
    const held = heldBy(device('devices/ko'), lib.pages.values());
    expect([held.bundles, held.snapshots, held.instruments]).toEqual([[], [], []]);
  });

  it('puts a snapshot under its device, and nothing else', () => {
    expect(ownerOf(page('snapshots/old'), lib.pages)?.name).toBe('devices/ct');
    expect(ownerOf(page('packs/a'), lib.pages)).toBeUndefined();
  });

  it('lists what a crate or a bundle holds, each once', () => {
    expect(membersOf(page('crates/fav'))).toEqual(['s/kick', 'packs/a']);
    expect(membersOf(page('packs/a'))).toEqual(['s/kick']);
    expect(membersOf(page('s/kick'))).toEqual([]);
  });
});
