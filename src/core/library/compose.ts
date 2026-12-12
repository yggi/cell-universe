/**
 * A pack composed from anything in the library: pages placed in a device's numbered slots, saved as a bundle before it is
 * ever a file (cell-universe#4). A project plays its pack's samples and patches by slot number, so a project carried away
 * from its pack's slots is warned about, never refused.
 */

import { writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { isItem, isWav, linked, slotted, type BundlePage, type ItemPage, type Library, type LibraryPage } from '../format/library';
import { PROJECT_FORMAT, SLOTS, sampleTimeWarnings } from '../circuit/pack';
import { CIRCUIT_ENGINE } from '../engines/circuit';
import { slug, type LibraryFile } from '../format/names';

export type SlotKind = keyof typeof SLOTS;
export const SLOT_KINDS: readonly SlotKind[] = ['samples', 'patches', 'projects'];
/** The layout of a Circuit Tracks pack (decision 012): a bundle of samples, patches and projects in their slots. */
export const PACK_LAYOUT = 'circuit-tracks/pack';

/** What each slot list holds, in words, and whether a page is one: a WAV recording, a Circuit instrument, a Circuit Tracks project. */
export const SLOT_HOLDS: { readonly [K in SlotKind]: string } = { samples: 'a WAV recording', patches: 'a Circuit Tracks instrument', projects: 'a Circuit Tracks project' };

export function fitsSlot(page: LibraryPage | undefined, what: SlotKind): page is ItemPage | BundlePage {
  if (!page || !('attachment' in page) || !page.attachment) return false;
  if (what === 'samples') return isItem(page) && page.kind === 'recording' && isWav(page);
  if (what === 'patches') return isItem(page) && page.kind === 'instrument' && page.engine === CIRCUIT_ENGINE;
  return page.kind === 'bundle' && page.format === PROJECT_FORMAT;
}

export interface Composition {
  readonly title: string;
  readonly color: string;
  readonly slots: { readonly [K in SlotKind]: readonly (string | null)[] };
  /** The bundle it was opened from, if any: saving writes back to it. */
  readonly bundle?: string;
}

const full = (list: readonly (string | null)[] | undefined, n: number) => Array.from({ length: n }, (_, i) => list?.[i] ?? null);

export function newComposition(title: string): Composition {
  return { title, color: 'blue', slots: { samples: full([], SLOTS.samples), patches: full([], SLOTS.patches), projects: full([], SLOTS.projects) } };
}

export function compositionOf(pack: BundlePage): Composition {
  return {
    title: pack.title,
    color: typeof pack.meta.color === 'string' ? pack.meta.color : 'blue',
    slots: { samples: full(pack.slots.samples, SLOTS.samples), patches: full(pack.slots.patches, SLOTS.patches), projects: full(pack.slots.projects, SLOTS.projects) },
    bundle: pack.name,
  };
}

/** The composition with `page` (or nothing) in a slot. */
export function place(c: Composition, what: SlotKind, slot: number, page: string | null): Composition {
  if (slot < 0 || slot >= SLOTS[what]) throw new RangeError(`${what} slot ${slot}: a pack has ${SLOTS[what]}`);
  return { ...c, slots: { ...c.slots, [what]: c.slots[what].map((p, i) => (i === slot ? page : p)) } };
}

/** The composition with two slots' contents swapped: a move onto an empty slot, or an exchange. */
export function swap(c: Composition, what: SlotKind, a: number, b: number): Composition {
  const list = [...c.slots[what]];
  [list[a], list[b]] = [list[b] ?? null, list[a] ?? null];
  return { ...c, slots: { ...c.slots, [what]: list } };
}

/** The first empty slot, or -1. */
export const firstEmpty = (c: Composition, what: SlotKind): number => c.slots[what].indexOf(null);

/** The kind of slot a page fits, if any. */
export const slotOf = (page: LibraryPage | undefined): SlotKind | undefined => SLOT_KINDS.find((what) => fitsSlot(page, what));

/**
 * The composition with each page that fits a slot in the next empty one of its kind, in order: a crate of samples, ticked
 * pages. A page already in it, one that fits nowhere and one past a full list are left out and counted.
 */
export function addTo(c: Composition, pages: readonly LibraryPage[]): { readonly composition: Composition; readonly placed: number; readonly left: number } {
  let placed = 0;
  for (const p of pages) {
    const what = slotOf(p);
    if (!what || c.slots[what].includes(p.name)) continue;
    const slot = firstEmpty(c, what);
    if (slot < 0) continue;
    c = place(c, what, slot, p.name);
    placed++;
  }
  return { composition: c, placed, left: pages.length - placed };
}

const trim = (list: readonly (string | null)[]) => {
  let n = list.length;
  while (n > 0 && list[n - 1] === null) n--;
  return list.slice(0, n);
};

/** The composition as a bundle, at its own name or `packs/<slug>`. */
export function compositionPage(c: Composition, options: { readonly added?: string; readonly previous?: BundlePage } = {}): LibraryFile {
  const name = c.bundle ?? `packs/${slug(c.title, 'pack')}`;
  const keep = options.previous?.meta ?? {};
  const frontmatter: { [key: string]: YamlValue } = {
    ...keep,
    kind: 'bundle',
    title: c.title,
    tags: [...new Set([...(options.previous?.tags ?? []), 'circuit-tracks', 'pack'])],
    ...(keep.added === undefined && options.added ? { added: options.added } : {}),
    layout: PACK_LAYOUT,
    color: c.color,
    slots: { samples: trim(c.slots.samples).map(linked), patches: trim(c.slots.patches).map(linked), projects: trim(c.slots.projects).map(linked) },
  };
  const body = options.previous?.body ?? 'A Circuit Tracks pack composed in cell-universe.\n';
  return { path: `${name}.md`, data: writePage({ frontmatter, body }) };
}

export interface Check {
  readonly problems: readonly string[];
  readonly warnings: readonly string[];
  /** The samples' length at 48 kHz, in seconds, against the pack's 196.6 s. */
  readonly seconds: number;
}

/** What is wrong with a composition (a slot naming no page of its kind) and what is odd (sample time, a project moved). */
export function checkComposition(library: Library, c: Composition): Check {
  const problems: string[] = [];
  const warnings: string[] = [];
  let seconds = 0;
  for (const what of SLOT_KINDS)
    c.slots[what].forEach((name, i) => {
      if (name === null) return;
      const page = library.pages.get(name);
      if (!fitsSlot(page, what)) problems.push(`${what} slot ${i}: ${name} is not ${SLOT_HOLDS[what]}`);
      else if (what === 'samples' && isItem(page) && page.frames && page.rate) {
        const r = page.recipe;
        seconds += (Math.min(r.end ?? page.frames, page.frames) - (r.start ?? 0)) / page.rate;
      }
    });
  warnings.push(...sampleTimeWarnings(seconds));
  c.slots.projects.forEach((name, i) => {
    const page = name ? library.pages.get(name) : undefined;
    if (!page) return;
    warnings.push(...projectMoves(library, c, page, i));
  });
  return { problems, warnings, seconds };
}

function projectMoves(library: Library, c: Composition, project: LibraryPage, slot: number): string[] {
  const from = project.source && 'page' in project.source ? library.pages.get(project.source.page) : undefined;
  if (!from || from.kind !== 'bundle') return [`project ${slot} "${project.title}": its pack is unknown, and it plays samples and patches by slot`];
  if (from.name === c.bundle) return [];
  const moved: string[] = [];
  for (const what of ['samples', 'patches'] as const)
    (from.slots[what] ?? []).forEach((was, i) => {
      if (was !== null && c.slots[what][i] !== was) moved.push(`${what === 'samples' ? 'sample' : 'patch'} ${i}`);
    });
  if (!moved.length) return [];
  const shown = moved.length > 6 ? `${moved.slice(0, 6).join(', ')} and ${moved.length - 6} more` : moved.join(', ');
  return [`project ${slot} "${project.title}" came from ${from.title}: it plays by slot, and ${shown} hold${moved.length === 1 ? 's' : ''} something else here`];
}

/** Every bundle and crate that holds a page, by the page's name; snapshots left out (what a device held, not a choice). */
export function usages(library: Library): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, string[]>();
  for (const page of library.pages.values()) {
    const held = page.kind === 'crate' ? page.members : page.kind === 'bundle' && page.device === undefined ? slotted(page.slots) : [];
    for (const m of new Set(held)) out.set(m, [...(out.get(m) ?? []), page.name]);
  }
  return out;
}
