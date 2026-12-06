/**
 * The default views as pages (decision 044): each kind's view reads its query from a note of the person's,
 * `views/<view>.md`, its first `query` block; the app writes them once, on a library's first opening with none, and
 * never over one the person changed. A view whose page is gone, or whose query doesn't read, runs its built-in default.
 * Pure.
 */
import type { LibraryFile } from '../circuit/pack';
import type { LibraryPage } from '../format/library';
import { writePage } from '../format/page';
import { parseQuery, queriesIn, type Query } from './query';

/** Where the views' pages are kept. */
export const VIEWS_FOLDER = 'views';
export const viewPageName = (view: string): string => `${VIEWS_FOLDER}/${view}`;

/** A view's page as first written: a note titled as the view, its query the default, a line on what it does. */
export function viewPage(view: string, title: string, query: string): LibraryFile {
  return {
    path: `${viewPageName(view)}.md`,
    data: writePage({
      frontmatter: { title, tags: [] },
      body: `\nWhat the ${title} view shows: change the query and the view follows; delete this page and it runs its default again.\n\n\`\`\`query\n${query}\n\`\`\`\n`,
    }),
  };
}

/** The views' pages a library lacks, when it has none of them: written once, never again once the person has any. */
export function viewPagesToWrite(pages: Iterable<LibraryPage>, views: readonly { readonly view: string; readonly title: string; readonly query: string }[]): LibraryFile[] {
  for (const p of pages) if (p.name.startsWith(`${VIEWS_FOLDER}/`)) return [];
  return views.map((v) => viewPage(v.view, v.title, v.query));
}

/** What a view runs: its page's first query, where it reads, else the default; with why its page's was set aside. */
export function viewQuery(page: LibraryPage | undefined, fallback: string): { readonly text: string; readonly query: Query; readonly own: boolean; readonly problem?: string } {
  const own = page ? queriesIn(page.body)[0] : undefined;
  if (own !== undefined) {
    const q = parseQuery(own);
    if (!('problem' in q)) return { text: own, query: q, own: true };
    return { ...defaultOf(fallback), problem: `${page!.name}: ${q.problem}` };
  }
  return defaultOf(fallback);
}

function defaultOf(text: string) {
  const q = parseQuery(text);
  if ('problem' in q) throw new Error(`the default view ${text}: ${q.problem}`);
  return { text, query: q, own: false };
}
