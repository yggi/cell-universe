/**
 * A pack composed from anything in the library: pages placed in a device's numbered slots, saved as a set page before it is
 * ever a file (cell-universe#4). A project plays its pack's samples and patches by slot number, so a project carried away
 * from its pack's slots is warned about, never refused.
 */

import { writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import type { Library, LibraryPage, SetPage } from '../format/library';
import { SAMPLE_SECONDS, SLOTS, slug, type LibraryFile } from '../circuit/pack';

export type SlotKind = keyof typeof SLOTS;
export const SLOT_KINDS: readonly SlotKind[] = ['samples', 'patches', 'projects'];
/** The page kind each slot list holds. */
export const KIND_OF: { readonly [K in SlotKind]: 'sample' | 'patch' | 'project' } = { samples: 'sample', patches: 'patch', projects: 'project' };

export interface Composition {
  readonly title: string;
  readonly color: string;
  readonly slots: { readonly [K in SlotKind]: readonly (string | null)[] };
  /** The set page it was opened from, if any: saving writes back to it. */
  readonly set?: string;
}

const full = (list: readonly (string | null)[] | undefined, n: number) => Array.from({ length: n }, (_, i) => list?.[i] ?? null);

export function newComposition(title: string): Composition {
  return { title, color: 'blue', slots: { samples: full([], SLOTS.samples), patches: full([], SLOTS.patches), projects: full([], SLOTS.projects) } };
}

export function compositionOf(set: SetPage): Composition {
  return {
    title: set.title,
    color: typeof set.meta.color === 'string' ? set.meta.color : 'blue',
    slots: { samples: full(set.slots.samples, SLOTS.samples), patches: full(set.slots.patches, SLOTS.patches), projects: full(set.slots.projects, SLOTS.projects) },
    set: set.name,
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

const trim = (list: readonly (string | null)[]) => {
  let n = list.length;
  while (n > 0 && list[n - 1] === null) n--;
  return list.slice(0, n);
};

/** The composition as a set page, at its own name or `sets/<slug>`. */
export function compositionPage(c: Composition, options: { readonly created?: string; readonly previous?: SetPage } = {}): LibraryFile {
  const name = c.set ?? `sets/${slug(c.title, 'pack')}`;
  const keep = options.previous?.meta ?? {};
  const frontmatter: { [key: string]: YamlValue } = {
    ...keep,
    kind: 'set',
    title: c.title,
    tags: [...new Set([...(options.previous?.tags ?? []), 'circuit-tracks', 'pack'])],
    ...(keep.created === undefined && options.created ? { created: options.created } : {}),
    color: c.color,
    slots: { samples: trim(c.slots.samples), patches: trim(c.slots.patches), projects: trim(c.slots.projects) },
  };
  delete frontmatter.members;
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
      if (!page || page.kind !== KIND_OF[what]) problems.push(`${what} slot ${i}: ${name} is no ${KIND_OF[what]} page`);
      else if (page.kind === 'sample' && page.frames && page.rate) {
        const r = page.recipe;
        seconds += (Math.min(r.end ?? page.frames, page.frames) - (r.start ?? 0)) / page.rate;
      } else if (page.kind === 'patch' && page.engine !== undefined && page.engine !== 'circuit')
        problems.push(`patches slot ${i}: ${page.title} is a patch for ${page.engine}, not the Circuit Tracks`);
    });
  if (seconds > SAMPLE_SECONDS) warnings.push(`${seconds.toFixed(1)} s of samples; a pack is said to hold ${SAMPLE_SECONDS} s`);
  c.slots.projects.forEach((name, i) => {
    const page = name ? library.pages.get(name) : undefined;
    if (!page) return;
    warnings.push(...projectMoves(library, c, page, i));
  });
  return { problems, warnings, seconds };
}

function projectMoves(library: Library, c: Composition, project: LibraryPage, slot: number): string[] {
  const from = project.source ? library.pages.get(project.source) : undefined;
  if (!from || from.kind !== 'set') return [`project ${slot} "${project.title}": its pack is unknown, and it plays samples and patches by slot`];
  if (from.name === c.set) return [];
  const moved: string[] = [];
  for (const what of ['samples', 'patches'] as const)
    (from.slots[what] ?? []).forEach((was, i) => {
      if (was !== null && c.slots[what][i] !== was) moved.push(`${what === 'samples' ? 'sample' : 'patch'} ${i}`);
    });
  if (!moved.length) return [];
  const shown = moved.length > 6 ? `${moved.slice(0, 6).join(', ')} and ${moved.length - 6} more` : moved.join(', ');
  return [`project ${slot} "${project.title}" came from ${from.title}: it plays by slot, and ${shown} hold${moved.length === 1 ? 's' : ''} something else here`];
}

/** Every set that holds a page, by the page's name. */
export function usages(library: Library): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, string[]>();
  for (const page of library.pages.values()) {
    if (page.kind !== 'set') continue;
    const held = new Set([...page.members, ...Object.values(page.slots).flat()]);
    for (const m of held) if (m !== null) out.set(m, [...(out.get(m) ?? []), page.name]);
  }
  return out;
}
