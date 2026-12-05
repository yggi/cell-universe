import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FORMAT, migrateLibrary, pageName, readEntry, readLibrary, readLibraryPage, type LibraryPage } from './library';
import { readPage, writePage } from './page';

const ROOT = join(import.meta.dirname, '../../../fixtures/library-v1');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [relative(ROOT, join(dir, f)).replace(/\\/g, '/')]));
}

function fixture() {
  const all = walk(ROOT);
  const texts = Object.fromEntries(all.filter((f) => f.endsWith('.md')).map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]));
  return { texts, files: all.filter((f) => !f.endsWith('.md')) };
}

const HASH = `sha256:${'a'.repeat(64)}`;
const page = (name: string, text: string): LibraryPage => {
  const read = readEntry(name, text);
  if ('problems' in read) throw new Error(JSON.stringify(read.problems));
  return read.page;
};
const problems = (text: string) => {
  const read = readEntry('x', text);
  return 'problems' in read ? read.problems : [];
};

describe('the fixture library', () => {
  const { texts, files } = fixture();
  const library = readLibrary(texts, files);

  it('reads with no problem', () => expect(library.problems).toEqual([]));

  it('names itself', () => expect(library.name).toBe('Fixture'));

  it('is in version 1, its kinds read as version 2 names them', () => {
    expect(library.format).toBe('cell-universe/1');
    const kinds = new Set([...library.pages.values()].map((p) => p.kind));
    expect([...kinds].sort()).toEqual(['data', 'device', 'instrument', 'prose', 'score', 'set', 'snapshot', 'snippet', 'sound']);
    expect(library.pages.get('patches/init')).toMatchObject({ kind: 'instrument', engine: 'circuit' });
    expect(library.pages.get('projects/demo')).toMatchObject({ kind: 'sound', format: 'circuit-tracks-ncs' });
    expect(library.pages.get('configs/knobs')).toMatchObject({ kind: 'data', format: 'cc-map' });
  });

  it('is migrated to version 2 by a line or two each, and reads the same', () => {
    const files = migrateLibrary(texts);
    expect(files.map((f) => f.path).sort()).toEqual(['configs/knobs.md', 'patches/init.md', 'projects/demo.md', 'samples/drums/tick.md', 'universe.md']);
    for (const f of files) expect(f.data.split('\n').filter((l, i) => l !== texts[f.path]!.split('\n')[i]).length, f.path).toBe(f.path === 'configs/knobs.md' ? 2 : 1);
    const again = readLibrary({ ...texts, ...Object.fromEntries(files.map((f) => [f.path, f.data])) }, files.length ? fixture().files : []);
    expect(again.problems).toEqual([]);
    expect(again.format).toBe(FORMAT);
    expect(migrateLibrary({ ...texts, ...Object.fromEntries(files.map((f) => [f.path, f.data])) })).toEqual([]);
    const strip = (p: LibraryPage) => ({ ...p, meta: { ...p.meta, kind: null, scheme: null, format: null } });
    expect([...again.pages.values()].map(strip)).toEqual([...library.pages.values()].map(strip));
  });

  it('reads a sound, its format and its recipe', () => {
    const tick = library.pages.get('samples/drums/tick');
    expect(tick).toMatchObject({
      kind: 'sound',
      title: 'Tick',
      attachment: 'tick.wav',
      rate: 46875,
      channels: 1,
      frames: 64,
      recipe: { start: 4, end: 60, gain: -3, fadeOut: 8 },
    });
  });

  it("tells a cells fragment from a piece by the fragment's id", () => {
    expect(library.pages.get('cells/lowpass')).toMatchObject({ kind: 'snippet', cells: { role: 'fragment', id: 'lowpass' } });
    expect(library.pages.get('cells/two-notes')).toMatchObject({ kind: 'score', cells: { role: 'piece' }, title: 'Two notes' });
    expect(page('x', '---\nkind: instrument\nid: x\n---\n\n```cells\n&x saw\n```\n')).toMatchObject({ kind: 'instrument', cells: { role: 'fragment', id: 'x' } });
  });

  it('reads a snapshot, a slot not pulled among its placements', () => {
    const snap = library.pages.get('snapshots/ep-133-2026-12-05');
    expect(snap).toMatchObject({ kind: 'snapshot', device: 'devices/ep-133' });
    expect(snap?.kind === 'snapshot' && snap.placements).toEqual([
      { slot: '001', item: 'sha256:55577c1bede2701a9e972d4be62a077e4c7f4897b7f3edf3737ebaa98550fd1e', name: 'tick' },
      { slot: '002', name: 'micro kick' },
    ]);
  });

  it('reads a set by its slots, its members the pages they name', () => {
    expect(library.pages.get('sets/pack')).toMatchObject({
      kind: 'set',
      members: ['samples/drums/tick', 'patches/init', 'projects/demo'],
      slots: { samples: ['samples/drums/tick', null], patches: ['patches/init'], projects: ['projects/demo'] },
    });
  });

  it('keeps a page of prose', () => expect(library.pages.get('notes')).toMatchObject({ kind: 'prose', title: 'notes' }));

  it("checks each attachment's hash against its bytes", async () => {
    for (const p of library.pages.values()) {
      if (!('attachment' in p) || typeof p.attachment !== 'string') continue;
      const dir = p.name.includes('/') ? p.name.slice(0, p.name.lastIndexOf('/')) : '';
      const bytes = readFileSync(join(ROOT, dir, p.attachment));
      const digest = Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
      expect(p.hash, p.name).toBe(`sha256:${digest}`);
    }
  });
});

describe('a page', () => {
  it('writes back what it read, in the subset written canonically', () => {
    const { texts } = fixture();
    for (const [path, text] of Object.entries(texts)) {
      const read = readPage(text);
      if ('problems' in read) throw new Error(path);
      expect(writePage(read), path).toBe(text);
    }
  });

  it('keeps keys it does not know, in their order', () => {
    const p = page('s', `---\nkind: device\ndriver: ep133\nmine: 3\nserial: "A1"\n---\n`);
    expect(Object.keys(p.meta)).toEqual(['kind', 'driver', 'mine', 'serial']);
  });

  it('names the line of a frontmatter never closed', () => expect(problems('---\nkind: sample\n')).toEqual([{ line: 1, message: expect.stringContaining('never closed') }]));
});

describe('what a page may not say', () => {
  it('a kind of its own', () => expect(problems('---\ntitle: a\nkind: synth\n---\n')).toEqual([{ line: 3, message: expect.stringContaining('none of sound, score, instrument') }]));

  it('an attachment with no hash, or a hash with no attachment', () => {
    expect(problems('---\nkind: sound\nattachment: a.wav\n---\n').map((p) => p.message)).toEqual([expect.stringContaining('`hash:`')]);
    expect(problems(`---\nkind: data\nhash: ${HASH}\n---\n`).map((p) => p.message)).toEqual([expect.stringContaining('no attachment')]);
    expect(problems('---\nkind: engine\ntitle: Dexed\n---\n')).toEqual([]);
  });

  it('a hash not of SHA-256', () =>
    expect(problems(`---\nkind: sample\nattachment: a.wav\nhash: md5:abc\n---\n`)).toEqual([{ line: 4, message: expect.stringContaining('64 lower-case hex') }]));

  it('an attachment outside its folder', () =>
    expect(problems(`---\nkind: patch\nattachment: ../a.syx\nhash: ${HASH}\n---\n`)[0]?.message).toContain("not a file's name beside the page"));

  it('a recipe that ends before it starts, or edits nothing known', () => {
    const p = problems(`---\nkind: sample\nattachment: a.wav\nhash: ${HASH}\nrecipe:\n  start: 10\n  end: 5\n  wobble: 2\n---\n`);
    expect(p.map((x) => x.message)).toEqual([expect.stringContaining('`wobble` is no edit'), expect.stringContaining('ends at frame 5')]);
  });

  it('a time not ISO 8601', () => expect(problems('---\nkind: snapshot\ndevice: d\ntaken: yesterday\n---\n')[0]?.message).toContain('ISO 8601'));

  it('a placement with no slot', () =>
    expect(problems('---\nkind: snapshot\ndevice: d\ntaken: "2026-12-05"\nplacements:\n  - name: kick\n---\n')[0]?.message).toContain('no `slot`'));
});

describe('a library', () => {
  const root = `---\nformat: ${FORMAT}\n---\n`;

  it("refuses a format it doesn't know, naming it", () => {
    expect(readLibraryPage('---\nformat: cell-universe/3\n---\n')).toEqual({ problems: [{ line: 2, message: expect.stringContaining('"cell-universe/3"') }] });
    expect(readLibraryPage('---\nformat: cell-universe/1\n---\n')).toEqual({ format: 'cell-universe/1' });
  });

  it('finds an item kept twice', () => {
    const s = `---\nkind: sample\nattachment: a.wav\nhash: ${HASH}\n---\n`;
    const lib = readLibrary({ 'universe.md': root, 'a.md': s, 'b/a.md': s }, ['a.wav', 'b/a.wav']);
    expect(lib.problems).toEqual([]);
    expect(lib.duplicates.get(HASH)).toEqual(['a', 'b/a']);
  });

  it('names a link to no page and an attachment not beside its page', () => {
    const lib = readLibrary({ 'universe.md': root, 's.md': '---\nkind: set\nmembers: [nowhere]\n---\n', 'p.md': `---\nkind: patch\nattachment: p.syx\nhash: ${HASH}\n---\n` });
    expect(lib.problems.map((p) => `${p.page}:${p.line} ${p.message}`)).toEqual([
      's:3 `members` names nowhere, which is no page of the library',
      'p:3 the attachment p.syx is not beside the page',
    ]);
  });

  it('names a slot that names no page', () => {
    const lib = readLibrary({ 'universe.md': root, 's.md': '---\nkind: set\nslots:\n  samples: [gone, null]\n---\n' });
    expect(lib.problems.map((p) => p.message)).toEqual(['`slots` names gone, which is no page of the library']);
  });

  it('needs its own page', () => expect(readLibrary({}).problems[0]?.message).toContain('no universe.md'));

  it('names a page by its path, inside the library only', () => {
    expect(pageName('samples/kick.md')).toBe('samples/kick');
    expect(pageName('../kick.md')).toEqual({ problem: expect.stringContaining('not a path inside') });
    expect(pageName('kick.wav')).toEqual({ problem: expect.stringContaining('not a page') });
  });
});
