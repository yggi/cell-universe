import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { packPages, readPack, writePack } from '../circuit/pack';
import { type LibraryFile } from '../format/names';
import { readPatchSysex } from '../engines/circuit';
import { readEntry, readLibrary, FORMAT, type BundlePage } from '../format/library';
import { render, CIRCUIT_TRACKS } from '../audio/render';
import { signal } from '../audio/signals';
import { encodeWav16, readWavInfo } from '../wav';
import { addTo, checkComposition, compositionOf, compositionPage, firstEmpty, newComposition, place, slotOf, swap, usages } from './compose';
import { samplePages } from './samples';

const inflate = async (b: Uint8Array) => new Uint8Array(inflateRawSync(b));
const deflate = async (b: Uint8Array) => new Uint8Array(deflateRawSync(b));
const sha256 = async (b: Uint8Array) => Buffer.from(await crypto.subtle.digest('SHA-256', b as BufferSource)).toString('hex');
const FIXTURE = new Uint8Array(readFileSync(join(import.meta.dirname, '../../../fixtures/circuit/tiny.circuittrackspack')));

/** A library of two packs (the fixture added twice, as `a` and `b`) and an EP-133 sample at 46,875 Hz. */
async function twoPacks() {
  const pack = await readPack(FIXTURE, inflate);
  if ('problems' in pack) throw new Error(pack.problems.join('; '));
  const ep = await samplePages(
    { name: 'EP Snare.wav', bytes: encodeWav16(signal({ shape: 'sine', hz: 200, amplitude: 0.5, rate: 46875, frames: 4688 }), 46875).bytes },
    { dir: 'recordings/ep-133', sha256, tags: ['ep-133'], taken: () => false },
  );
  if ('problem' in ep) throw new Error(ep.problem);
  const files: LibraryFile[] = [...(await packPages(pack, { slug: 'a', sha256 })), ...(await packPages(pack, { slug: 'b', sha256 })), ...ep.files];
  const bytes = new Map(files.map((f) => [f.path, f.data]));
  const texts = Object.fromEntries(files.filter((f) => typeof f.data === 'string').map((f) => [f.path, f.data as string]));
  const read = (more: Record<string, string> = {}) =>
    readLibrary(
      { 'universe.md': `---\nformat: ${FORMAT}\n---\n`, ...texts, ...more },
      files.filter((f) => typeof f.data !== 'string').map((f) => f.path),
    );
  return { read, bytes };
}

describe('a composition', () => {
  it('places, swaps and finds the first empty slot', () => {
    let c = newComposition('Mine');
    expect(c.slots.samples.length).toBe(64);
    expect(c.slots.patches.length).toBe(128);
    c = place(c, 'samples', 0, 'recordings/a/00-fixture-kick');
    expect(firstEmpty(c, 'samples')).toBe(1);
    c = swap(c, 'samples', 0, 5);
    expect(c.slots.samples.slice(0, 6)).toEqual([null, null, null, null, null, 'recordings/a/00-fixture-kick']);
    expect(() => place(c, 'patches', 128, null)).toThrow('128');
  });

  it('takes pages each into the next empty slot of its kind, leaving out what fits nowhere or is in it already', async () => {
    const { read } = await twoPacks();
    const library = read();
    const pages = ['recordings/a/00-fixture-kick', 'instruments/a/000-fixture-bass', 'packs/a', 'recordings/b/02-fixture-hat', 'recordings/a/00-fixture-kick'].map((n) =>
      library.pages.get(n)!,
    );
    expect(slotOf(pages[0])).toBe('samples');
    expect(slotOf(pages[1])).toBe('patches');
    expect(slotOf(pages[2])).toBeUndefined();
    const start = place(newComposition('Kit'), 'samples', 0, 'recordings/ep-133/ep-snare');
    const { composition, placed, left } = addTo(start, pages);
    expect([placed, left]).toEqual([3, 2]);
    expect(composition.slots.samples.slice(0, 4)).toEqual(['recordings/ep-133/ep-snare', 'recordings/a/00-fixture-kick', 'recordings/b/02-fixture-hat', null]);
    expect(composition.slots.patches[0]).toBe('instruments/a/000-fixture-bass');
  });

  it('of an EP-133 sample and two packs is saved as a set, rendered, built and read back with no problem', async () => {
    const { read, bytes } = await twoPacks();
    let c = newComposition('Field Kit');
    c = place(c, 'samples', 0, 'recordings/ep-133/ep-snare');
    c = place(c, 'samples', 1, 'recordings/a/00-fixture-kick');
    c = place(c, 'samples', 2, 'recordings/b/02-fixture-hat');
    c = place(c, 'patches', 0, 'instruments/b/005-fixture-pad');
    c = place(c, 'patches', 1, 'instruments/a/000-fixture-bass');
    const page = compositionPage(c, { added: '2026-12-05T14:00:00Z' });
    expect(page.path).toBe('packs/field-kit.md');
    const library = read({ [page.path]: page.data as string });
    expect(library.problems).toEqual([]);
    const set = library.pages.get('packs/field-kit') as BundlePage;
    expect(set.slots.samples).toEqual(['recordings/ep-133/ep-snare', 'recordings/a/00-fixture-kick', 'recordings/b/02-fixture-hat']);
    expect(checkComposition(library, compositionOf(set))).toMatchObject({ problems: [], warnings: [] });
    expect(usages(library).get('instruments/b/005-fixture-pad')).toEqual(['packs/b', 'packs/field-kit']);

    const sample = (name: string) => {
      const p = library.pages.get(name);
      if (p?.kind !== 'recording' || !p.attachment) throw new Error(name);
      const r = render(bytes.get(`${name.slice(0, name.lastIndexOf('/') + 1)}${p.attachment}`) as Uint8Array, p.recipe, CIRCUIT_TRACKS);
      if ('problem' in r) throw new Error(r.problem);
      return { name: p.title, wav: r.wav };
    };
    const patch = (name: string) => {
      const p = library.pages.get(name);
      const r = readPatchSysex(bytes.get(`${name}.syx`) as Uint8Array);
      if (p?.kind !== 'instrument' || 'problem' in r) throw new Error(name);
      return r.body;
    };
    const built = await writePack(
      { name: set.title, color: 'blue', samples: set.slots.samples!.map((n) => (n ? sample(n) : null)), patches: set.slots.patches!.map((n) => (n ? patch(n) : null)) },
      deflate,
    );
    if ('problems' in built) throw new Error(built.problems.join('; '));
    const again = await readPack(built.bytes, inflate);
    if ('problems' in again) throw new Error(again.problems.join('; '));
    expect(again.warnings).toEqual([]);
    expect(again.samples.slice(0, 3).map((s) => s?.name)).toEqual(['EP Snare', 'Fixture Kick', 'Fixture Hat']);
    expect(readWavInfo(again.samples[0]!.wav)).toMatchObject({ rate: 48000, channels: 1, bits: 16, frames: 4801 });
    expect(again.patches.slice(0, 2).map((p) => p?.name)).toEqual(['Fixture Pad', 'Fixture Bass']);
  });

  it("warns when a project's pack slots hold something else, and refuses a page of the wrong kind", async () => {
    const { read } = await twoPacks();
    const library = read();
    let c = compositionOf(library.pages.get('packs/a') as BundlePage);
    expect(checkComposition(library, c)).toMatchObject({ problems: [], warnings: [] });
    c = { ...c, bundle: undefined };
    c = swap(c, 'samples', 0, 3);
    c = place(c, 'patches', 5, null);
    c = place(c, 'patches', 6, 'recordings/a/02-fixture-hat');
    const check = checkComposition(library, c);
    expect(check.problems).toEqual(['patches slot 6: recordings/a/02-fixture-hat is not a Circuit Tracks instrument']);
    expect(check.warnings).toEqual(['project 1 "Fixture Song" came from Fixture Pack: it plays by slot, and sample 0, patch 5 hold something else here']);
  });

  it('saves over the set it was opened from, keeping its other keys and body', async () => {
    const { read } = await twoPacks();
    const set = read().pages.get('packs/a') as BundlePage;
    const page = compositionPage(place(compositionOf(set), 'samples', 0, null), { previous: set });
    expect(page.path).toBe('packs/a.md');
    const again = readEntry('packs/a', page.data as string);
    expect(again).toMatchObject({ page: { title: 'Fixture Pack', body: set.body, meta: { color: 'orange' } } });
    expect('page' in again && (again.page as BundlePage).slots.samples).toEqual([null, null, 'recordings/a/02-fixture-hat']);
  });
});
