import { describe, expect, it } from 'vitest';
import { FORMAT, migrateLibrary, readEntry, readLibrary, type RepositoryPage } from '../format/library';
import { ADAPTERS, FOLDER, mayWrite, mirrorPageOf, repositoryPage } from './repository';

const root = `---\nformat: ${FORMAT}\n---\n`;

describe('a repository page', () => {
  it('is read with its adapter, address, mode, access, editable paths and scope, a remote read by default', () => {
    const r = readEntry(
      'repositories/cells',
      '---\nkind: repository\ntitle: cells\nadapter: cells\naddress: "github:yggi/cells#v0.35.1"\neditable: [pieces/]\nscope: cells/\n---\n',
    );
    expect(r).toEqual({
      page: expect.objectContaining({
        kind: 'repository',
        adapter: 'cells',
        address: 'github:yggi/cells#v0.35.1',
        mode: 'remote',
        access: 'read',
        editable: ['pieces/'],
        scope: 'cells/',
      }),
    });
  });

  it('names a mode, an access or a path it doesn’t know, and an adapter it lacks, by line', () => {
    const r = readEntry('repositories/x', '---\nkind: repository\nmode: mirror\naccess: all\neditable: [../up]\n---\n');
    expect('problems' in r && r.problems.map((p) => [p.line, p.message.split(':')[0]])).toEqual([
      [1, 'a repository page needs `adapter'],
      [3, '`mode` is "mirror"'],
      [4, '`access` is "all"'],
      [5, '"../up" is not a path inside the library or the repository'],
    ]);
  });

  it('reads the kinds it lists, absent when it says none, and names a kind the format lacks (decision 044)', () => {
    const at = (lists: string) => readEntry('repositories/cells', `---\nkind: repository\nadapter: cells\n${lists}---\n`);
    expect((at('') as { page: RepositoryPage }).page.lists).toBeUndefined();
    expect((at('lists: []\n') as { page: RepositoryPage }).page.lists).toEqual([]);
    expect((at('lists: [instrument, score]\n') as { page: RepositoryPage }).page.lists).toEqual(['instrument', 'score']);
    expect(at('lists: [sample]\n')).toEqual({ problems: [expect.objectContaining({ line: 4, message: expect.stringContaining('`lists` names "sample"') })] });
  });

  it('refuses a key that looks like a credential, which is kept in the browser', () => {
    for (const key of ['token', 'apiKey', 'api_key', 'Password', 'secret'])
      expect(readEntry('repositories/sb', `---\nkind: repository\nadapter: silverbullet\n${key}: abc\n---\n`)).toEqual({
        problems: [expect.objectContaining({ line: 4, message: expect.stringContaining('looks like a credential') })],
      });
  });

  it('is a kind of version 3 only: a library of version 2 is told to upgrade', () => {
    const r = readEntry('repositories/f', '---\nkind: repository\nadapter: folder\n---\n', 'cell-universe/2');
    expect('problems' in r && r.problems[0]!.message).toMatch(/kind of cell-universe\/3; this library is in cell-universe\/2/);
  });

  it('is written by the app with no credential and read back as written', () => {
    for (const a of ADAPTERS) {
      const { name, text } = repositoryPage(
        { title: 'Studio Folder', adapter: a.id, address: 'Studio', mode: a.modes[0]!, access: 'write', added: '2026-12-06T10:00:00Z' },
        (n) => n === 'repositories/studio-folder',
      );
      expect(name).toBe('repositories/studio-folder-2');
      const read = readEntry(name, text);
      if (!('page' in read)) throw new Error(read.problems.map((p) => p.message).join('; '));
      expect(read.page).toMatchObject({ kind: 'repository', title: 'Studio Folder', adapter: a.id, address: 'Studio', mode: a.modes[0], access: 'write' });
      expect(text).not.toMatch(/^(token|password|secret|key|api_?key)\s*:/im);
    }
  });
});

describe('the format’s later versions', () => {
  it('comes from version 2 by its library page’s format alone', () => {
    const v2 = { 'universe.md': '---\nformat: cell-universe/2\ntitle: Studio\n---\n', 'crates/a.md': '---\nkind: crate\nmembers: []\n---\n' };
    expect(migrateLibrary(v2)).toEqual([{ path: 'universe.md', data: '---\nformat: cell-universe/13\ntitle: Studio\n---\n' }]);
    expect(readLibrary(v2).format).toBe('cell-universe/2');
    expect(migrateLibrary({ ...v2, 'universe.md': root })).toEqual([]);
  });

  it('comes from version 4 by its library page’s format alone, a setup read in either', () => {
    const v4 = { 'universe.md': '---\nformat: cell-universe/4\n---\n', 'setups/desk.md': '---\nkind: setup\n---\n' };
    expect(migrateLibrary(v4)).toEqual([{ path: 'universe.md', data: '---\nformat: cell-universe/13\n---\n' }]);
    expect(readLibrary(v4).problems).toEqual([]);
  });

  it('comes from version 1 in one pass, every page as before', () => {
    const files = migrateLibrary({ 'universe.md': '---\nformat: cell-universe/1\nname: Old\n---\n', 's.md': '---\nkind: sample\n---\n' });
    expect(files.find((f) => f.path === 'universe.md')?.data).toBe('---\nformat: cell-universe/13\ntitle: Old\n---\n');
    expect(files.find((f) => f.path === 's.md')?.data).toBe('---\nkind: recording\n---\n');
  });
});

describe('the mirror’s page', () => {
  const lib = readLibrary({
    'universe.md': root,
    'repositories/studio.md': '---\nkind: repository\nadapter: folder\naddress: Studio\nmode: sync\naccess: write\n---\n',
    'repositories/cells.md': '---\nkind: repository\nadapter: cells\n---\n',
  });

  it('is the folder repository synced both ways at the folder’s name', () => {
    expect(lib.problems).toEqual([]);
    expect(mirrorPageOf(lib.pages.values(), 'Studio')?.name).toBe('repositories/studio');
    expect(mirrorPageOf(lib.pages.values(), 'Elsewhere')).toBeUndefined();
  });
});

describe('a page’s permission', () => {
  const repo = (access: 'read' | 'write', editable: string[] = []): Pick<RepositoryPage, 'access' | 'editable'> => ({ access, editable });

  it('is the least of the adapter’s, the grant and what the page is', () => {
    expect(mayWrite(repo('write'), 'a/b', FOLDER)).toBe(true);
    expect(mayWrite(repo('read'), 'a/b', FOLDER)).toBe(false); // the grant
    expect(mayWrite(repo('write'), 'a/b', { writes: false })).toBe(false); // the adapter
    expect(mayWrite(repo('write'), 'a/b', undefined)).toBe(false); // an adapter this app lacks
    expect(mayWrite(repo('write'), 'a/b', FOLDER, { perm: 'ro' })).toBe(false); // the store's word on the page
    expect(mayWrite(repo('write'), 'a/b', FOLDER, { made: true })).toBe(false); // a page the adapter made
  });

  it('is write under an editable path only, where the repository names any', () => {
    const r = repo('write', ['pieces/', 'mine']);
    expect(mayWrite(r, 'pieces/tune', FOLDER)).toBe(true);
    expect(mayWrite(r, 'mine/x', FOLDER)).toBe(true);
    expect(mayWrite(r, 'mine', FOLDER)).toBe(true);
    expect(mayWrite(r, 'mineral/x', FOLDER)).toBe(false);
    expect(mayWrite(r, 'fragments/bass/x', FOLDER)).toBe(false);
  });
});
