import { describe, expect, it } from 'vitest';
import { readEntry } from '../format/library';
import { cellsAddress, cellsPages, CELLS_PIN, CELLS_TAG, freshId, homeOf, tagOf, treePaths } from './cells';

const files = [
  { path: 'fragments/bass/01-root.md', text: '---\nid: root\n---\n\n```cells\n&bassline 0\n```\n' },
  { path: 'fragments/instruments/organ.md', text: '---\nid: organ\n---\n\n```cells\n&organ s=sine\n```\n' },
  { path: 'examples/song.md', text: '---\ntitle: Song\n---\n\n```cells\n&a 0\n```\n' },
  { path: 'README.md', text: '# not a page of cells’' },
];
const parts = [{ id: 'song/a', path: 'examples/song', text: '&a 0' }];

describe('the cells adapter', () => {
  const pages = cellsPages('repositories/cells', files, parts, (f) => ({ bass: 'bass', instruments: 'instrument' })[f]);
  const named = (n: string) => pages.find((p) => p.name === `repositories/cells/${n}`)!;

  it('makes a page of each example and fragment, by its path, the folder’s facet a tag', () => {
    expect(pages.map((p) => p.name).sort()).toEqual(
      ['banks/song', 'examples', 'examples/song', 'examples/song/a', 'fragments/bass', 'fragments/bass/01-root', 'fragments/instruments', 'fragments/instruments/organ'].map(
        (n) => `repositories/cells/${n}`,
      ),
    );
    expect(named('fragments/bass/01-root')).toMatchObject({ tags: ['bass'] });
    expect(named('fragments/instruments/organ')).toMatchObject({ kind: 'instrument' });
  });

  it('makes a crate of each folder and a bundle of a document’s parts, all read as the library reads a page', () => {
    for (const p of pages) expect(readEntry(p.name, p.text)).toHaveProperty('page');
    expect(readEntry('c', named('fragments/bass').text)).toMatchObject({ page: { kind: 'crate', members: ['repositories/cells/fragments/bass/01-root'] } });
    expect(readEntry('b', named('banks/song').text)).toMatchObject({ page: { kind: 'bundle', slots: { parts: ['repositories/cells/examples/song/a'] } } });
    expect(named('banks/song').made && named('fragments/bass').made && !named('examples/song').made).toBe(true);
  });

  it('reads an address by its tag, the pinned one where none is given', () => {
    expect(tagOf(cellsAddress('v0.33.0'))).toBe('v0.33.0');
    expect(tagOf(undefined)).toBe(CELLS_TAG);
    expect(tagOf('https://example.com')).toBeUndefined();
  });

  it('puts a page made the person’s under cells/, a fragment under its folder, with a fresh id', () => {
    expect(homeOf('repositories/cells', 'repositories/cells/fragments/bass/01-root')).toBe('cells/bass/01-root');
    expect(homeOf('repositories/cells', 'repositories/cells/examples/song')).toBe('cells/song');
    expect(freshId('root', (id) => id === 'root_mine')).toBe('root_mine2');
    expect(freshId('song/a', () => false)).toBe('song_a_mine');
  });

  it('lists another tag’s pages from GitHub’s git tree', () => {
    const tree = {
      tree: [
        { path: 'examples/a.md', type: 'blob' },
        { path: 'examples', type: 'tree' },
        { path: 'fragments/bass/x.md', type: 'blob' },
        { path: 'src/a.ts', type: 'blob' },
        { path: 'fragments/x.md', type: 'blob' },
      ],
    };
    expect(treePaths(tree)).toEqual(['examples/a.md', 'fragments/bass/x.md']);
    expect(treePaths(null)).toEqual([]);
  });
});

describe('the pin', () => {
  it('is what package.json installs: the tag, or a commit past it', async () => {
    const { readFileSync } = await import('node:fs');
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect({ ...pkg.dependencies, ...pkg.devDependencies }['@yggi/cells']).toBe(`github:yggi/cells#${CELLS_PIN}`);
    // (a commit's seed and examples are the tag's: the version it installs is the tag's)
    expect(`v${JSON.parse(readFileSync('node_modules/@yggi/cells/package.json', 'utf8')).version}`).toBe(CELLS_TAG);
  });
});
