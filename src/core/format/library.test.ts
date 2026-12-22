import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FORMAT, FORMATS, isSnapshot, recipeKey, linkedPage, linksOf, migrateLibrary, pageName, readEntry, readLibrary, readLibraryPage, type LibraryPage } from './library';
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

describe('the fixture library, in version 1', () => {
  const { texts, files } = fixture();
  const library = readLibrary(texts, files);

  it('reads with no problem', () => expect(library.problems).toEqual([]));

  it('names itself', () => expect(library.name).toBe('Fixture'));

  it('is in version 1, its kinds read as version 2 names them', () => {
    expect(library.format).toBe('cell-universe/1');
    const kinds = new Set([...library.pages.values()].map((p) => p.kind));
    expect([...kinds].sort()).toEqual(['bundle', 'crate', 'data', 'device', 'instrument', 'prose', 'recording', 'score']);
    expect(library.pages.get('patches/init')).toMatchObject({ kind: 'instrument', engine: 'circuit' });
    expect(library.pages.get('projects/demo')).toMatchObject({ kind: 'bundle', layout: 'circuit-tracks/project', format: 'circuit-tracks-ncs', attachment: 'demo.ncs' });
    expect(library.pages.get('configs/knobs')).toMatchObject({ kind: 'data', format: 'cc-map' });
    expect(library.pages.get('sets/live')).toMatchObject({ kind: 'crate', members: ['samples/drums/tick', 'cells/two-notes'] });
  });

  it('is migrated to version 2, a line or two a page but for its lists of links, and reads the same', () => {
    const files = migrateLibrary(texts);
    expect(files.map((f) => f.path).sort()).toEqual([
      'configs/knobs.md',
      'patches/init.md',
      'projects/demo.md',
      'samples/drums/tick.md',
      'sets/live.md',
      'sets/pack.md',
      'snapshots/ep-133-2026-12-05.md',
      'universe.md',
    ]);
    for (const f of files) {
      const before = texts[f.path]!.split('\n');
      const changed = f.data.split('\n').filter((l) => !before.includes(l)).length;
      expect(changed, f.path).toBeLessThanOrEqual(f.path === 'sets/pack.md' ? 4 : 3);
    }
    const migrated = { ...texts, ...Object.fromEntries(files.map((f) => [f.path, f.data])) };
    expect(migrated['sets/live.md']).toContain('members: ["[[samples/drums/tick]]", "[[cells/two-notes]]"]');
    expect(migrated['snapshots/ep-133-2026-12-05.md']).toContain('device: "[[devices/ep-133]]"');
    expect(migrated['samples/drums/tick.md']).toContain('added: "2026-12-05T12:00:00Z"');
    expect(migrated['universe.md']).toContain('title: Fixture');
    const again = readLibrary(migrated, fixture().files);
    expect(again.problems).toEqual([]);
    expect(again.format).toBe(FORMAT);
    expect(again.name).toBe('Fixture');
    expect(migrateLibrary(migrated)).toEqual([]);
    const strip = (p: LibraryPage) => ({ ...p, meta: null });
    expect([...again.pages.values()].map(strip)).toEqual([...library.pages.values()].map(strip));
  });

  it('reads a recording, its format and its recipe', () => {
    const tick = library.pages.get('samples/drums/tick');
    expect(tick).toMatchObject({
      kind: 'recording',
      title: 'Tick',
      added: '2026-12-05T12:00:00Z',
      source: { text: "made by the fixture's script, a sine of 64 frames" },
      attachment: 'tick.wav',
      rate: 46875,
      channels: 1,
      frames: 64,
      recipe: { start: 4, end: 60, gain: -3, fadeOut: 8 },
    });
  });

  it("reads a recipe's effect, and keys a recipe by it whatever its order", () => {
    const p = page('a', `---\nkind: recording\nattachment: a.wav\nhash: ${HASH}\nrecipe:\n  gain: -3\n  effect:\n    room: 0.4\n    lpf: 800\n---\n`);
    expect(p).toMatchObject({ recipe: { gain: -3, effect: { room: 0.4, lpf: 800 } } });
    expect(recipeKey({ gain: -3, effect: { room: 0.4, lpf: 800 } })).toBe('effect=lpf:800;room:0.4,gain=-3');
    expect(recipeKey({ effect: { lpf: 800, room: 0.4 }, gain: -3 })).toBe(recipeKey({ gain: -3, effect: { room: 0.4, lpf: 800 } }));
  });

  it('reads a cells page with no kind as a score, a fragment by its id', () => {
    expect(library.pages.get('cells/lowpass')).toMatchObject({ kind: 'score', cells: { role: 'fragment', id: 'lowpass' } });
    expect(library.pages.get('cells/two-notes')).toMatchObject({ kind: 'score', cells: { role: 'piece' }, title: 'Two notes' });
    expect(page('x', '---\nkind: instrument\nid: x\n---\n\n```cells\n&x saw\n```\n')).toMatchObject({ kind: 'instrument', cells: { role: 'fragment', id: 'x' } });
  });

  it('reads a snapshot as a bundle with its device and its time, a slot not pulled among its placements', () => {
    const snap = library.pages.get('snapshots/ep-133-2026-12-05');
    expect(snap).toMatchObject({ kind: 'bundle', device: 'devices/ep-133', taken: '2026-12-05T12:30:00Z' });
    expect(isSnapshot(snap)).toBe(true);
    expect(snap?.kind === 'bundle' && snap.placements).toEqual([
      { slot: '001', item: 'sha256:55577c1bede2701a9e972d4be62a077e4c7f4897b7f3edf3737ebaa98550fd1e', name: 'tick' },
      { slot: '002', name: 'micro kick' },
    ]);
  });

  it('reads a set with slots as a bundle, its parts the pages they name', () => {
    const pack = library.pages.get('sets/pack');
    expect(pack).toMatchObject({ kind: 'bundle', slots: { samples: ['samples/drums/tick', null], patches: ['patches/init'], projects: ['projects/demo'] } });
    expect(isSnapshot(pack)).toBe(false);
    expect(pack && linksOf(pack).map((l) => l.page)).toEqual(['samples/drums/tick', 'patches/init', 'projects/demo']);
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

  it("reads a device's roles the person said, each once in the roles' order, passing by a role it doesn't know (decision 102)", () => {
    expect(page('d', `---\nkind: device\ndriver: generic\nroles: [effect, visual, effect, theremin, sampler]\n---\n`)).toMatchObject({ roles: ['sampler', 'effect', 'visual'] });
    expect(page('d', `---\nkind: device\ndriver: generic\n---\n`)).not.toHaveProperty('roles');
    expect(problems(`---\nkind: device\ndriver: generic\nroles: effect\n---\n`)).toEqual([{ line: 4, message: expect.stringContaining('not a list of words') }]);
  });

  it('reads the firmware a device runs as <line>@<version>, and names one that isn’t (decision 077)', () => {
    expect(page('d', `---\nkind: device\ndriver: ep-133\nfirmware: te-ep-133@2.5.1\n---\n`)).toMatchObject({ firmware: 'te-ep-133@2.5.1' });
    expect(problems(`---\nkind: device\ndriver: ep-133\nfirmware: OS 2.5\n---\n`)).toEqual([{ line: 4, message: expect.stringContaining('<line>@<version>') }]);
  });

  it('keeps keys it does not know, in their order', () => {
    const p = page('s', `---\nkind: device\ndriver: ep133\nmine: 3\nserial: "A1"\n---\n`);
    expect(Object.keys(p.meta)).toEqual(['kind', 'driver', 'mine', 'serial']);
  });

  it('reads a crate’s kept order and a score’s MIDI facts, and sets aside what does not read without a problem', () => {
    const crate = (order: string) => page('c', `---\nkind: crate\nmembers: []\norder: ${order}\n---\n`);
    expect(crate('added')).toMatchObject({ order: 'added' });
    expect(crate('reverse')).not.toHaveProperty('order');
    const score = page('s', `---\nkind: score\ntracks: 1\nnotes: 12\nseconds: 4.5\ntempo: 120\nmeter: 4/4\nppq: 480\n---\n`);
    expect(score).toMatchObject({ midi: { tracks: 1, notes: 12, seconds: 4.5, tempo: 120, meter: '4/4', ppq: 480 } });
    expect(page('s', `---\nkind: score\nseconds: 4.5\n---\n`)).not.toHaveProperty('midi');
  });

  it('names the line of a frontmatter never closed', () => expect(problems('---\nkind: recording\n')).toEqual([{ line: 1, message: expect.stringContaining('never closed') }]));
});

describe('what a page may not say', () => {
  it('a kind of its own', () =>
    expect(problems('---\ntitle: a\nkind: synth\n---\n')).toEqual([{ line: 3, message: expect.stringContaining('none of recording, score, instrument') }]));

  it("a kind of version 1's, in version 2", () => {
    expect(problems('---\nkind: sample\n---\n')).toEqual([{ line: 2, message: expect.stringContaining('version 2 calls it a recording') }]);
    expect(problems('---\nkind: set\n---\n')[0]?.message).toContain('a bundle or a crate');
  });

  it('a processor that says not what it takes and gives', () => {
    expect(problems('---\nkind: processor\n---\n')[0]?.message).toContain('`stream:`');
    expect(problems('---\nkind: processor\nstream: midi\n---\n')[0]?.message).toContain('`audio` or `events`');
    expect(page('a', '---\nkind: processor\nstream: events\nengine: cells\n---\n')).toMatchObject({ kind: 'processor', stream: 'events', engine: 'cells' });
  });

  it("a page's plain name where a link belongs, in version 2", () => {
    expect(problems('---\nkind: crate\nmembers: [a]\n---\n')).toEqual([{ line: 3, message: expect.stringContaining('`"[[a]]"`') }]);
    expect(problems('---\nkind: bundle\ndevice: devices/x\n---\n')[0]?.message).toContain('[[devices/x]]');
    expect(page('c', '---\nkind: crate\nmembers: ["[[a]]", "[[b/c]]"]\n---\n')).toMatchObject({ members: ['a', 'b/c'] });
    expect(page('r', '---\nkind: recording\nsource: "[[devices/ep-133]]"\n---\n')).toMatchObject({ source: { page: 'devices/ep-133' } });
  });

  it('an attachment with no hash, or a hash with no attachment', () => {
    expect(problems('---\nkind: recording\nattachment: a.wav\n---\n').map((p) => p.message)).toEqual([expect.stringContaining('`hash:`')]);
    expect(problems(`---\nkind: data\nhash: ${HASH}\n---\n`).map((p) => p.message)).toEqual([expect.stringContaining('no attachment')]);
    expect(problems('---\nkind: instrument\nengine: dexed\ntitle: Brass\n---\n')).toEqual([]);
  });

  it('a hash not of SHA-256', () =>
    expect(problems(`---\nkind: recording\nattachment: a.wav\nhash: md5:abc\n---\n`)).toEqual([{ line: 4, message: expect.stringContaining('64 lower-case hex') }]));

  it('an attachment outside its folder', () =>
    expect(problems(`---\nkind: instrument\nattachment: ../a.syx\nhash: ${HASH}\n---\n`)[0]?.message).toContain("not a file's name beside the page"));

  it('a recipe that ends before it starts, or edits nothing known', () => {
    const p = problems(`---\nkind: recording\nattachment: a.wav\nhash: ${HASH}\nrecipe:\n  start: 10\n  end: 5\n  wobble: 2\n---\n`);
    expect(p.map((x) => x.message)).toEqual([expect.stringContaining('`wobble` is no edit'), expect.stringContaining('ends at frame 5')]);
  });

  it("an effect's parameter unknown or out of its range, or in a library before version 5", () => {
    const p = problems(`---\nkind: recording\nattachment: a.wav\nhash: ${HASH}\nrecipe:\n  effect:\n    lpf: 5\n    wah: 1\n---\n`);
    expect(p.map((x) => x.message)).toEqual([expect.stringContaining('`lpf` is 5, not a number from 20 to 20000'), expect.stringContaining('`wah` is none of')]);
    const old = readEntry('a', `---\nkind: recording\nattachment: a.wav\nhash: ${HASH}\nrecipe:\n  effect:\n    lpf: 800\n---\n`, FORMATS[3]);
    expect('problems' in old && old.problems[0]?.message).toContain('upgrade it first');
  });

  it("version 6's curves, envelope and mix, and none of them before it", () => {
    const text = `---\nkind: recording\nattachment: a.wav\nhash: ${HASH}\nrecipe:\n  fadeIn: 10\n  fadeInCurve: power\n  envelope:\n    - at: 0\n      db: 0\n    - at: 480\n      db: -6\n      curve: exp\n---\n`;
    const r = readEntry('a', text);
    expect('page' in r && r.page.kind === 'recording' && r.page.recipe).toEqual({
      fadeIn: 10,
      fadeInCurve: 'power',
      envelope: [
        { at: 0, db: 0 },
        { at: 480, db: -6, curve: 'exp' },
      ],
    });
    const old = readEntry('a', text, FORMATS[4]);
    expect('problems' in old && old.problems.map((x) => x.message)).toEqual([expect.stringContaining('upgrade it first'), expect.stringContaining('upgrade it first')]);
    expect(
      problems(`---\nkind: recording\nattachment: a.wav\nhash: ${HASH}\nrecipe:\n  envelope:\n    - at: 9\n      db: 0\n    - at: 2\n      db: 0\n---\n`)[0]?.message,
    ).toContain('in order of `at`');
    const b = readEntry('m', '---\nkind: bundle\nlayout: multitrack\nslots:\n  tracks: ["[[a]]", "[[b]]"]\nmix:\n  gain: -1\n  tracks:\n    - pan: -0.5\n    - mute: true\n---\n');
    expect('page' in b && b.page.kind === 'bundle' && b.page.mix).toEqual({ gain: -1, tracks: [{ pan: -0.5 }, { mute: true }] });
    expect(problems('---\nkind: bundle\nmix:\n  tracks:\n    - pan: 3\n---\n')[0]?.message).toContain('from -1 (left) to 1 (right)');
  });

  it("version 7's channels and their pan, and none of them before it", () => {
    const read = (r: string, format?: (typeof FORMATS)[number]) => readEntry('a', `---\nkind: recording\nattachment: a.wav\nhash: ${HASH}\nrecipe:\n${r}---\n`, format);
    const recipeOf = (r: ReturnType<typeof read>) => 'page' in r && r.page.kind === 'recording' && r.page.recipe;
    expect(recipeOf(read('  channels: mono\n  pan: -0.4\n'))).toEqual({ channels: 'mono', pan: -0.4 });
    expect(recipeOf(read('  channels: right\n'))).toEqual({ channels: 'right' });
    expect(recipeOf(read('  channels: [5, 6]\n'))).toEqual({ channels: [5, 6] });
    const old = read('  channels: left\n', FORMATS[5]);
    expect('problems' in old && old.problems[0]?.message).toContain("cell-universe/7's");
    const bad = (r: string) => problems(`---\nkind: recording\nattachment: a.wav\nhash: ${HASH}\nrecipe:\n${r}---\n`).map((x) => x.message);
    expect(bad('  channels: [0]\n')).toEqual([expect.stringContaining('from 1 to 64')]);
    expect(bad('  channels: [2, 2]\n')).toEqual([expect.stringContaining('from 1 to 64')]);
    expect(bad('  channels: middle\n')).toEqual([expect.stringContaining('`mono`, `left`, `right`')]);
    expect(bad('  pan: 0.5\n')).toEqual([expect.stringContaining('goes with `channels: mono`')]);
    expect(bad('  channels: mono\n  pan: 2\n')).toEqual([expect.stringContaining('from -1 (left) to 1 (right)')]);
  });

  it('a time not ISO 8601', () => expect(problems('---\nkind: bundle\ndevice: "[[d]]"\ntaken: yesterday\n---\n')[0]?.message).toContain('ISO 8601'));

  it('a placement with no slot', () =>
    expect(problems('---\nkind: bundle\ndevice: "[[d]]"\ntaken: "2026-12-05"\nplacements:\n  - name: kick\n---\n')[0]?.message).toContain('no `slot`'));
});

describe('a link', () => {
  it('is a wiki link to one page, nothing around it', () => {
    expect(linkedPage('[[a/b]]')).toBe('a/b');
    expect(linkedPage(' [[a]] ')).toBe('a');
    expect(linkedPage('a')).toBeUndefined();
    expect(linkedPage('[[a|alias]]')).toBeUndefined();
    expect(linkedPage('see [[a]]')).toBeUndefined();
  });
});

describe('a library', () => {
  const root = `---\nformat: ${FORMAT}\n---\n`;

  it("refuses a format it doesn't know, naming it", () => {
    expect(readLibraryPage('---\nformat: cell-universe/99\n---\n')).toEqual({ problems: [{ line: 2, message: expect.stringContaining('"cell-universe/99"') }] });
    expect(readLibraryPage('---\nformat: cell-universe/3\ntitle: Three\n---\n')).toEqual({ format: 'cell-universe/3', name: 'Three' });
    expect(readLibraryPage('---\nformat: cell-universe/1\nname: Old\n---\n')).toEqual({ format: 'cell-universe/1', name: 'Old' });
    expect(readLibraryPage('---\nformat: cell-universe/2\ntitle: Two\n---\n')).toEqual({ format: 'cell-universe/2', name: 'Two' });
    expect(readLibraryPage(`---\nformat: ${FORMAT}\ntitle: New\n---\n`)).toEqual({ format: FORMAT, name: 'New' });
  });

  it('finds a file kept twice', () => {
    const s = `---\nkind: recording\nattachment: a.wav\nhash: ${HASH}\n---\n`;
    const lib = readLibrary({ 'universe.md': root, 'a.md': s, 'b/a.md': s }, ['a.wav', 'b/a.wav']);
    expect(lib.problems).toEqual([]);
    expect(lib.duplicates.get(HASH)).toEqual(['a', 'b/a']);
  });

  it('names a link to no page and an attachment not beside its page', () => {
    const lib = readLibrary({
      'universe.md': root,
      's.md': '---\nkind: crate\nmembers: ["[[nowhere]]"]\n---\n',
      'p.md': `---\nkind: instrument\nattachment: p.syx\nhash: ${HASH}\n---\n`,
    });
    expect(lib.problems.map((p) => `${p.page}:${p.line} ${p.message}`)).toEqual([
      's:3 `members` names nowhere, which is no page of the library',
      'p:3 the attachment p.syx is not beside the page',
    ]);
  });

  it('names a slot that names no page', () => {
    const lib = readLibrary({ 'universe.md': root, 's.md': '---\nkind: bundle\nslots:\n  samples: ["[[gone]]", null]\n---\n' });
    expect(lib.problems.map((p) => p.message)).toEqual(['`slots` names gone, which is no page of the library']);
  });

  it('leaves a link into a remote repository to the repository (decision 040)', () => {
    const lib = readLibrary({
      'universe.md': root,
      'repositories/cells.md': '---\nkind: repository\nadapter: cells\n---\n',
      'cells/mine.md': '---\nid: mine\nsource: "[[repositories/cells/fragments/bass/01-root-bass]]"\n---\n\n```cells\n&a 0\n```\n',
      'x.md': '---\nkind: crate\nmembers: ["[[repositories/other/a]]"]\n---\n',
    });
    expect(lib.problems.map((p) => p.message)).toEqual(['`members` names repositories/other/a, which is no page of the library']);
  });

  it('needs its own page', () => expect(readLibrary({}).problems[0]?.message).toContain('no universe.md'));

  it('names a page by its path, inside the library only', () => {
    expect(pageName('samples/kick.md')).toBe('samples/kick');
    expect(pageName('../kick.md')).toEqual({ problem: expect.stringContaining('not a path inside') });
    expect(pageName('kick.wav')).toEqual({ problem: expect.stringContaining('not a page') });
  });
});
