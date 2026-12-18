/**
 * The default views as pages (decision 044): each kind's view reads its query from a note of the person's,
 * `views/<view>.md`, its first `query` block; the app writes them once, on a library's first opening with none, and
 * never over one the person changed. A view whose page is gone, or whose query doesn't read, runs its built-in default.
 * Pure.
 */
import type { LibraryFile } from '../format/names';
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

/** Where the screens' pages are kept (decision 089): a folder of their own under the views, so notes stay notes. */
export const SCREENS_FOLDER = `${VIEWS_FOLDER}/screens`;
export const screenPageName = (screen: string): string => `${SCREENS_FOLDER}/${screen}`;

/** The home as first written (decisions 089 and 174): the setup and the status grid, side by side. */
export const HOME_BODY = `
The home: what is plugged in and how it stands. Each block is drawn in the area its \`area\` names, in the home's layout; change, move or take one away and the home follows; delete this page and the home is drawn as first written. What happened is the context's History.

\`\`\`setup area=setup
current
\`\`\`

\`\`\`status area=status
large clock wires library storage
\`\`\`
`;
export const HOME_LAYOUT = 'home';

/**
 * The homes the app wrote before, as written (decision 174): a home page still as one of them was never the person's,
 * so the home is drawn as first written now, and Edit the home writes the new one over it.
 */
export const PAST_HOME_BODIES: readonly string[] = [
  `
The home: what is plugged in and how it stands. Each block is drawn in the area its \`area\` names, in the control room's layout; change, move or take one away and the home follows; delete this page and the home is drawn as first written.

\`\`\`setup area=setup
current
\`\`\`

\`\`\`lamps area=annunciator cols=3
\`\`\`

\`\`\`journal area=journal
limit 8
\`\`\`

\`\`\`gauges area=gauges
clock wires library storage
\`\`\`
`,
];

/** Whether a home page is one the app wrote before and the person never changed. */
export const isPastHome = (page: LibraryPage): boolean => {
  // a home written before decision 138 named the setup's area `mimic`
  const body = page.body.replaceAll('setup area=mimic', 'setup area=setup').trim();
  return PAST_HOME_BODIES.some((b) => b.trim() === body);
};

/** A screen's page as first written: a note titled as the screen, in its layout, its blocks the body. */
export function screenPage(screen: string, title: string, layout: string, body: string): LibraryFile {
  return { path: `${screenPageName(screen)}.md`, data: writePage({ frontmatter: { title, layout, tags: [] }, body }) };
}
export const homePage = (): LibraryFile => screenPage('home', 'Home', HOME_LAYOUT, HOME_BODY);

/** The views' pages a library lacks, when it has none of them: written once, never again once the person has any. */
export function viewPagesToWrite(pages: Iterable<LibraryPage>, views: readonly { readonly view: string; readonly title: string; readonly query: string }[]): LibraryFile[] {
  for (const p of pages) if (p.name.startsWith(`${VIEWS_FOLDER}/`)) return [];
  return [...views.map((v) => viewPage(v.view, v.title, v.query)), homePage()];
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
