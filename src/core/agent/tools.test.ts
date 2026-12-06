import { describe, expect, it } from 'vitest';
import { FORMAT, readLibrary } from '../index';
import { checkArgs, MAX_BODY, MAX_ROWS, nearNames, overviewOf, pageAnswer, queryAnswer, said, type Schema } from './tools';

const lib = readLibrary({
  'universe.md': `---\nformat: ${FORMAT}\n---\n`,
  'recordings/kick-01.md': '---\nkind: recording\ntitle: Kick 01\nfile: kick-01.wav\ntags: [drums, kick, industrial]\n---\n\nA hard kick.\n',
  'recordings/hat.md': '---\nkind: recording\ntitle: Hat\nfile: hat.wav\ntags: [drums, hat]\n---\n',
  'crates/office.md': '---\nkind: crate\ntitle: Office chair\nmembers: ["[[recordings/hat]]"]\n---\n',
  'notes/long.md': `---\ntitle: Long\n---\n\n${'x'.repeat(MAX_BODY + 10)}\n`,
});
const pages = [...lib.pages.values()];

describe('the arguments of a call', () => {
  const schema: Schema = {
    type: 'object',
    properties: {
      query: { type: 'string' },
      steps: { type: 'integer', minimum: 1, maximum: 64 },
      mode: { type: 'string', enum: ['a', 'b'] },
      names: { type: 'array', items: { type: 'string' } },
    },
    required: ['query'],
    additionalProperties: false,
  };

  it('lets arguments that fit through', () => {
    expect(checkArgs(schema, { query: 'crates', steps: 10, mode: 'a', names: ['x'] })).toBeUndefined();
  });

  it('says what is missing, of the wrong type, out of range or not an argument', () => {
    expect(checkArgs(schema, {})).toBe('query is missing');
    expect(checkArgs(schema, undefined)).toBe('query is missing');
    expect(checkArgs(schema, { query: 3 })).toBe('query should be a string, not integer');
    expect(checkArgs(schema, { query: 'q', steps: 1.5 })).toBe('steps should be an integer, not number');
    expect(checkArgs(schema, { query: 'q', steps: 65 })).toBe('steps should be at most 64');
    expect(checkArgs(schema, { query: 'q', mode: 'c' })).toBe('mode should be one of a, b');
    expect(checkArgs(schema, { query: 'q', names: ['x', 2] })).toBe('names[1] should be a string, not integer');
    expect(checkArgs(schema, { query: 'q', more: true })).toBe('more is not an argument of this tool');
  });
});

describe('the library read for an agent', () => {
  it('runs a query in the views’ language, giving rows and the fields selected', () => {
    const r = queryAnswer(pages, 'recordings where tags has "drums" order by title select file');
    expect(r).toEqual({
      total: 2,
      rows: [
        { name: 'recordings/hat', title: 'Hat', kind: 'recording', tags: ['drums', 'hat'], file: 'hat.wav' },
        { name: 'recordings/kick-01', title: 'Kick 01', kind: 'recording', tags: ['drums', 'kick', 'industrial'], file: 'kick-01.wav' },
      ],
    });
  });

  it('gives a field that is a record as a record, not as [object Object]', () => {
    const r = queryAnswer(pages, 'recordings where title = "Hat" select mood', { mood: () => ({ dark: true, notes: new Set(['a']) }) });
    expect(r).toMatchObject({ rows: [{ mood: { dark: true, notes: ['a'] } }] });
  });

  it('says what is wrong with a query it can’t read', () => {
    expect(queryAnswer(pages, 'sounds')).toHaveProperty('problem');
  });

  it(`gives at most ${MAX_ROWS} rows, and how many answered`, () => {
    const many = Array.from({ length: MAX_ROWS + 5 }, (_, i) => ({ ...pages[0]!, name: `r/${i}` }));
    const r = queryAnswer(many, 'page');
    expect('rows' in r && [r.total, r.rows.length]).toEqual([MAX_ROWS + 5, MAX_ROWS]);
  });

  it('counts pages by place and kind, and lists the tags and crates', () => {
    const o = overviewOf(pages, () => 'home');
    expect(o.places.home).toMatchObject({ recording: 2, crate: 1, prose: 1 });
    expect(o.tags[0]).toEqual({ tag: 'drums', pages: 2 });
    expect(o.crates).toEqual([{ name: 'crates/office', title: 'Office chair' }]);
  });

  it('gives a page’s frontmatter and body, a long body cut and said', () => {
    const kick = pageAnswer(lib.pages.get('recordings/kick-01')!, 'home');
    expect(kick).toMatchObject({ kind: 'recording', frontmatter: { file: 'kick-01.wav' } });
    expect(kick.body).toContain('A hard kick.');
    const long = pageAnswer(lib.pages.get('notes/long')!, 'home');
    expect(long.body).toHaveLength(MAX_BODY);
    expect(long.cut).toMatch(/first 20000/);
  });

  it('offers the names nearest one that names no page', () => {
    expect(nearNames(pages, 'kick')).toEqual(['recordings/kick-01']);
    expect(nearNames(pages, 'office chair')).toEqual(['crates/office']);
    expect(nearNames(pages, '')).toEqual([]);
  });

  it('answers in a line and then JSON', () => {
    expect(said('Two.', [1, 2])).toBe('Two.\n\n[\n 1,\n 2\n]');
    expect(said('None.')).toBe('None.');
  });
});
