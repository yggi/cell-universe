import { describe, expect, it } from 'vitest';
import { FORMAT, readLibrary, type LibraryPage } from '../format/library';
import { bodyParts, groupsOf, parseQuery, queriesIn, runQuery, withQuery, type Fields, type Query } from './query';

const lib = readLibrary({
  'universe.md': `---\nformat: ${FORMAT}\n---\n`,
  's/kick.md': '---\nkind: recording\ntitle: Kick\ntags: [drums, low]\nrate: 48000\nframes: 19200\nbpm: 120\n---\n',
  's/hat.md': '---\nkind: recording\ntitle: Hat\ntags: [drums]\nrate: 44100\nframes: 4410\n---\n',
  's/pad.md': '---\nkind: recording\ntitle: Pad Wash\ntags: [pads]\nrate: 48000\nframes: 480000\n---\n',
  'crates/fav.md': '---\nkind: crate\ntitle: Fav\ntags: [drums]\nmembers: ["[[s/kick]]"]\n---\n',
  'notes/n.md': '---\ntitle: Notes\n---\n',
});
const all = [...lib.pages.values()];
const fields: Fields = { length: (p) => (p.kind === 'recording' && p.frames && p.rate ? p.frames / p.rate : undefined), folder: (p) => p.name.split('/').slice(0, -1).join('/') };
const run = (text: string) => {
  const q = parseQuery(text);
  if ('problem' in q) throw new Error(q.problem);
  return runQuery(all, q, fields).map((p: LibraryPage) => p.title);
};
const parsed = (text: string) => parseQuery(text) as Query;

describe('queries over the pages', () => {
  it('reads a source: every page, or a kind singular or plural', () => {
    expect(run('page')).toEqual(['Fav', 'Hat', 'Kick', 'Notes', 'Pad Wash']);
    expect(run('recordings')).toEqual(['Hat', 'Kick', 'Pad Wash']);
    expect(run('crate')).toEqual(['Fav']);
    expect(run('notes')).toEqual(['Notes']);
    expect(parsed('setups').kinds).toEqual(['setup']);
  });

  it('reads an unquoted date as text', () => {
    expect(parsed('page where added > 2026-01-01').where).toEqual([[{ field: 'added', op: '>', value: '2026-01-01' }]]);
  });

  it('tests a list by what it holds, a number by its size, text by its words', () => {
    expect(run('page where tags has drums')).toEqual(['Fav', 'Hat', 'Kick']);
    expect(run('recordings where tags = "drums" and length < 0.3')).toEqual(['Hat']);
    expect(run('recordings where rate >= 48000 order by length desc')).toEqual(['Pad Wash', 'Kick']);
    expect(run("page where title ~ 'wash'")).toEqual(['Pad Wash']);
    expect(run('recordings where not tags has drums')).toEqual(['Pad Wash']);
  });

  it('reads the frontmatter, the caller fields and a bare field as there or not', () => {
    expect(run('recordings where bpm')).toEqual(['Kick']);
    expect(run('page where folder = s and bpm = 120')).toEqual(['Kick']);
    expect(run('page where members has [[s/kick]]')).toEqual(['Fav']);
  });

  it('binds and tighter than or, and keeps order and limit', () => {
    expect(run('page where kind = crate or tags has low and rate = 48000')).toEqual(['Fav', 'Kick']);
    expect(run('recordings order by rate, title desc limit 2')).toEqual(['Hat', 'Pad Wash']);
  });

  it('keeps the fields to show', () => {
    expect(parsed('recordings select title, length, rate').select).toEqual(['title', 'length', 'rate']);
  });

  it('says what is wrong in words', () => {
    expect(parseQuery('songs')).toEqual({ problem: expect.stringContaining('No kind “songs”') });
    expect(parseQuery('page where')).toEqual({ problem: 'A field to test at the end' });
    expect(parseQuery('page where length <')).toEqual({ problem: 'A value after < at the end' });
    expect(parseQuery('page limit two')).toEqual({ problem: 'A whole number after limit, not “two”' });
    expect(parseQuery('page sorted')).toEqual({ problem: 'where, order by, group by, limit or select, not “sorted”' });
  });

  it("finds a page body's query blocks", () => {
    expect(queriesIn('Intro\n\n```query\nrecordings where tags has drums\n```\n\ntext\n```query\npage limit 1\n```\n')).toEqual([
      'recordings where tags has drums',
      'page limit 1',
    ]);
  });

  it('cuts a body at its query blocks', () => {
    expect(bodyParts('Intro\n\n```query\nrecordings\n```\n\nOutro\n```query\ncrates\n```\n')).toEqual([
      { prose: 'Intro' },
      { query: 'recordings' },
      { prose: 'Outro' },
      { query: 'crates' },
    ]);
    expect(bodyParts('Just prose')).toEqual([{ prose: 'Just prose' }]);
  });
});

describe('a query from a folder or a repository (decision 040)', () => {
  const at = (name: string, tags: string[]) => ({ ...all[4]!, name, title: name.split('/').pop()!, tags });
  const there = [at('repositories/cells/fragments/bass/root', ['bass']), at('repositories/cells/fragments/meters/four', ['meter']), at('repositories/cellsy/x', ['bass'])];
  const from = (text: string) => runQuery([...all, ...there], parsed(text), fields).map((p) => p.title);

  it('reads only the pages under it', () => {
    expect(from('from repositories/cells where tags = bass')).toEqual(['root']);
    expect(from('repositories/cells')).toEqual(['four', 'root']);
    expect(from('page from [[repositories/cells]] where tags = meter')).toEqual(['four']);
    expect(parsed('recordings from repositories/cells/')).toMatchObject({ kinds: ['recording'], from: 'repositories/cells' });
  });

  it('names what is missing after from', () => {
    expect(parseQuery('scores from')).toEqual({ problem: 'A folder or a repository after from at the end' });
  });
});

describe('a query grouped by a field (decision 043)', () => {
  it('reads the field to group by, before a limit', () => {
    expect(parsed('recordings where tags has drums group by folder limit 5')).toMatchObject({ kinds: ['recording'], group: 'folder', limit: 5 });
    expect(parseQuery('recordings group folder')).toEqual({ problem: '“group by”, not “folder”' });
  });

  it('groups the pages by their value as a person reads it, each group in the query’s order, a page with none last', () => {
    const q = parsed('page order by title group by kind');
    const groups = groupsOf(runQuery(all, q, fields), q.group!, fields);
    expect(groups.map((g) => [g.key, g.pages.map((p) => p.title)])).toEqual([
      ['crate', ['Fav']],
      ['prose', ['Notes']],
      ['recording', ['Hat', 'Kick', 'Pad Wash']],
    ]);
    expect(groupsOf(all, 'bpm', fields).map((g) => [g.key, g.pages.length])).toEqual([
      ['120', 1],
      ['', 4],
    ]);
  });
});

describe('a query block changed', () => {
  const page = '---\ntitle: Scores\n---\n\nWhat it shows.\n\n```query\nscores\n```\n\n```query\nrecordings\n```\n';
  it('replaces the block asked for, and only its text', () => {
    expect(withQuery(page, 1, 'recordings where listed group by folder ')).toEqual({
      text: page.replace('```query\nrecordings\n```', '```query\nrecordings where listed group by folder\n```'),
    });
  });
  it('refuses a query that doesn’t read, or a block the page lacks', () => {
    expect(withQuery(page, 0, 'scores sorted')).toHaveProperty('problem');
    expect(withQuery(page, 2, 'scores')).toEqual({ problem: 'it has no query block 3' });
  });
});

describe('wiki links as SilverBullet writes them', () => {
  it('names the page before a heading, a position or a label, and the label after a bar', async () => {
    const { wikiLinks, wikiTarget } = await import('../format/library');
    expect(wikiTarget('drums#kick|Kick')).toEqual({ page: 'drums', label: 'Kick' });
    expect(wikiLinks('See [[a/b@12]], [[c|C]] and [[ ]].')).toEqual([{ page: 'a/b' }, { page: 'c', label: 'C' }]);
  });
});
