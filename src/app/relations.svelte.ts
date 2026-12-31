// How the app shows the library's relations (decision 034, over `relationsOf` in core): a name each way for each key,
// whether a page holds the pages at its other end (a crate its members, a device the snapshots read from it), and
// whether a key gives a page its owner (a snapshot is shown under its device). The tree's branches, the trail's
// parents and every page's Related block ask these, and nothing else.
import { relationsOf, type Edge, type LibraryPage, type Relations } from '../core';
import { session } from './session.svelte';

export interface KeyShown {
  /** What the edges leaving a page are, and what the edges reaching it are. */
  readonly out: string;
  readonly in: string;
  /** Which end a page holds in the tree: its edges `out` (a crate's members) or `in` (a device's snapshots). */
  readonly holds?: 'out' | 'in';
  /** The page at the edge's far end owns this one: it is shown under it, not under its kind. */
  readonly owner?: boolean;
}

export const KEYS: { readonly [key: string]: KeyShown } = {
  members: { out: 'Members', in: 'In crates', holds: 'out' },
  slots: { out: 'In its slots', in: 'In bundles', holds: 'out' },
  device: { out: 'Read from', in: 'Snapshots', holds: 'in', owner: true },
  for: { out: 'For', in: 'For it', holds: 'in' },
  source: { out: 'Made from', in: 'Made from it' },
  // a kept performance shown under the score it performs, not among processors (#272)
  performs: { out: 'Performs', in: 'Performances', holds: 'in', owner: true },
  // an audition kept as a page of its own, under the page it auditions (decision 210)
  auditions: { out: 'Auditions', in: 'Its audition', holds: 'in', owner: true },
  // what a page has open, listed among the open changes, no row in the tree (decision 211)
  drafts: { out: 'Draft of', in: 'Its draft' },
  // a device's page kept as text, opened as that page, no row either (decision 221)
  'lays out': { out: 'A page of', in: 'Its pages as text' },
  over: { out: 'Heard over', in: 'Auditions over it' },
  with: { out: 'Accompanied by', in: 'Accompanies' },
  voices: { out: 'Plays on', in: 'Performances on it' },
  mentions: { out: 'Mentions', in: 'Mentioned by' },
};
const shown = (key: string): KeyShown => KEYS[key] ?? { out: key, in: `${key} ←` };

const EMPTY: Relations = { edges: [], from: () => [], to: () => [] };

class Shown {
  readonly current = $derived(session.library ? relationsOf(session.library) : EMPTY);
}
const rel = new Shown();
export const relations = (): Relations => rel.current;

export interface Group {
  readonly key: string;
  readonly dir: 'out' | 'in';
  readonly label: string;
  readonly pages: readonly LibraryPage[];
}

/** A page's relations, both ways, a group per key and way, in the order of `KEYS`. */
export function groupsOf(page: LibraryPage, only?: (k: KeyShown, dir: 'out' | 'in') => boolean): Group[] {
  const pages = session.library?.pages;
  if (!pages) return [];
  const r = rel.current;
  const by = new Map<string, Group & { pages: LibraryPage[] }>();
  const put = (e: Edge, dir: 'out' | 'in') => {
    const k = shown(e.key);
    if (only && !only(k, dir)) return;
    const other = pages.get(dir === 'out' ? e.to : e.from);
    if (!other) return;
    const id = `${dir}:${e.key}`;
    const g = by.get(id) ?? { key: e.key, dir, label: dir === 'out' ? k.out : k.in, pages: [] };
    if (!g.pages.includes(other)) g.pages.push(other);
    by.set(id, g);
  };
  for (const e of r.from(page.name)) put(e, 'out');
  for (const e of r.to(page.name)) put(e, 'in');
  const order = Object.keys(KEYS);
  return [...by.values()].sort((a, b) => (order.indexOf(a.key) + 1 || 99) - (order.indexOf(b.key) + 1 || 99) || (a.dir === b.dir ? 0 : a.dir === 'out' ? -1 : 1));
}

/** The groups of pages a page holds in the tree. */
export const heldGroups = (page: LibraryPage): Group[] => groupsOf(page, (k, dir) => k.holds === dir);

/** The page that owns this one, if a key says so: a snapshot's device. */
export function ownerOf(page: LibraryPage): LibraryPage | undefined {
  for (const e of rel.current.from(page.name)) if (shown(e.key).owner) return session.library?.pages.get(e.to);
  return undefined;
}
