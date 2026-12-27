import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  cellsFileOf,
  entriesOf,
  facetFolders,
  facetOfPage,
  layerOf,
  neighboursOf,
  pointOf,
  readCells,
  renderCells,
  stylesNear,
  cellsRepository,
  checkCells,
  pinnedFiles,
  pinnedParts,
} from './cells';

// cells' own files at the pin: a seed fragment and an example piece, read as a person's library would hold them
const root = dirname(createRequire(import.meta.url).resolve('@yggi/cells/package.json'));
const seed = readFileSync(join(root, 'fragments/bass/01-root-bass.md'), 'utf8');
const tone = readFileSync(join(root, 'examples/tone.md'), 'utf8');

/** A person's fragment: the root bass under an id of their own, its place its declaration's (decision 089 there). */
const mine = (id: string) => seed.replace('id: root_bass', `id: ${id}`).replace('source: seed', 'source: me');

describe('a cells page', () => {
  it('is read by cells: a fragment with its e3 identity, a piece with its text', () => {
    const f = readCells(seed);
    expect(f.role).toBe('fragment');
    if (!('file' in f) || f.role !== 'fragment') throw new Error('not read');
    expect(f.file.fragment.id).toBe('root_bass');
    expect(f.identity).toMatch(/^e3:/);
    const p = readCells(tone);
    if (p.role !== 'piece' || !('file' in p)) throw new Error('not read');
    expect(p.file.text).toContain('&voice s=sine loop=A4');
    expect(p.file.frontmatter.title).toBe('A tone: one note, one voice');
  });

  it('names what cells finds wrong, with its line', () => {
    const r = readCells('---\nid: x\nassociation: [\n---\n\n```cells\n&a 0\n```\n');
    expect('problems' in r && r.problems[0]).toMatch(/^line \d+: /);
  });

  it('is brought in byte for byte as Markdown, or as a piece cells writes from a bare text', () => {
    expect(cellsFileOf('tone.md', tone)).toEqual({ text: tone, role: 'piece' });
    const bare = cellsFileOf('hum.cells', '&a loop=A3\n');
    expect(bare).toMatchObject({ role: 'piece' });
    if (!('text' in bare)) throw new Error('refused');
    expect(bare.text).toMatch(/^---\ntitle: hum\n---\n\n```cells\n&a loop=A3\n```\n$/);
    expect(cellsFileOf('notes.md', '# Just prose\n')).toEqual({ problems: ['no cells block'] });
  });
});

describe('the person’s fragments', () => {
  const pages = [
    { name: 'cells/my-bass', text: mine('my_bass') },
    { name: 'cells/again', text: mine('my_bass') },
    { name: 'cells/root', text: seed },
    { name: 'cells/tone', text: tone },
  ];

  it('are filed as cells’ layer, a seed id and a second of one id left out with why', () => {
    const { layer, left } = layerOf(pages);
    expect(layer.filed.map((f) => f.fragment.id)).toEqual(['my_bass']);
    expect(left).toEqual(['cells/again: the id my_bass is another page’s', 'cells/root: the id root_bass is a seed fragment’s']);
  });

  it('are listed beside the seed, theirs with no path', () => {
    const { layer } = layerOf(pages);
    const entries = entriesOf(layer);
    const own = entries.find((e) => e.id === 'my_bass');
    expect(own?.path).toBeNull();
    expect(own?.source).toBe('me');
    expect(entries.some((e) => e.id === 'root_bass' && e.path === 'bass/01-root-bass')).toBe(true);
    expect(entries.length).toBeGreaterThan(100);
  });

  it('sit at the mean of their points, near the presets cells names', () => {
    expect(
      pointOf({
        association: [
          { point: { sync: 0, harm: 1 }, weight: 1 },
          { point: { sync: 1 }, weight: 3 },
        ],
      }),
    ).toEqual({ sync: 0.75, harm: 1 });
    const { layer } = layerOf(pages);
    const own = entriesOf(layer).find((e) => e.id === 'my_bass')!;
    expect(stylesNear(pointOf(own))[0]?.style.name).toBeTruthy();
  });

  it('take the facet of their folder, as cells’ own folders give it', () => {
    expect(facetFolders().get('bass')).toBe('bass');
    expect(facetFolders().get('meters')).toBe('meter');
    expect(facetOfPage('cells/bass/my-line')).toBe('bass');
    expect(facetOfPage('cells/my-line')).toBeUndefined();
    expect(facetOfPage('cells/sketches/my-line')).toBeUndefined();
    const { layer } = layerOf([{ name: 'cells/bass/my-bass', text: mine('my_bass') }]);
    const own = entriesOf(layer).find((e) => e.id === 'my_bass')!;
    expect(own.facets).toEqual(['bass']);
    // a bass line's neighbours are bass lines, the seed's root bass the nearest of them
    const near = neighboursOf(own, layer, 3);
    expect(near[0]?.id).toBe('root_bass');
    expect(near.every((n) => /bass/.test(n.id))).toBe(true);
  });

  it('find their neighbours in style space, nearest first, themselves left out', () => {
    const { layer } = layerOf(pages);
    const own = entriesOf(layer).find((e) => e.id === 'my_bass')!;
    const near = neighboursOf(own, layer, 5);
    expect(near).toHaveLength(5);
    expect(near.map((n) => n.id)).not.toContain('my_bass');
    expect(near.map((n) => n.distance)).toEqual([...near.map((n) => n.distance)].sort((a, b) => a - b));
  });
});

describe('a render', () => {
  it('of a piece: cells compiles and renders it, at its rate, sounding', () => {
    const p = readCells(tone);
    if (p.role !== 'piece' || !('file' in p)) throw new Error('not read');
    const r = renderCells({ role: 'piece', text: p.file.text, seconds: 2 });
    if ('problem' in r) throw new Error(r.problem);
    expect(r.rate).toBe(48000);
    expect(r.channels[0].length).toBeGreaterThanOrEqual(2 * 48000);
    expect(r.peakDb).toBeGreaterThan(-30);
  });

  it('of a fragment: heard alone in cells’ host', () => {
    const r = renderCells({
      role: 'fragment',
      text: readCells(seed).role === 'fragment' ? (readCells(seed) as { file: { fragment: { text: string } } }).file.fragment.text : '',
      seconds: 2,
    });
    if ('problem' in r) throw new Error(r.problem);
    expect(r.channels[0].length).toBeGreaterThan(0);
  });

  it('of a whole page, read by cells first', () => {
    const r = renderCells({ role: 'piece', text: tone, seconds: 1 });
    if ('problem' in r) throw new Error(r.problem);
    expect(r.peakDb).toBeGreaterThan(-30);
  });

  it('says why it can’t', () => {
    expect(renderCells({ role: 'piece', text: '&a step= [', seconds: 1 })).toHaveProperty('problem');
  });
});

describe('the cells repository at the pinned tag (decision 040)', () => {
  const { pages, problems } = cellsRepository('repositories/cells', pinnedFiles(), pinnedParts());
  const named = (n: string) => pages.find((p) => p.page.name === `repositories/cells/${n}`);

  it('lists every example and every fragment as a page, every folder as a crate, a bank as a bundle of its parts', () => {
    expect(problems).toEqual([]);
    const count = (kind: string) => pages.filter((p) => p.page.kind === kind).length;
    expect(pages.filter((p) => p.page.name.startsWith('repositories/cells/examples/') && !p.made && p.page.name.split('/').length === 4)).toHaveLength(107);
    expect(pages.filter((p) => p.page.name.startsWith('repositories/cells/fragments/') && p.page.kind !== 'crate')).toHaveLength(273);
    expect(count('crate')).toBe(26);
    expect(count('bundle')).toBe(1);
    const bank = named('banks/kinderlied')!.page;
    expect(bank.kind === 'bundle' && bank.slots.parts).toHaveLength(6);
  });

  it('tags a fragment with its folder’s facet and titles it by its id; an instrument’s folder an instrument', () => {
    const root = named('fragments/bass/01-root-bass')!;
    expect(root.page).toMatchObject({ kind: 'score', title: 'root_bass', tags: ['bass'], cells: { role: 'fragment', id: 'root_bass' } });
    expect(root.made).toBe(false);
    expect(pages.filter((p) => p.page.name.startsWith('repositories/cells/fragments/instruments/') && p.page.kind !== 'crate').every((p) => p.page.kind === 'instrument')).toBe(
      true,
    );
    expect(named('fragments/processors/02-harmonizer')!.page).toMatchObject({ kind: 'processor', tags: ['processor'] });
    expect(named('fragments/bass')!.page).toMatchObject({ kind: 'crate', members: expect.arrayContaining(['repositories/cells/fragments/bass/01-root-bass']) });
  });

  it('keeps an example’s own title and tags', () => {
    expect(named('examples/acid')!.page).toMatchObject({ kind: 'score', title: 'Acid-Cell: everybody needs a 303', tags: ['genre:electronic', 'chromatic', 'sound'] });
  });
});

describe('a cells page checked as it is edited (decision 041)', () => {
  const { pages } = cellsRepository('repositories/cells', pinnedFiles(), []);
  const acid = pages.find((p) => p.page.name === 'repositories/cells/examples/acid')!.text;

  it('finds nothing in a piece that compiles', () => {
    expect(checkCells(acid).filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('places what cells finds on the page’s own lines', () => {
    const broken = acid.replace('&tempo step=free(126bpm, 100..150)', '&tempo step=fre(');
    const at = broken.split('\n').findIndex((l) => l.startsWith('&tempo step=fre(')) + 1;
    const first = checkCells(broken).find((d) => d.severity === 'error');
    expect(first).toMatchObject({ line: at, message: expect.stringContaining('step=') });
  });

  it('says why a fragment doesn’t play in cells’ host', () => {
    const root = pages.find((p) => p.page.name.endsWith('/01-root-bass'))!.text;
    expect(checkCells(root)).toEqual([]);
    expect(checkCells(root.replace('step=2n 0 0', 'step=2n 0 0 ((('))[0]).toMatchObject({ severity: 'error' });
  });
});
