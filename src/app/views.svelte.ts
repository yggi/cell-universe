// The kinds' views as pages (decision 044): each view's query read from `views/<view>.md`, a note of the person's,
// written once with the default on a library's first opening with none of them; the default where its page is gone.
import { homePage, isPastHome, screenPageName, viewPage, viewPageName, viewPagesToWrite, viewQuery } from '../core';
import { kindQuery, kindsOf } from './kinds';
import { route, VIEWS } from './route.svelte';
import { session } from './session.svelte';

/** Each kind's view: its id, its title, its default query. */
export const KIND_VIEWS = VIEWS.flatMap((v) =>
  kindsOf(v.id).length ? [{ view: v.id, title: v.label, kinds: kindsOf(v.id) as readonly string[], query: kindQuery(kindsOf(v.id)) }] : [],
);

/** The views' pages written where the library has none, once. */
export async function writeViews(): Promise<void> {
  const lib = session.library;
  if (!lib) return;
  const files = viewPagesToWrite(lib.pages.values(), KIND_VIEWS);
  if (files.length) await session.task('Writing the views…', () => session.write(files));
}

/** A kind's view's page opened, to change its query: written first with the default where it is gone. */
export async function editView(view: string): Promise<void> {
  const v = KIND_VIEWS.find((k) => k.view === view);
  if (!v) return;
  const name = viewPageName(view);
  if (!session.library?.pages.has(name) && !(await session.task(`Writing the ${v.title} view…`, () => session.write([viewPage(view, v.title, v.query)])))) return;
  route.go('data', name);
}

/** The home's page opened, to change its blocks (decision 089): written first as it was first written where it is gone, or still as the app wrote an older home (decision 174). */
export async function editHome(): Promise<void> {
  const name = screenPageName('home');
  const own = session.library?.pages.get(name);
  if ((!own || isPastHome(own)) && !(await session.task('Writing the home…', () => session.write([homePage()])))) return;
  route.go('data', name);
}

/** What a kind's view runs: its page's query, else its default. */
export function queryOf(view: string) {
  const v = KIND_VIEWS.find((k) => k.view === view);
  return viewQuery(session.library?.pages.get(viewPageName(view)), v?.query ?? 'pages');
}
