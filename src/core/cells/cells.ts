/**
 * The person's cells fragments and pieces, as the library keeps them (decisions 003, 008, 039): each page read by cells
 * itself (`readFragment`, `readPiece`), never re-parsed here; the fragments handed to cells as its learned layer, so its
 * catalogue lists them beside the seed, its repository finds their neighbours in style space, and a piece's `from` lines
 * resolve to them; a piece, or a fragment heard alone through cells' `audition`, compiled and rendered to audio by
 * cells' renderer. cells computes; this keeps.
 */
import { codeShifts, compileSource, pieceAudio, readPiece, writePiece, type PieceFile } from '@yggi/cells';
import { isLibraryFragment, LIBRARY, nearestStyle, resolverOf, SEED_FILES } from '@yggi/cells/library';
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
export function layerOf(pages: readonly { readonly name: string; readonly text: string }[]): { readonly layer: LearnedLayer; readonly left: readonly string[] } {
  const filed: FragmentFile[] = [];
  const left: string[] = [];
  const ids = new Set<string>();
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
  }
  const layer: LearnedLayer = { ...EMPTY_LAYER, filed };
  const problems = layerProblems(layer);
  return problems.length ? { layer: EMPTY_LAYER, left: [...left, ...problems] } : { layer, left };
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
  const audio = pieceAudio(result, codeShifts(result), { seconds: ask.seconds, longest: Math.max(ask.seconds ?? 0, RENDER_SECONDS) });
  return {
    rate: audio.sampleRate,
    channels: audio.mix,
    peakDb: audio.loudness.peak,
    diagnostics: [...result.diagnostics.map((d) => d.message), ...audio.diagnostics.map((d) => `${d.voice} ${d.param}: ${d.message}`)],
  };
}

export type { CatalogueEntry, LearnedLayer, StylePoint };
