import { describe, expect, it } from 'vitest';
import { readLibrary } from '../format/library';
import { adding, membersOf, newCrate, removing, withMembers } from './crates';

const CRATE = '---\nkind: crate\ntitle: Kicks\ntags: [drums]\nmembers: ["[[recordings/a]]", "[[recordings/b]]"]\n---\n\nThe heavy ones.\n';

describe('a crate', () => {
  it('reads its members as page names', () => {
    expect(membersOf(CRATE)).toEqual(['recordings/a', 'recordings/b']);
  });

  it('is rewritten with its members, keeping its other keys and its prose', () => {
    const r = withMembers(CRATE, adding(membersOf(CRATE), 'recordings/c'));
    if ('problem' in r) throw new Error(r.problem);
    const read = readLibrary({ 'crates/kicks.md': r.text }).pages.get('crates/kicks');
    expect(read).toMatchObject({ kind: 'crate', title: 'Kicks', tags: ['drums'], members: ['recordings/a', 'recordings/b', 'recordings/c'] });
    expect(r.text).toContain('The heavy ones.');
  });

  it('adds a page once, and removes it', () => {
    expect(adding(['a', 'b'], 'a')).toEqual(['a', 'b']);
    expect(removing(['a', 'b', 'a'], 'a')).toEqual(['b']);
  });

  it('is made new at a name the library does not hold', () => {
    const f = newCrate('Kicks', ['recordings/a'], (n) => n === 'crates/kicks', '2026-12-05');
    expect(f.path).toBe('crates/kicks-2.md');
    expect(readLibrary({ [f.path]: f.data as string }).pages.get('crates/kicks-2')).toMatchObject({
      kind: 'crate',
      title: 'Kicks',
      members: ['recordings/a'],
      added: '2026-12-05',
    });
  });
});
