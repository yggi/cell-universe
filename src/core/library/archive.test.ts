import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { writeZip } from '../zip';
import { isArchivePath, takeArchive, writeArchive } from './archive';

const inflate = async (b: Uint8Array) => new Uint8Array(inflateRawSync(b));
const deflate = async (b: Uint8Array) => new Uint8Array(deflateRawSync(b));
const enc = (s: string) => new TextEncoder().encode(s);
const FRESH = '---\nformat: cell-universe/5\n---\n\nA cell-universe library.\n';

describe('a library as one archive, taken in at another address (cell-universe#104)', () => {
  const library = [
    { path: 'universe.md', data: '---\nformat: cell-universe/5\n---\n\nMine.\n' },
    { path: 'recordings/kick.md', data: '---\nkind: recording\n---\n' },
    { path: 'recordings/kick.wav', data: new Uint8Array([1, 2, 3]) },
    { path: '.peaks/kick.json', data: '[]' },
  ];

  it('writes the library’s files, no dot folder, and takes them into a fresh library whole', async () => {
    const a = await writeArchive(library, deflate);
    if ('problem' in a) throw new Error(a.problem);
    const home = new Map([['universe.md', enc(FRESH)]]);
    const t = await takeArchive(
      a.bytes,
      inflate,
      async (p) => home.get(p) ?? null,
      (b) => new TextDecoder().decode(b) === FRESH,
    );
    if ('problem' in t) throw new Error(t.problem);
    expect(t.write.map((f) => f.path)).toEqual(['recordings/kick.md', 'recordings/kick.wav', 'universe.md']);
    expect([t.same, t.differ, t.skipped]).toEqual([[], [], []]);
  });

  it('leaves what the library has, naming what differs, and passes over a path that isn’t a library’s', async () => {
    const zip = await writeZip(
      [
        { name: 'universe.md', data: enc('---\nformat: cell-universe/5\n---\n\nTheirs.\n') },
        { name: 'recordings/kick.md', data: enc('---\nkind: recording\n---\n') },
        { name: 'notes/plan.md', data: enc('A plan.\n') },
        { name: '../escape.md', data: enc('no') },
      ],
      deflate,
    );
    const home = new Map(library.map((f) => [f.path, typeof f.data === 'string' ? enc(f.data) : f.data]));
    const t = await takeArchive(
      zip,
      inflate,
      async (p) => home.get(p) ?? null,
      () => false,
    );
    if ('problem' in t) throw new Error(t.problem);
    expect([t.write.map((f) => f.path), t.same, t.differ, t.skipped]).toEqual([['notes/plan.md'], ['recordings/kick.md'], ['universe.md'], ['../escape.md']]);
  });

  it('refuses an archive with no library page, and a library over the bound', async () => {
    const zip = await writeZip([{ name: 'a.md', data: enc('x') }], deflate);
    expect(
      await takeArchive(
        zip,
        inflate,
        async () => null,
        () => true,
      ),
    ).toEqual({ problem: expect.stringContaining('universe.md') });
    expect(await writeArchive([{ path: 'a.md', data: 'x' }], deflate)).toEqual({ problem: expect.stringContaining('universe.md') });
    expect(
      await writeArchive(
        [
          { path: 'universe.md', data: 'u' },
          { path: 'big.wav', data: new Uint8Array(2048) },
        ],
        deflate,
        1024,
      ),
    ).toEqual({
      problem: expect.stringContaining('over an archive'),
    });
    expect([isArchivePath('a/b.md'), isArchivePath('.sync/x'), isArchivePath('a/../b'), isArchivePath('/abs'), isArchivePath('dir/')]).toEqual([true, false, false, false, false]);
  });
});
