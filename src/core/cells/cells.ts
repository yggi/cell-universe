/**
 * The person's cells fragments and pieces, as the library keeps them (decisions 003, 008, 039): each page read by cells
 * itself (`readFragment`, `readPiece`), never re-parsed here; the fragments handed to cells as its learned layer, so its
 * catalogue lists them beside the seed, its repository finds their neighbours in style space, and a piece's `from` lines
 * resolve to them; a piece, or a fragment heard alone through cells' `audition`, compiled and rendered to audio by
 * cells' renderer. cells computes; this keeps.
 */
import { codeShifts, compileSource, pieceAudio, readPiece, writePiece, type PieceFile, type Resolve, type Sound } from '@yggi/cells';
import { EXAMPLES, isLibraryFragment, LIBRARY, nearestStyle, resolverOf, SEED_FILES } from '@yggi/cells/library';
import { isItem, readEntry, type LibraryPage } from '../format/library';
import { cellsPages, type BankPart, type CellsFile } from '../repositories/cells';
import {
  audition,
  catalogue,
  createRepository,
  EMPTY_LAYER,
  fragmentHash,
  layerProblems,
  readFragment,
  styleNamesIn,
  type CatalogueEntry,
  type FragmentFile,
  type LearnedLayer,
  type StylePoint,
} from '@yggi/cells/repository';

/** A cells page as cells reads it: a fragment (its frontmatter has an `id`), a piece, or what cells finds wrong. */
export type CellsRead =
  | { readonly role: 'fragment'; readonly file: FragmentFile; readonly identity: string }
  | { readonly role: 'piece'; readonly file: PieceFile }
  | { readonly role: 'fragment' | 'piece'; readonly problems: readonly string[] };

const ID = /^id:\s*\S/m;
/** The styles the seed declares (`&synthPop`), by name, so a fragment may name them as the seed's own do. */
let seedStyles: ReturnType<typeof styleNamesIn> | undefined;
const styles = () => (seedStyles ??= styleNamesIn(SEED_FILES));
const frontmatterOf = (md: string) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(md)?.[1] ?? '';

let folders: ReadonlyMap<string, string> | undefined;
/**
 * cells' fragment folders and the facet each gives (`bass/` a bass line's), read off its own catalogue: the seed's paths
 * and their entries' facets, so the table is cells' and nothing here writes it again.
 */
export function facetFolders(): ReadonlyMap<string, string> {
  if (!folders) {
    const m = new Map<string, string>();
    for (const e of catalogue(EMPTY_LAYER)) {
      const folder = e.path?.split('/')[0];
      if (folder && e.path!.includes('/') && e.facets.length === 1 && !m.has(folder)) m.set(folder, e.facets[0]!);
    }
    folders = m;
  }
  return folders;
}

/** The facet a page's folder gives, as cells' own folders do: `cells/bass/my-line` a bass line's. */
export function facetOfPage(name: string): string | undefined {
  const parts = name.split('/');
  return parts[0] === 'cells' && parts.length > 2 ? facetFolders().get(parts[1]!) : undefined;
}

/** A page's text read by cells: a fragment where its frontmatter has an `id`, a piece otherwise (docs/format.md); a fragment's facet its folder's. */
export function readCells(markdown: string, facet?: string): CellsRead {
  if (ID.test(frontmatterOf(markdown))) {
    const r = readFragment(markdown, { styles: styles(), ...(facet ? { facet } : {}) });
    return 'problems' in r ? { role: 'fragment', problems: r.problems.map(lineProblem) } : { role: 'fragment', file: r, identity: fragmentHash(r.fragment.text) };
  }
  const r = readPiece(markdown);
  return 'problems' in r ? { role: 'piece', problems: r.problems.map(lineProblem) } : { role: 'piece', file: r };
}
const lineProblem = (p: { readonly line: number; readonly message: string }) => `line ${p.line}: ${p.message}`;

/**
 * A file brought in as a cells page: a Markdown file kept byte for byte when cells reads it; a bare `.cells` text made
 * a piece as cells writes one, titled by its file's name. Undefined, with cells' problems, when it isn't cells.
 */
export function cellsFileOf(name: string, text: string): { readonly text: string; readonly role: 'fragment' | 'piece' } | { readonly problems: readonly string[] } {
  const md = /\.md$/i.test(name) ? text : writePiece({ frontmatter: { title: name.replace(/\.[^.]+$/, '') }, text: text.replace(/\s+$/, ''), prose: '' });
  if (!/```cells\s*$/m.test(md)) return { problems: ['no cells block'] };
  const r = readCells(md);
  return 'problems' in r ? { problems: r.problems } : { text: md, role: r.role };
}

/**
 * The person's fragments as cells' learned layer: every fragment page cells reads, filed; one whose id is the seed's
 * or another's is left out, named in `left`, since cells refuses a layer that files a seed's id or one id twice.
 */
export function layerOf(pages: readonly { readonly name: string; readonly text: string }[]): {
  readonly layer: LearnedLayer;
  readonly left: readonly string[];
  /** The page each filed fragment came from, by the fragment's id. */
  readonly pageOf: ReadonlyMap<string, string>;
} {
  const filed: FragmentFile[] = [];
  const left: string[] = [];
  const ids = new Set<string>();
  const pageOf = new Map<string, string>();
  for (const p of pages) {
    const r = readCells(p.text, facetOfPage(p.name));
    if (r.role !== 'fragment' || 'problems' in r) continue;
    const id = r.file.fragment.id;
    if (isLibraryFragment(id) || ids.has(id)) {
      left.push(`${p.name}: the id ${id} is ${ids.has(id) ? 'another page’s' : 'a seed fragment’s'}`);
      continue;
    }
    ids.add(id);
    filed.push(r.file);
    pageOf.set(id, p.name);
  }
  const layer: LearnedLayer = { ...EMPTY_LAYER, filed };
  const problems = layerProblems(layer);
  return problems.length ? { layer: EMPTY_LAYER, left: [...left, ...problems], pageOf: new Map() } : { layer, left, pageOf };
}

/** A layer with pages' fragments filed beside it, where it lacks their ids: an instrument a request names is heard though the layer was filed before it was written. */
export function withPages(layer: LearnedLayer | undefined, pages: readonly { readonly name: string; readonly text: string }[]): LearnedLayer {
  const base = layer ?? EMPTY_LAYER;
  const has = new Set(base.filed.map((f) => f.fragment.id));
  const more = layerOf(pages).layer.filed.filter((f) => !has.has(f.fragment.id));
  return more.length ? { ...base, filed: [...base.filed, ...more] } : base;
}

/**
 * Where a processor of events a voice goes through is handed to cells (decision 201 step 6, cells decision 148): a page
 * of no fragment's, named under this, its text the processor's as it is used; cells' `through` names it by the id after.
 */
export const THROUGH_PAGE = '#through/';
export const throughPage = (id: string, text: string): { readonly name: string; readonly text: string } => ({ name: `${THROUGH_PAGE}${id}`, text });

/** What a piece's `from` and `through` lines take: the processors' texts handed as through pages first, then the fragments. */
export function pagesResolver(layer: LearnedLayer | undefined, pages: readonly { readonly name: string; readonly text: string }[]): Resolve {
  const fragments = resolverOf(
    withPages(
      layer,
      pages.filter((p) => !p.name.startsWith(THROUGH_PAGE)),
    ),
  );
  const through = new Map(pages.filter((p) => p.name.startsWith(THROUGH_PAGE)).map((p) => [p.name.slice(THROUGH_PAGE.length), p.text]));
  return through.size ? (id, hash) => through.get(id) ?? fragments(id, hash) : fragments;
}

/** Every fragment cells knows: the seed's, a document's parts, then the person's, as cells lists them. */
export const entriesOf = (layer: LearnedLayer): readonly CatalogueEntry[] => catalogue(layer);

/** Where a fragment sits: the mean of its points, by weight, each axis over the points that name it. */
export function pointOf(entry: Pick<CatalogueEntry, 'association'>): StylePoint {
  const sum: Record<string, number> = {};
  const weight: Record<string, number> = {};
  for (const { point, weight: w } of entry.association)
    for (const [axis, v] of Object.entries(point)) ((sum[axis] = (sum[axis] ?? 0) + v * w), (weight[axis] = (weight[axis] ?? 0) + w));
  return Object.fromEntries(Object.keys(sum).map((a) => [a, sum[a]! / weight[a]!]));
}

/** The presets a point is nearest, nearest first, with their distances. */
export const stylesNear = (point: StylePoint, k = 3) => nearestStyle(point, { k });

const repositories = new WeakMap<LearnedLayer, ReturnType<typeof createRepository>>();
/** The seed and the layer as one repository. */
function repositoryOf(layer: LearnedLayer) {
  let r = repositories.get(layer);
  if (!r) repositories.set(layer, (r = createRepository(createRepository(LIBRARY).merge(layer).fragments)));
  return r;
}

/** The k fragments nearest a fragment in style space, the seed's and the person's, itself left out. */
export function neighboursOf(entry: CatalogueEntry, layer: LearnedLayer, k = 8): { readonly id: string; readonly distance: number }[] {
  if (!entry.association.length) return [];
  return repositoryOf(layer)
    .query(pointOf(entry), k + 1, undefined, entry.facets[0] ? { facet: entry.facets[0] } : {})
    .filter((f) => f.fragment.id !== entry.id)
    .slice(0, k)
    .map((f) => ({ id: f.fragment.id, distance: f.distance }));
}

/** What a render asks: the text or its whole page, a fragment heard alone or a piece; how long at most; the person's fragments. */
export interface RenderAsk {
  readonly role: 'fragment' | 'piece';
  readonly text: string;
  readonly seconds?: number;
  readonly layer?: LearnedLayer;
  /** The recordings its `s=sound(…)` voices play, by what is inside the parentheses (decision 071). */
  readonly sounds?: ReadonlyMap<string, Sound>;
  /** Its rate (Hz): cells' 48000 where left out. */
  readonly rate?: number;
  /** What still rings after it ends (s): cells' own where left out. */
  readonly tail?: number;
}

/** A render: the mix's two channels at a rate, its loudness, and what cells said on the way. */
export interface Rendered {
  readonly rate: number;
  readonly channels: readonly [Float32Array, Float32Array];
  readonly peakDb: number;
  readonly diagnostics: readonly string[];
}

/** Seconds a render takes at most when the piece doesn't end: cells' own rule takes 60, this takes 30. */
export const RENDER_SECONDS = 30;

/** A piece, or a fragment in cells' host, compiled and rendered by cells (decision 062 there), or why it can't be. */
export function renderCells(ask: RenderAsk): Rendered | { readonly problem: string } {
  const resolve = resolverOf(ask.layer ?? EMPTY_LAYER);
  let text = ask.text;
  // a whole page, as the library keeps it: its text as cells reads it
  if (/^```cells\s*$/m.test(text)) {
    const r = readCells(text);
    if ('problems' in r) return { problem: r.problems.join('; ') };
    text = r.role === 'fragment' ? r.file.fragment.text : r.file.text;
  }
  if (ask.role === 'fragment') {
    const a = audition(text, { resolve });
    if (a.why) return { problem: a.why };
    text = a.text;
  }
  const result = compileSource(text, undefined, { resolve });
  const errors = result.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length) return { problem: errors.map((d) => d.message).join('; ') };
  const audio = pieceAudio(result, codeShifts(result), {
    seconds: ask.seconds,
    longest: Math.max(ask.seconds ?? 0, RENDER_SECONDS),
    ...(ask.sounds?.size ? { sounds: ask.sounds } : {}),
    ...(ask.rate ? { sampleRate: ask.rate } : {}),
    ...(ask.tail !== undefined ? { tail: ask.tail } : {}),
  });
  return {
    rate: audio.sampleRate,
    channels: audio.mix,
    peakDb: audio.loudness.peak,
    diagnostics: [...result.diagnostics.map((d) => d.message), ...audio.diagnostics.map((d) => `${d.voice} ${d.param}: ${d.message}`)],
  };
}

/** cells' own files at the tag this app pins: its seed's fragments and its examples, by their paths in the repository. */
export function pinnedFiles(): CellsFile[] {
  return [
    ...Object.entries(SEED_FILES).map(([path, text]) => ({ path: `fragments/${path}.md`, text })),
    ...Object.entries(EXAMPLES).map(([key, e]) => ({ path: `examples/${key}.md`, text: e.file })),
  ];
}

/** The parts of cells' documents of fragments at the pinned tag (cells' decision 082), as its catalogue lists them. */
export const pinnedParts = (): BankPart[] =>
  catalogue(EMPTY_LAYER)
    .filter((e) => e.path && !(e.path in SEED_FILES))
    .map((e) => ({ id: e.id, path: e.path!, text: e.text }));

/** A page of a remote repository: the page as the library reads it, its text, and whether the adapter made it. */
export interface RemotePage {
  readonly page: LibraryPage;
  readonly text: string;
  readonly made: boolean;
}

/**
 * A cells repository's pages under `root`, read as the library reads a page: the adapter's tags and kind on each, and
 * the files the library can't read named in `problems`, not listed.
 */
export function cellsRepository(root: string, files: readonly CellsFile[], parts: readonly BankPart[]): { readonly pages: RemotePage[]; readonly problems: string[] } {
  const pages: RemotePage[] = [];
  const problems: string[] = [];
  const facets = facetFolders();
  for (const p of cellsPages(root, files, parts, (f) => facets.get(f))) {
    const r = readEntry(p.name, p.text);
    if ('problems' in r) {
      problems.push(`${p.name}: ${r.problems.map((x) => x.message).join('; ')}`);
      continue;
    }
    const title = r.page.meta.title === undefined && isItem(r.page) && r.page.cells?.role === 'fragment' ? { title: r.page.cells.id } : {};
    const page = { ...r.page, ...title, tags: [...new Set([...r.page.tags, ...(p.tags ?? [])])], ...(p.kind ? { kind: p.kind } : {}) } as LibraryPage;
    pages.push({ page, text: p.text, made: !!p.made });
  }
  return { pages, problems };
}

/** What cells says of a text: each diagnostic, its severity, and its line in the page where it has one. */
export interface CellsDiagnostic {
  readonly severity: 'error' | 'warning' | 'info';
  readonly message: string;
  /** The line in the page, from 1. */
  readonly line?: number;
}

/**
 * A cells page checked as cells checks it, for an editor: read (a fragment's frontmatter and text, a piece's), then
 * compiled with the person's fragments resolved (a fragment in cells' host, its own lines only placed), each
 * diagnostic placed on the page's lines. Nothing is rendered.
 */
export function checkCells(markdown: string, layer: LearnedLayer = EMPTY_LAYER): CellsDiagnostic[] {
  const read = readCells(markdown);
  if ('problems' in read) {
    return read.problems.map((p) => {
      const m = /^line (\d+): ([\s\S]*)$/.exec(p);
      return m ? { severity: 'error', message: m[2]!, line: Number(m[1]) } : { severity: 'error', message: p };
    });
  }
  const lines = markdown.split('\n');
  const fence = lines.findIndex((l) => /^```cells\s*$/.test(l));
  const text = read.role === 'fragment' ? read.file.fragment.text : read.file.text;
  const own = text.split('\n').length;
  const resolve = resolverOf(layer);
  let source = text;
  if (read.role === 'fragment') {
    const a = audition(text, { resolve });
    if (a.why) return [{ severity: 'error', message: a.why }];
    source = a.text;
  }
  return compileSource(source, undefined, { resolve }).diagnostics.map((d) => ({
    severity: d.severity,
    message: d.message,
    ...(d.span.line >= 1 && d.span.line <= own && fence >= 0 ? { line: fence + 1 + d.span.line } : {}),
  }));
}

export type { CatalogueEntry, LearnedLayer, StylePoint };
