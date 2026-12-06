// Where a page belongs beside its kind: what a device holds (its snapshots, the bundles laid out for its driver, the
// instruments of its engines) and what a crate or a bundle holds, for the tree's branches and the bar's trail.
import { driverOf, isItem, isSnapshot, slotted, type BundlePage, type DevicePage, type ItemPage, type LibraryPage } from '../core';

export interface Held {
  /** Bundles laid out for its driver (a Circuit Tracks pack), snapshots aside. */
  readonly bundles: readonly BundlePage[];
  /** What was read from it, the latest first. */
  readonly snapshots: readonly BundlePage[];
  /** Instruments for an engine it hosts. */
  readonly instruments: readonly ItemPage[];
}

/** What a device holds, by its page and its driver. */
export function heldBy(device: DevicePage, pages: Iterable<LibraryPage>): Held {
  const engines = driverOf(device.driver)?.engines ?? [];
  const bundles: BundlePage[] = [];
  const snapshots: BundlePage[] = [];
  const instruments: ItemPage[] = [];
  for (const p of pages) {
    if (isSnapshot(p)) {
      if (p.device === device.name) snapshots.push(p);
    } else if (p.kind === 'bundle') {
      if (p.layout?.startsWith(`${device.driver}/`)) bundles.push(p);
    } else if (isItem(p) && p.kind === 'instrument' && p.engine && engines.includes(p.engine)) instruments.push(p);
  }
  const byTitle = (a: LibraryPage, b: LibraryPage) => a.title.localeCompare(b.title, undefined, { numeric: true });
  return {
    bundles: bundles.sort(byTitle),
    snapshots: snapshots.sort((a, b) => (b.taken ?? '').localeCompare(a.taken ?? '')),
    instruments: instruments.sort(byTitle),
  };
}

/** The device a page is shown under: a snapshot's own device, when its page is in the library. */
export function ownerOf(page: LibraryPage, pages: ReadonlyMap<string, LibraryPage>): DevicePage | undefined {
  if (!isSnapshot(page)) return undefined;
  const d = pages.get(page.device);
  return d?.kind === 'device' ? d : undefined;
}

/** The pages a crate or a bundle holds, each once, in its order. */
export const membersOf = (page: LibraryPage): readonly string[] => (page.kind === 'crate' ? [...new Set(page.members)] : page.kind === 'bundle' ? slotted(page.slots) : []);
