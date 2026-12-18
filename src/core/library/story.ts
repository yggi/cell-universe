/**
 * A page's story (decision 175): where it came from and what was done to it, read from its own facts, no history kept
 * for it: recorded from a device or an input, imported, an edit or a bounce of another page and the slices cut beside
 * it, each edit its recipe makes, and the pages made from it. Each line its time where the page keeps one and the pages
 * it names. Pure.
 */
import type { ItemPage, LibraryPage } from '../format/library';
import { recipeChanges } from './recipe-changes';

/** A line of a page's story. */
export interface StoryLine {
  /** When, as the page keeps it (`added`), where it keeps one. */
  readonly at?: string;
  readonly says: string;
  /** The pages it names, by name, in the order the words name them. */
  readonly refs: readonly string[];
  /** What it holds: a recipe's edits under the line that says the page was edited. */
  readonly under?: readonly StoryLine[];
}

const isItem = (p: LibraryPage | undefined): p is ItemPage =>
  !!p && (p.kind === 'recording' || p.kind === 'score' || p.kind === 'instrument' || p.kind === 'processor' || p.kind === 'data');
const sourceOf = (p: LibraryPage): string | undefined => (p.source && 'page' in p.source ? p.source.page : undefined);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The story of a page among the library's, the oldest first. */
export function storyOf(page: LibraryPage, pages: readonly LibraryPage[]): StoryLine[] {
  const by = new Map(pages.map((p) => [p.name, p]));
  const out: StoryLine[] = [];
  const at = page.added ? { at: page.added } : {};
  const from = sourceOf(page);
  const origin = from ? by.get(from) : undefined;
  const item = isItem(page) ? page : undefined;
  if (origin && isItem(origin) && item && item.attachment && origin.attachment === item.attachment) {
    // an edit of another page: the same file, its own recipe; the slices cut with it share its source and its file
    const siblings = pages.filter((p) => p.name !== page.name && sourceOf(p) === from && isItem(p) && p.attachment === item.attachment).map((p) => p.name);
    out.push({
      ...at,
      says: siblings.length ? `Chopped from ${origin.title}, with ${plural(siblings.length, 'other slice')}` : `An edit of ${origin.title}`,
      refs: [origin.name, ...siblings],
    });
  } else if (origin) {
    out.push({
      ...at,
      says:
        origin.kind === 'device'
          ? `Recorded from ${origin.title}`
          : isItem(origin) && origin.kind === 'recording' && item?.kind === 'recording'
            ? `Bounced from ${origin.title}`
            : `Made from ${origin.title}`,
      refs: [origin.name],
    });
  } else if (page.source && 'text' in page.source) {
    const t = page.source.text;
    out.push({ ...at, says: t.startsWith('input: ') ? `Recorded from ${t.slice('input: '.length)}` : `From ${t}`, refs: [] });
  } else if (page.added) out.push({ at: page.added, says: 'Added to the library', refs: [] });
  // a recording's recipe, each edit in the editor's words
  if (item?.kind === 'recording' && item.rate && item.frames !== undefined) {
    const edits = recipeChanges({}, item.recipe, item.frames, item.rate);
    if (edits.length) out.push({ says: 'Its recipe', refs: [], under: edits.map((e) => ({ says: e.to === 'on' || e.to === 'yes' ? e.label : `${e.label}: ${e.to}`, refs: [] })) });
  }
  // what was made from it
  const made = pages.filter((p) => sourceOf(p) === page.name).sort((a, b) => (a.added ?? '').localeCompare(b.added ?? ''));
  if (made.length) out.push({ says: `${plural(made.length, 'page')} made from it`, refs: made.map((p) => p.name) });
  return out;
}
