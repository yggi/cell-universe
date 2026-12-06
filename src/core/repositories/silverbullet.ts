/**
 * The SilverBullet adapter (decision 058, cell-universe#37 rung 5): a space of SilverBullet 3 over its HTTP API, its
 * listing `GET /.fs` and each file `GET /.fs/<path>`, read where it is in mode `remote`, never copied. Its pages are the
 * library's own format (decision 005), so each is read as the library reads a page, named under its repository's page.
 * SilverBullet's own `Library/` (its scripts, styles and bundled docs) and dot paths are no pages of the library. Pure.
 */
import { readEntry, type LibraryPage } from '../format/library';
import type { RemotePage } from '../cells/cells';
import type { Adapter } from './repository';

/** A SilverBullet space: the person's own pages, kept on their server, browsed where they are. */
export const SILVERBULLET: Adapter = {
  id: 'silverbullet',
  label: 'A SilverBullet space',
  about:
    'A SilverBullet space over its HTTP API: a library kept in a folder on a server, read where it is from any device, never copied; SilverBullet keeps its history and edits it as notes.',
  modes: ['remote'],
  writes: false,
  // the person's own pages, kept elsewhere: every kind stands in the lists
  lists: ['recording', 'score', 'instrument', 'processor', 'data', 'bundle', 'crate', 'device', 'setup'],
};

/** The SilverBullet version the adapter is written and tested against (its HTTP API). */
export const SILVERBULLET_VERSION = '3.0.1';

/** The space the local stack serves beside the app, on the app's own origin (`tools/local/`). */
export const LOCAL_SPACE = '/sb';

/** A file as SilverBullet's `GET /.fs` lists it. */
export interface SpaceFile {
  readonly name: string;
  readonly lastModified: number;
  readonly created?: number;
  readonly contentType?: string;
  readonly size?: number;
  readonly perm?: 'ro' | 'rw';
}

/** A space's address as a URL to its root, no trailing slash: `/sb` on the app's origin, or `https://host/sb`. */
export function spaceUrl(address: string, origin: string): string | { readonly problem: string } {
  const a = address.trim();
  if (!a) return { problem: 'A space is named by its address, /sb on this origin or https://host/sb' };
  if (/[?#\s]/.test(a)) return { problem: `${a}: a space's address has no ?, # or space` };
  const full = a.startsWith('/') ? `${origin.replace(/\/+$/, '')}${a}` : a;
  const m = /^(https?:\/\/[^/]+)(\/.*)?$/i.exec(full);
  if (!m) return { problem: `${a} is no web address: /sb, or https://host/sb` };
  return `${m[1]!.toLowerCase()}${(m[2] ?? '').replace(/\/+$/, '')}`;
}

/** Whether a listed file is a page of the library: Markdown, not SilverBullet's `Library/`, no dot folder, not `universe.md`. */
export function isSpacePage(file: SpaceFile): boolean {
  const n = file.name;
  return n.endsWith('.md') && !n.startsWith('Library/') && !n.split('/').some((part) => part.startsWith('.')) && n !== 'universe.md';
}

/** A space's file read as a page, named under its repository's page; or what is wrong with it. */
export function spacePage(root: string, path: string, text: string): RemotePage | { readonly problem: string } {
  const name = `${root}/${path.replace(/\.md$/, '')}`;
  const r = readEntry(name, text);
  if ('problems' in r) return { problem: `${path}: ${r.problems.map((p) => `line ${p.line}, ${p.message}`).join('; ')}` };
  return { page: rooted(root, r.page), text, made: false };
}

/**
 * A page's links named from the library's root: a link in a space names its page from the space's root (decision 058),
 * so a crate's members and a bundle's slots and placements are put under the repository's page once, as the space is read.
 */
function rooted(root: string, page: LibraryPage): LibraryPage {
  const at = (n: string) => `${root}/${n}`;
  if (page.kind === 'crate') return { ...page, members: page.members.map(at) };
  if (page.kind === 'bundle')
    return {
      ...page,
      slots: Object.fromEntries(Object.entries(page.slots).map(([k, l]) => [k, l.map((n) => (n === null ? n : at(n)))])),
      placements: page.placements.map((p) => (p.item ? { ...p, item: at(p.item) } : p)),
    };
  return page;
}

/** A space's pages read: each page, and each file that isn't one the library can read, named. */
export function spacePages(root: string, files: readonly { readonly path: string; readonly text: string }[]): { readonly pages: RemotePage[]; readonly problems: string[] } {
  const pages: RemotePage[] = [];
  const problems: string[] = [];
  for (const f of files) {
    const r = spacePage(root, f.path, f.text);
    if ('problem' in r) problems.push(r.problem);
    else pages.push(r);
  }
  return { pages, problems };
}
