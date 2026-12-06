import { describe, expect, it } from 'vitest';
import { adapterOf } from './repository';
import { isSpacePage, LOCAL_SPACE, SILVERBULLET, spacePages, spaceUrl, type SpaceFile } from './silverbullet';

const file = (name: string, perm: 'ro' | 'rw' = 'rw'): SpaceFile => ({ name, lastModified: 1, perm });

describe('a SilverBullet space', () => {
  it('is an adapter of the app, remote and read-only for now, its pages in the lists', () => {
    expect(adapterOf('silverbullet')).toBe(SILVERBULLET);
    expect(SILVERBULLET).toMatchObject({ modes: ['remote'], writes: false });
    expect(SILVERBULLET.lists).toContain('recording');
  });

  it('is named by its address on this origin or another, as a URL to its root', () => {
    expect(spaceUrl(LOCAL_SPACE, 'http://localhost:8133')).toBe('http://localhost:8133/sb');
    expect(spaceUrl('https://music.example.com/sb/', 'http://localhost:8133')).toBe('https://music.example.com/sb');
    expect(spaceUrl('/', 'https://box.tail1234.ts.net')).toBe('https://box.tail1234.ts.net');
    expect(spaceUrl('', 'http://localhost')).toHaveProperty('problem');
    expect(spaceUrl('ftp://x/sb', 'http://localhost')).toHaveProperty('problem');
    expect(spaceUrl('/sb?x=1', 'http://localhost')).toHaveProperty('problem');
    expect(spaceUrl('box/sb', 'http://localhost')).toHaveProperty('problem');
  });

  it('names a crate’s members and a bundle’s slots under the repository’s page, as a space’s links name them from its root', () => {
    const got = spacePages('repositories/sb', [
      { path: 'crates/office.md', text: '---\nkind: crate\ntitle: Office\nmembers: ["[[recordings/kick]]"]\n---\n' },
      { path: 'packs/one.md', text: '---\nkind: bundle\ntitle: One\nslots:\n  samples: ["[[recordings/kick]]", null]\n---\n' },
    ]);
    expect(got.problems).toEqual([]);
    const [crate, bundle] = got.pages.map((p) => p.page);
    expect(crate).toMatchObject({ kind: 'crate', members: ['repositories/sb/recordings/kick'] });
    expect(bundle).toMatchObject({ kind: 'bundle', slots: { samples: ['repositories/sb/recordings/kick', null] } });
  });

  it('reads Markdown as pages, not SilverBullet’s Library, dot folders or universe.md', () => {
    const names = ['recordings/kick.md', 'recordings/kick.wav', 'Library/Std/APIs/Command.md', '.git/HEAD', 'a/.hidden/x.md', 'universe.md', 'notes/a.md'];
    expect(
      names
        .map((n) => file(n))
        .filter(isSpacePage)
        .map((f) => f.name),
    ).toEqual(['recordings/kick.md', 'notes/a.md']);
  });

  it('reads each page as the library does, under its repository’s page, and names what it can’t read', () => {
    const got = spacePages('repositories/silverbullet', [
      { path: 'recordings/kick.md', text: '---\nkind: recording\ntitle: Kick\nfile: kick.wav\ntags: [drums]\n---\n\nA kick.\n' },
      { path: 'notes/plain.md', text: 'Just prose, no frontmatter.\n' },
      { path: 'recordings/bad.md', text: '---\nkind: recording\ntitle: Bad\nadded: yesterday\n---\n' },
    ]);
    expect(got.pages.map((p) => [p.page.name, p.page.kind, p.made])).toEqual([
      ['repositories/silverbullet/recordings/kick', 'recording', false],
      ['repositories/silverbullet/notes/plain', 'prose', false],
    ]);
    expect(got.pages[0]!.page.tags).toEqual(['drums']);
    expect(got.problems).toHaveLength(1);
    expect(got.problems[0]).toMatch(/^recordings\/bad\.md: line \d+, /);
  });
});
