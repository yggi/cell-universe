import { describe, expect, it } from 'vitest';
import { readLibrary } from '../format/library';
import { copyOf, deletionOf, filesOf, newNote, normalTag, normalTags, outline, referencesTo, tagCounts, withKey, withTags, withTitle } from './pages';
import { freeName } from '../format/names';

const PAGE = `---
kind: recording
title: Kick
tags:
  - drums
  - one-shot
format: wav
attachment: kick.wav
hash: sha256:0000000000000000000000000000000000000000000000000000000000000000
---

A kick.
`;
const ok = (r: { text: string } | { problem: string }) => {
  if ('problem' in r) throw new Error(r.problem);
  return r.text;
};

describe('a page’s keys set in place (decision 023)', () => {
  it('replaces a list’s whole block and leaves every other line as it was', () => {
    expect(ok(withTags(PAGE, ['Drums', 'Low End', 'drums']))).toBe(PAGE.replace('tags:\n  - drums\n  - one-shot', 'tags: [drums, low-end]'));
  });

  it('writes no tags as an empty list, and sets a title on its own line', () => {
    expect(ok(withTags(PAGE, []))).toBe(PAGE.replace('tags:\n  - drums\n  - one-shot', 'tags: []'));
    expect(ok(withTitle(PAGE, '  Big kick '))).toBe(PAGE.replace('title: Kick', 'title: Big kick'));
  });

  it('adds a key before the closing line, takes one out, and gives a page without frontmatter one', () => {
    expect(ok(withKey(PAGE, 'added', '2026-12-05'))).toBe(
      PAGE.replace(
        'hash: sha256:0000000000000000000000000000000000000000000000000000000000000000\n',
        'hash: sha256:0000000000000000000000000000000000000000000000000000000000000000\nadded: "2026-12-05"\n',
      ),
    );
    expect(ok(withKey(PAGE, 'format', undefined))).toBe(PAGE.replace('format: wav\n', ''));
    expect(ok(withTitle('Just words.\n', 'Words'))).toBe('---\ntitle: Words\n---\nJust words.\n');
  });

  it('keeps a page written with Windows line endings in them, a list replaced whole', () => {
    const crlf = PAGE.replace(/\n/g, '\r\n');
    expect(ok(withTags(crlf, ['bass']))).toBe(PAGE.replace('tags:\n  - drums\n  - one-shot', 'tags: [bass]').replace(/\n/g, '\r\n'));
    expect(ok(withKey(crlf, 'added', 'x'))).toBe(
      PAGE.replace('format: wav\n', 'format: wav\n')
        .replace(/\n---\n/, '\nadded: x\n---\n')
        .replace(/\n/g, '\r\n'),
    );
  });

  it('refuses a page whose frontmatter can’t be read', () => {
    expect(withTitle('---\ntitle: [\n', 'x')).toHaveProperty('problem');
  });
});

describe('tags', () => {
  it('keeps a tag lower case, its words joined by -, and nothing else', () => {
    expect(['  Low End ', 'Sub.Bass', 'a--b', 'kick!', 'drums/909', 'Ü-ber'].map(normalTag)).toEqual(['low-end', 'sub-bass', 'a-b', 'kick', 'drums/909', 'ü-ber']);
    expect(normalTags(['A', 'a', ' ', 'b'])).toEqual(['a', 'b']);
  });

  it('counts them, the most used first', () => {
    const lib = readLibrary({ 'universe.md': '---\nformat: cell-universe/2\n---\n', 'a.md': '---\ntitle: A\ntags: [x, y]\n---\n', 'b.md': '---\ntitle: B\ntags: [y]\n---\n' });
    expect(tagCounts(lib.pages.values())).toEqual([
      ['y', 2],
      ['x', 1],
    ]);
  });
});

describe('pages made, copied and deleted', () => {
  const lib = readLibrary(
    {
      'universe.md': '---\nformat: cell-universe/2\n---\n',
      'kick.md': PAGE,
      'crates/drums.md': '---\nkind: crate\ntitle: Drums\nmembers:\n  - "[[kick]]"\n---\n',
      'notes/idea.md': '---\ntitle: Idea\n---\n',
    },
    ['kick.wav'],
  );

  it('names a new note after its title, free in the library', () => {
    expect(lib.problems).toEqual([]);
    const taken = (n: string) => lib.pages.has(n);
    expect(newNote('Idea', taken, '2026-12-05')).toEqual({ path: 'notes/idea-2.md', data: '---\ntitle: Idea\ntags: []\nadded: "2026-12-05"\n---\n\n' });
    expect(freeName('kick', taken)).toBe('kick-2');
  });

  it('copies a page without a file beside it, and refuses one with a file', () => {
    const note = lib.pages.get('notes/idea')!;
    expect(copyOf(note, '---\ntitle: Idea\n---\nText\n', (n) => lib.pages.has(n))).toEqual({ path: 'notes/idea-copy.md', data: '---\ntitle: Idea (copy)\n---\nText\n' });
    expect(copyOf(lib.pages.get('kick')!, PAGE, () => false)).toHaveProperty('problem');
  });

  it('says which files a delete takes and what links to the page', () => {
    expect(filesOf(lib.pages.get('kick')!)).toEqual(['kick.md', 'kick.wav']);
    expect(referencesTo(lib, 'kick').map((r) => [r.from.name, r.key])).toEqual([['crates/drums', 'members']]);
  });

  it('says what a crate’s delete leaves: its members stay, nothing links to it', () => {
    const d = deletionOf(lib, [lib.pages.get('crates/drums')!]);
    expect(d.files).toEqual(['crates/drums.md']);
    expect(d.stays.map((s) => [s.page.name, s.key])).toEqual([['kick', 'members']]);
    expect(d.dangling).toEqual([]);
    const both = deletionOf(lib, [lib.pages.get('crates/drums')!, lib.pages.get('kick')!]);
    expect([both.files, both.stays, both.dangling]).toEqual([['crates/drums.md', 'kick.md', 'kick.wav'], [], []]);
  });
});

describe('a recording’s outline for an icon', () => {
  it('takes each column’s loudest sample of either channel, on a square-root scale', () => {
    expect([...outline([new Float32Array([0, 0.25, 0, 0]), new Float32Array([0, 0, -1, 0])], 2)]).toEqual([128, 255]);
    expect([...outline([], 3)]).toEqual([0, 0, 0]);
  });
});
