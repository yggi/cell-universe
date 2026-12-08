// A folder of the library as a place of its own (decision 108): the pages kept in it, those below it, and the folders
// it holds, read from the pages' names, since a folder is nothing but where pages are kept. Its page is the Folders
// view at its path (`#/folders/recordings/imported`), drawn from the blocks providers declare for a folder.
import type { LibraryPage } from '../core';
import { folderOf, type PageKind } from './kinds';
import { listed, remotes } from './remotes.svelte';
import { session } from './session.svelte';

/** A folder: its path ('' the library's top), its last name, what is kept in it and below it, the folders in it. */
export interface Folder {
  readonly path: string;
  readonly name: string;
  /** The pages kept in it, not in a folder below it. */
  readonly pages: readonly LibraryPage[];
  /** Every page in it or below it. */
  readonly below: readonly LibraryPage[];
  /** The folders in it, each with how many pages are in it or below it, by name. */
  readonly folders: readonly { readonly path: string; readonly name: string; readonly count: number; readonly kinds: readonly PageKind[] }[];
}

/** The pages a folder can hold: the library's, and those a repository lists (decision 043), as the tree shows them. */
export const folderable = (): LibraryPage[] => [...(session.library?.pages.values() ?? []), ...remotes.all.filter(listed)];

/** Whether a page is in a folder or below it. */
export const under = (path: string, name: string): boolean => !path || name.startsWith(`${path}/`);

const byTitle = (a: LibraryPage, b: LibraryPage) => a.title.localeCompare(b.title, undefined, { numeric: true });

/** The folder at a path, or none when no page is kept in it or below it (the top always is one). */
export function folderAt(path: string, pages: readonly LibraryPage[] = folderable()): Folder | undefined {
  const at = path.replace(/^\/+|\/+$/g, '');
  const below = pages.filter((p) => under(at, p.name)).sort(byTitle);
  if (at && !below.length) return undefined;
  const direct = below.filter((p) => folderOf(p.name) === at);
  const inner = new Map<string, LibraryPage[]>();
  for (const p of below) {
    const rest = at ? p.name.slice(at.length + 1) : p.name;
    const cut = rest.indexOf('/');
    if (cut < 0) continue;
    const sub = at ? `${at}/${rest.slice(0, cut)}` : rest.slice(0, cut);
    inner.set(sub, [...(inner.get(sub) ?? []), p]);
  }
  const folders = [...inner]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([sub, list]) => ({ path: sub, name: sub.slice(sub.lastIndexOf('/') + 1), count: list.length, kinds: [...new Set(list.map((p) => p.kind))] }));
  return { path: at, name: at.slice(at.lastIndexOf('/') + 1), pages: direct, below, folders };
}

/** Whether a set of pages is mostly recordings, so it is drawn on an atlas first (decision 103). */
export const mostlyRecordings = (pages: readonly LibraryPage[]): boolean => pages.length > 0 && pages.filter((p) => p.kind === 'recording').length * 2 >= pages.length;
