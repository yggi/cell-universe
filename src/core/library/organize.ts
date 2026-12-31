/**
 * The library organised (decision 026): a bundle's slots by its layout, edited a slot at a time; a plain bundle (no
 * layout, docs/format.md) with lists of its own naming that grow as they fill; a crate's members sorted; a page moved
 * to another name with every link to it rewritten. Each gives whole pages' texts, the rest of each page kept.
 */
import { PROJECT_FORMAT, SLOTS } from '../circuit/pack';
import { freeName, slug, type LibraryFile } from '../format/names';
import { plugOf, plugText } from '../format/cables';
import { auditionName } from '../format/audition';
import { valueAddressOf, valueAddress } from '../format/layer';
import { attachmentPath, CRATE_ORDERS, isSnapshot, linkedPage, linkTo, linked, type BundlePage, type LibraryPage, LIBRARY_PAGE } from '../format/library';
import { readPage, writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { fitsSlot, PACK_LAYOUT, SLOT_HOLDS, type SlotKind } from './compose';
import { MULTITRACK_LAYOUT } from './multitrack';

/** One list of a bundle's slots as its layout has it. */
export interface SlotList {
  readonly key: string;
  /** Its slots' count when the layout fixes it; a plain bundle's lists grow. */
  readonly count?: number;
  /** What a slot takes, in words. */
  readonly holds: string;
  readonly fits: (page: LibraryPage | undefined) => boolean;
}

/** A bundle's slots as lists by name, a link or nothing in each. */
export type SlotMap = { readonly [key: string]: readonly (string | null)[] };

/** A layout: how a bundle's slots are laid out, and what each takes. */
export interface Layout {
  readonly id: string;
  readonly title: string;
  readonly lists: readonly SlotList[];
}

/** Anything a bundle can hold: a page, never a device or a snapshot of one. */
export const anyPage = (page: LibraryPage | undefined): boolean => !!page && page.kind !== 'device' && !isSnapshot(page);

const packList = (key: SlotKind): SlotList => ({ key, count: SLOTS[key], holds: SLOT_HOLDS[key], fits: (p) => fitsSlot(p, key) });

const recording = (p: LibraryPage | undefined): boolean => !!p && p.kind === 'recording' && !isSnapshot(p);

/** The layouts a bundle can be made in: the Circuit Tracks' pack (its driver's, decision 009), a multitrack (decision 084), and a plain bundle. */
export const LAYOUTS: readonly Layout[] = [
  { id: PACK_LAYOUT, title: 'Circuit Tracks pack', lists: [packList('samples'), packList('patches'), packList('projects')] },
  {
    id: MULTITRACK_LAYOUT,
    title: 'Multitrack',
    lists: [
      { key: 'tracks', holds: 'recordings, a track each', fits: recording },
      { key: 'master', count: 1, holds: 'a recording: the device’s own mix', fits: recording },
    ],
  },
];

/** A bundle's layout: its own named one, else a plain one of the lists it has (one, `items`, when it has none). */
export function layoutOf(bundle: BundlePage): Layout {
  const known = LAYOUTS.find((l) => l.id === bundle.layout);
  if (known) return known;
  const keys = Object.keys(bundle.slots);
  return {
    id: bundle.layout ?? '',
    title: bundle.layout ?? 'Plain bundle',
    lists: (keys.length ? keys : ['items']).map((key) => ({ key, holds: 'any page', fits: anyPage })),
  };
}

/** A bundle's slots as its layout lays them out: a fixed list padded to its count, a growing one as long as it is. */
export function slotsOf(bundle: BundlePage): SlotMap {
  const out: { [key: string]: (string | null)[] } = {};
  for (const l of layoutOf(bundle).lists) {
    const have = bundle.slots[l.key] ?? [];
    out[l.key] = Array.from({ length: l.count ?? have.length }, (_, i) => have[i] ?? null);
  }
  return out;
}

const trim = (list: readonly (string | null)[]) => {
  let n = list.length;
  while (n > 0 && list[n - 1] === null) n--;
  return list.slice(0, n);
};

/** A bundle page's text with its slots replaced, each list's empty tail left out; every other key kept. */
export function withSlots(text: string, slots: SlotMap): { readonly text: string } | { readonly problem: string } {
  const page = readPage(text);
  if ('problems' in page) return { problem: `its frontmatter does not read: ${page.problems[0]?.message ?? ''}` };
  const value: { [key: string]: YamlValue } = {};
  for (const [k, list] of Object.entries(slots)) value[k] = trim(list).map(linked);
  return { text: writePage({ frontmatter: { ...page.frontmatter, slots: value }, body: page.body, fenced: true }) };
}

/** Slots with a page put in one (or the slot emptied); a growing list grows to reach it. */
export function putIn(slots: SlotMap, key: string, at: number, page: string | null): SlotMap {
  const list = [...(slots[key] ?? [])];
  while (list.length <= at) list.push(null);
  list[at] = page;
  return { ...slots, [key]: list };
}

/** Slots with two swapped, within a list or across two: a move onto an empty slot, or an exchange. */
export function swapSlots(slots: SlotMap, a: { key: string; at: number }, b: { key: string; at: number }): SlotMap {
  const x = slots[a.key]?.[a.at] ?? null;
  const y = slots[b.key]?.[b.at] ?? null;
  return putIn(putIn(slots, a.key, a.at, y), b.key, b.at, x);
}

/** The list of a bundle's that takes a page first, if one does. */
export const listFor = (bundle: BundlePage, page: LibraryPage): SlotList | undefined => layoutOf(bundle).lists.find((l) => l.fits(page));

/** A bundle's slots with pages taken out: a fixed list's slots emptied, a growing list closing up. */
export function takenOut(bundle: BundlePage, names: readonly string[]): SlotMap {
  const out = new Set(names);
  const fixed = new Map(layoutOf(bundle).lists.map((l) => [l.key, l.count !== undefined]));
  return Object.fromEntries(
    Object.entries(slotsOf(bundle)).map(([k, list]) => [k, fixed.get(k) ? list.map((n) => (n !== null && out.has(n) ? null : n)) : list.filter((n) => n === null || !out.has(n))]),
  );
}

/** A growing list with a page inserted at a place (the rest moving down), or put at its end. */
export function insertAt(slots: SlotMap, key: string, at: number, page: string): SlotMap {
  const list = [...(slots[key] ?? [])];
  list.splice(Math.max(0, Math.min(at, list.length)), 0, page);
  return { ...slots, [key]: list };
}

/** A new plain bundle under `bundles/`, one list `items` holding these pages in order. */
export function newBundle(title: string, items: readonly string[], taken: (name: string) => boolean, added?: string): LibraryFile {
  const name = freeName(`bundles/${slug(title, 'bundle')}`, taken);
  const frontmatter: { [key: string]: YamlValue } = { kind: 'bundle', title: title.trim(), tags: [], ...(added ? { added } : {}), slots: { items: items.map(linkTo) } };
  return { path: `${name}.md`, data: writePage({ frontmatter, body: '' }) };
}

/** The ways a crate's members are put in order once. */
export const ORDERS = ['title', 'kind', 'length', 'added', 'reverse'] as const;
export type Order = (typeof ORDERS)[number];

/** Members in a new order: by title (numbers as numbers), kind, length, when added (the newest first), or turned round. */
export function ordered(members: readonly string[], by: Order, page: (name: string) => LibraryPage | undefined, length: (p: LibraryPage) => number | undefined): string[] {
  if (by === 'reverse') return [...members].reverse();
  const key = (n: string): string | number | undefined => {
    const p = page(n);
    if (!p) return undefined;
    if (by === 'kind') return `${p.kind} ${p.title.toLowerCase()}`;
    if (by === 'length') return length(p);
    if (by === 'added') return p.added;
    return p.title.toLowerCase();
  };
  const sign = by === 'added' ? -1 : 1;
  return [...members].sort((a, b) => {
    const x = key(a),
      y = key(b);
    // what has no value goes last, whichever way
    if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1;
    return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true }));
  });
}

/** The orders a crate can keep (`order:` on its page): put in it again whenever a page joins it. */
export const KEPT_ORDERS: readonly Order[] = CRATE_ORDERS;

/** The order a crate keeps, if it keeps one. */
export const orderOf = (crate: LibraryPage): Order | undefined => (crate.kind === 'crate' ? crate.order : undefined);

/** A frontmatter value with every link to `from` made a link to `to`, at any depth. */
function relink(v: YamlValue, from: string, to: string): YamlValue {
  if (typeof v === 'string') {
    if (linkedPage(v) === from) return linkTo(to);
    // (a cable's plug, its jack and channels kept: decision 209)
    const plug = v.startsWith('[[') ? plugOf(v) : undefined;
    return plug?.page === from ? plugText({ ...plug, page: to }) : v;
  }
  if (Array.isArray(v)) return v.map((x) => relink(x, from, to));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [relinkKey(k, from, to), relink(x, from, to)]));
  return v;
}

/** A key that is an address into `from` (a layer's `set`, decision 210) made one into `to`. */
function relinkKey(key: string, from: string, to: string): string {
  const at = key.startsWith('[[') ? valueAddressOf(key) : undefined;
  return at?.page === from ? valueAddress(to, at.at) : key;
}

/** A page's text with its links to one page made links to another; undefined when it has none. */
export function relinked(text: string, from: string, to: string): string | undefined {
  const page = readPage(text);
  if ('problems' in page || !page.fenced) return undefined;
  const frontmatter = relink(page.frontmatter, from, to) as { [key: string]: YamlValue };
  if (JSON.stringify(frontmatter) === JSON.stringify(page.frontmatter)) return undefined;
  return writePage({ frontmatter, body: page.body, fenced: true });
}

/** A page's name as a person may type it: a path of slugs, without `.md` or slashes at its ends. */
export function normalName(text: string): string {
  return text
    .trim()
    .replace(/\\/g, '/')
    .replace(/\.md$/i, '')
    .split('/')
    .map((part) => slug(part, ''))
    .filter(Boolean)
    .join('/');
}

/** What a move writes and removes: the page at its new name, its attachment beside it, and every page linking to it. */
export interface Move {
  readonly write: readonly { readonly path: string; readonly data: string | { readonly copyOf: string } }[];
  readonly remove: readonly string[];
  readonly relinked: readonly string[];
}

/**
 * A page moved to a new name (a rename of its file, or into another folder): refused when the name is taken, when the
 * attachment's new place holds another file, or when it would leave the library's own page. Its audition's page, below it
 * (decision 210), goes with it.
 */
export function movePlan(
  page: LibraryPage,
  to: string,
  texts: { readonly own: string; readonly linking: ReadonlyMap<string, string>; readonly audition?: string },
  exists: (path: string) => boolean,
): Move | { readonly problem: string } {
  const name = normalName(to);
  if (!name) return { problem: 'a page needs a name' };
  if (name === page.name) return { write: [], remove: [], relinked: [] };
  if (name === LIBRARY_PAGE) return { problem: `${LIBRARY_PAGE} is the library’s own page` };
  if (exists(`${name}.md`)) return { problem: `${name} is taken` };
  const write: Move['write'][number][] = [{ path: `${name}.md`, data: relinked(texts.own, page.name, name) ?? texts.own }];
  const remove = [`${page.name}.md`];
  const file = 'attachment' in page && page.attachment ? page.attachment : undefined;
  if (file) {
    const from = attachmentPath(page.name, file);
    const there = attachmentPath(name, file);
    if (there !== from) {
      if (exists(there)) return { problem: `${there} already holds another file` };
      write.push({ path: there, data: { copyOf: from } });
      remove.push(from);
    }
  }
  if (texts.audition !== undefined) {
    if (exists(`${auditionName(name)}.md`)) return { problem: `${auditionName(name)} is taken` };
    write.push({ path: `${auditionName(name)}.md`, data: relinked(texts.audition, page.name, name) ?? texts.audition });
    remove.push(`${auditionName(page.name)}.md`);
  }
  const changed: string[] = [];
  for (const [other, text] of texts.linking) {
    if (other === page.name || (texts.audition !== undefined && other === auditionName(page.name))) continue;
    const t = relinked(text, page.name, name);
    if (t !== undefined) {
      write.push({ path: `${other}.md`, data: t });
      changed.push(other);
    }
  }
  return { write, remove, relinked: changed };
}

/** Whether a bundle's slots are the person's to change: not a snapshot (what a device held), not a Circuit Tracks project. */
export const isEditableBundle = (p: LibraryPage): p is BundlePage => p.kind === 'bundle' && !isSnapshot(p) && p.format !== PROJECT_FORMAT;
