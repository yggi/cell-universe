/**
 * Recordings edited without loss (decision 019): an edit is a new page beside the original, `source` the original,
 * the same attachment, its own recipe; overwriting the original's recipe is the person's choice, never the default; a
 * recording chopped is an edit per slice; an edit bounced is a page with a file of its own, the recipe made into bytes.
 */

import { readPage, writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { embed, linkTo, type ItemPage, type Recipe } from '../format/library';
import { slug, type LibraryFile, freeName, folderOf } from '../format/names';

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

/**
 * A recording cut at frames into slices, each the recipe trimmed to its stretch (fades kept within it, reverse and
 * gain kept): the stretch between the recipe's start and end, cut where the cuts fall inside it.
 */
export function slices(recipe: Recipe, frames: number, cuts: readonly number[]): Recipe[] {
  const start = recipe.start ?? 0;
  const end = Math.min(recipe.end ?? frames, frames);
  const at = [...new Set(cuts.map(Math.round))].filter((c) => c > start && c < end).sort((a, b) => a - b);
  const edges = [start, ...at, end];
  const out: Recipe[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const n = edges[i + 1]! - edges[i]!;
    out.push({
      ...recipe,
      start: edges[i]!,
      end: edges[i + 1]!,
      ...(recipe.fadeIn ? { fadeIn: Math.min(recipe.fadeIn, n) } : {}),
      ...(recipe.fadeOut ? { fadeOut: Math.min(recipe.fadeOut, n) } : {}),
    });
  }
  return out;
}

/** The pages of a recording chopped: one edit per slice, titled `<title> 1`, `<title> 2`…, none named twice. */
export function slicePages(original: ItemPage, text: string, parts: readonly Recipe[], options: EditOptions): LibraryFile[] | { readonly problem: string } {
  const made = new Set<string>();
  const out: LibraryFile[] = [];
  for (const [i, r] of parts.entries()) {
    const f = editPage(original, text, r, { ...options, title: `${options.title} ${i + 1}`, taken: (n) => options.taken(n) || made.has(n) });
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
    channels: 1,
    bits: wav.bits ?? 16,
    frames: wav.frames,
  };
  delete fm.recipe;
  delete fm.created;
  if (options.added) fm.added = options.added;
  const at = typeof page.frontmatter.rate === 'number' && page.frontmatter.rate !== wav.rate ? `, resampled to ${wav.rate} Hz` : '';
  const body = `${embed(options.title, file)}\n\nBounced from [[${original.name}]]: its recipe made into the file${at}.\n`;
  return [
    { path: `${folderOf(original.name)}${file}`, data: wav.bytes },
    { path: `${name}.md`, data: writePage({ frontmatter: fm, body, fenced: true }) },
  ];
}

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
    channels: 1,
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
