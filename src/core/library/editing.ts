/**
 * Recordings edited without loss (decision 019): an edit is a new page beside the original, `source` the original,
 * the same attachment, its own recipe; overwriting the original's recipe is the person's choice, never the default; a
 * recording chopped is an edit per slice; an edit bounced is a page with a file of its own, the recipe made into bytes.
 */

import { readPage, writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { embed, linkTo, type ItemPage, type Recipe } from '../format/library';
import { slug, type LibraryFile, freeName, folderOf } from '../format/names';
import { normalTags } from './pages';
import { readWavInfo } from '../wav';

/** A recipe as a page writes it: its edits that change something, in a fixed order; none when it changes nothing. */
export function recipeValue(recipe: Recipe, frames?: number): { readonly [key: string]: YamlValue } | undefined {
  const out: { [key: string]: YamlValue } = {};
  if (recipe.start) out.start = recipe.start;
  if (recipe.end !== undefined && (frames === undefined || recipe.end < frames)) out.end = recipe.end;
  if (recipe.gain) out.gain = Math.round(recipe.gain * 10) / 10;
  if (recipe.fadeIn) out.fadeIn = recipe.fadeIn;
  if (recipe.fadeOut) out.fadeOut = recipe.fadeOut;
  if (recipe.reverse) out.reverse = true;
  if (recipe.normalise) out.normalise = true;
  if (recipe.fadeInCurve && recipe.fadeInCurve !== 'linear' && recipe.fadeIn) out.fadeInCurve = recipe.fadeInCurve;
  if (recipe.fadeOutCurve && recipe.fadeOutCurve !== 'linear' && recipe.fadeOut) out.fadeOutCurve = recipe.fadeOutCurve;
  if (recipe.envelope?.length)
    out.envelope = [...recipe.envelope]
      .sort((a, b) => a.at - b.at)
      .map((p) => ({ at: Math.round(p.at), db: Math.round(p.db * 10) / 10, ...(p.curve && p.curve !== 'linear' ? { curve: p.curve } : {}) }));
  if (recipe.channels !== undefined) out.channels = typeof recipe.channels === 'string' ? recipe.channels : [...recipe.channels];
  if (recipe.channels === 'mono' && recipe.pan) out.pan = Math.round(recipe.pan * 100) / 100;
  if (recipe.effect && Object.keys(recipe.effect).length)
    out.effect = Object.fromEntries(
      Object.keys(recipe.effect)
        .sort()
        .map((k) => [k, recipe.effect![k]!]),
    );
  return Object.keys(out).length ? out : undefined;
}

export interface EditOptions {
  readonly title: string;
  /** Whether a page of the library has a name. */
  readonly taken: (name: string) => boolean;
  readonly added?: string;
  /** Tags the new page takes beside the original's, the ones a person ticked among those suggested. */
  readonly tags?: readonly string[];
}

/** The original's tags with `more` added, or the frontmatter as it was when none are added. */
function tagged(fm: { [key: string]: YamlValue }, more: readonly string[] | undefined) {
  if (!more?.length) return;
  const had = Array.isArray(fm.tags) ? fm.tags.filter((t): t is string => typeof t === 'string') : typeof fm.tags === 'string' ? [fm.tags] : [];
  fm.tags = normalTags([...had, ...more]);
}

/**
 * An edit of a recording: a new page in its folder, named after the edit's title, keeping the original's keys and its
 * attachment, `source` the original, the recipe its own. The original's text is unchanged.
 */
export function editPage(original: ItemPage, text: string, recipe: Recipe, options: EditOptions): LibraryFile | { readonly problem: string } {
  const page = readPage(text);
  if ('problems' in page) return { problem: `${original.name}'s frontmatter does not read` };
  if (!original.attachment) return { problem: `${original.name} has no file to edit` };
  const name = freeName(`${folderOf(original.name)}${slug(options.title, 'edit')}`, options.taken);
  const fm: { [key: string]: YamlValue } = { ...page.frontmatter, title: options.title, source: linkTo(original.name) };
  delete fm.created;
  if (options.added) fm.added = options.added;
  tagged(fm, options.tags);
  const r = recipeValue(recipe, original.frames);
  if (r) fm.recipe = r;
  else delete fm.recipe;
  const body = `${embed(options.title, original.attachment)}\n\nAn edit of [[${original.name}]]: the same file, its own recipe.\n`;
  return { path: `${name}.md`, data: writePage({ frontmatter: fm, body, fenced: true }) };
}

/** The original's own recipe overwritten: every other key and its prose kept. */
export function withRecipe(text: string, recipe: Recipe, frames?: number): { readonly text: string } | { readonly problem: string } {
  const page = readPage(text);
  if ('problems' in page) return { problem: 'the frontmatter does not read' };
  const fm: { [key: string]: YamlValue } = { ...page.frontmatter };
  const r = recipeValue(recipe, frames);
  if (r) fm.recipe = r;
  else delete fm.recipe;
  return { text: writePage({ frontmatter: fm, body: page.body, fenced: true }) };
}

/** Where a recording is cut: at one frame, or a stretch of frames `[from, to]` left out between the slices either side (a dead band). */
export type Cut = number | readonly [number, number];

/** Cuts as stretches inside `[start, end]`, in order, the ones that touch or overlap made one. */
export function cutSpans(cuts: readonly Cut[], start: number, end: number): [number, number][] {
  const spans = cuts
    .map((c): [number, number] => (typeof c === 'number' ? [Math.round(c), Math.round(c)] : [Math.round(Math.min(c[0], c[1])), Math.round(Math.max(c[0], c[1]))]))
    .filter(([a, b]) => (a === b ? a > start && a < end : b > start && a < end))
    .map(([a, b]): [number, number] => [Math.max(a, start), Math.min(b, end)])
    .sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const out: [number, number][] = [];
  for (const s of spans) {
    const last = out[out.length - 1];
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
    else out.push(s);
  }
  return out;
}

/**
 * A recording cut at frames into slices, each the recipe trimmed to its stretch (fades kept within it, reverse and
 * gain kept): the stretch between the recipe's start and end, cut where the cuts fall inside it, a cut's dead band
 * belonging to no slice. `each` is laid over every slice's recipe (each normalised, each faded).
 */
export function slices(recipe: Recipe, frames: number, cuts: readonly Cut[], each: Recipe = {}): Recipe[] {
  const start = recipe.start ?? 0;
  const end = Math.min(recipe.end ?? frames, frames);
  const spans = cutSpans(cuts, start, end);
  const edges: [number, number][] = [];
  let from = start;
  for (const [a, b] of spans) {
    edges.push([from, a]);
    from = b;
  }
  edges.push([from, end]);
  const out: Recipe[] = [];
  for (const [a, b] of edges) {
    const n = b - a;
    if (n <= 0) continue;
    const r: Recipe = { ...recipe, ...each, start: a, end: b };
    const fadeIn = r.fadeIn ? Math.min(r.fadeIn, n) : 0;
    const fadeOut = r.fadeOut ? Math.min(r.fadeOut, n) : 0;
    const { fadeIn: _i, fadeOut: _o, ...rest } = r;
    out.push({ ...rest, ...(fadeIn ? { fadeIn } : {}), ...(fadeOut ? { fadeOut } : {}) });
  }
  return out;
}

/** A slice as the person named it, with the tags they took for it. */
export interface NamedSlice {
  readonly recipe: Recipe;
  readonly title: string;
  readonly tags?: readonly string[];
}
const isNamed = (p: Recipe | NamedSlice): p is NamedSlice => 'recipe' in p && 'title' in p;

/**
 * The pages of a recording chopped: one edit per slice, titled as named or `<title> 1`, `<title> 2`…, none named twice.
 */
export function slicePages(original: ItemPage, text: string, parts: readonly (Recipe | NamedSlice)[], options: EditOptions): LibraryFile[] | { readonly problem: string } {
  const made = new Set<string>();
  const out: LibraryFile[] = [];
  for (const [i, p] of parts.entries()) {
    const r = isNamed(p) ? p.recipe : p;
    const title = isNamed(p) ? p.title : `${options.title} ${i + 1}`;
    const tags = isNamed(p) ? p.tags : options.tags;
    const f = editPage(original, text, r, { ...options, title, tags, taken: (n) => options.taken(n) || made.has(n) });
    if ('problem' in f) return f;
    made.add(f.path.slice(0, -3));
    out.push(f);
  }
  return out;
}

/**
 * An edit bounced: a new page with a file of its own (the rendition's bytes, written beside it), `source` the
 * original, no recipe, its audio as the file says; the original unchanged.
 */
export function bouncedPage(
  original: ItemPage,
  text: string,
  wav: { readonly bytes: Uint8Array; readonly hash: string; readonly rate: number; readonly frames: number; readonly bits?: number },
  options: EditOptions,
): LibraryFile[] | { readonly problem: string } {
  const page = readPage(text);
  if ('problems' in page) return { problem: `${original.name}'s frontmatter does not read` };
  const name = freeName(`${folderOf(original.name)}${slug(options.title, 'bounce')}`, options.taken);
  const file = `${name.split('/').pop()}.wav`;
  const fm: { [key: string]: YamlValue } = {
    ...page.frontmatter,
    title: options.title,
    source: linkTo(original.name),
    format: 'wav',
    attachment: file,
    hash: wav.hash,
    rate: wav.rate,
    channels: channelsOf(wav.bytes),
    bits: wav.bits ?? 16,
    frames: wav.frames,
  };
  delete fm.recipe;
  delete fm.created;
  if (options.added) fm.added = options.added;
  tagged(fm, options.tags);
  const at = typeof page.frontmatter.rate === 'number' && page.frontmatter.rate !== wav.rate ? `, resampled to ${wav.rate} Hz` : '';
  const body = `${embed(options.title, file)}\n\nBounced from [[${original.name}]]: its recipe made into the file${at}.\n`;
  return [
    { path: `${folderOf(original.name)}${file}`, data: wav.bytes },
    { path: `${name}.md`, data: writePage({ frontmatter: fm, body, fenced: true }) },
  ];
}

/** A bounce's channels, as its file says: a stereo edit kept stereo (decision 086). */
const channelsOf = (bytes: Uint8Array): number => {
  const i = readWavInfo(bytes);
  return 'problem' in i ? 1 : i.channels;
};

/**
 * A recording overwritten by its edit bounced (decision 075): its page keeps every key and its prose, its file the new
 * bytes, its audio keys as the file says, no recipe. The file is written where it was, or, where another page plays the
 * same file (an edit of it), as `file` beside it, so that page sounds as it did.
 */
export function overwrittenPage(
  original: ItemPage,
  text: string,
  wav: { readonly bytes: Uint8Array; readonly hash: string; readonly rate: number; readonly frames: number; readonly bits?: number },
  file?: string,
): LibraryFile[] | { readonly problem: string } {
  const page = readPage(text);
  if ('problems' in page) return { problem: `${original.name}'s frontmatter does not read` };
  if (!original.attachment) return { problem: `${original.name} has no file to overwrite` };
  const attachment = file ?? original.attachment;
  const fm: { [key: string]: YamlValue } = {
    ...page.frontmatter,
    format: 'wav',
    attachment,
    hash: wav.hash,
    rate: wav.rate,
    channels: channelsOf(wav.bytes),
    bits: wav.bits ?? 16,
    frames: wav.frames,
  };
  delete fm.recipe;
  const body = file ? page.body.split(`](${encodeURI(original.attachment)})`).join(`](${encodeURI(attachment)})`) : page.body;
  return [
    { path: `${folderOf(original.name)}${attachment}`, data: wav.bytes },
    { path: `${original.name}.md`, data: writePage({ frontmatter: fm, body, fenced: true }) },
  ];
}
