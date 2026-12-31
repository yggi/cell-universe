// How a page's audition is kept (decisions 190 and 210): read from the page below it where it has one, else from its own
// `audition:` key; kept as its library's version writes it, on a page below in version 16.
import { auditionFor, auditionName, auditionPageOf, auditionText, auditionYaml, withKey, type Audition, type LibraryPage } from '../core';
import { change } from './changes.svelte';
import { editPage } from './pages.svelte';
import { session } from './session.svelte';

const pageOf = (name: string) => session.library?.pages.get(name);

/** What a page keeps as its audition. */
export const keptAudition = (page: LibraryPage): Audition | undefined => auditionFor(page, pageOf);

/** An audition kept as a page's, as one change with one Undo; one that holds nothing takes its page away. */
export function keepAuditionOf(what: string, page: LibraryPage, a: Audition | undefined, say: string): Promise<boolean> {
  const there = auditionPageOf(page.name, pageOf);
  if (!there && !session.layered) return editPage(what, page, (t) => withKey(t, 'audition', auditionYaml(a)), say);
  return change(what, async () => {
    const path = `${auditionName(page.name)}.md`;
    const data = auditionText(page, a, there && (await session.textOf(there.name)));
    // (a key left on its page from before would be heard again once the page below it goes)
    const own = page.meta.audition === undefined ? undefined : withKey(await session.textOf(page.name), 'audition', undefined);
    if (own && 'problem' in own) throw new Error(`${page.title}: ${own.problem}`);
    const write = [...(data !== undefined ? [{ path, data }] : []), ...(own ? [{ path: `${page.name}.md`, data: own.text }] : [])];
    return { say, write, ...(there ? {} : { creates: data === undefined ? [] : [path] }), remove: there && data === undefined ? [path] : [] };
  });
}
