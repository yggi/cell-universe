// Chops handed to the sample editor for a page (decision 090): a direct take's slices, found by the trigger while it
// recorded, become the marks its editor opens with, however often it is mounted; once there, they follow the editor's
// own sections (decision 100). Kept for this visit only.
import { sectionsOf, type Recipe, type Sections } from '../../core';

const seeds = new Map<string, Sections | readonly number[]>();

/** A page's chops, frames from its start, for its editor to open with. */
export const seedCuts = (page: string, cuts: readonly number[]): void => void seeds.set(page, [...cuts]);

/** A page's seeded sections, if it was seeded: its chops over its recipe the first time, then as the editor left them. */
export function seededSections(page: string, recipe: Recipe, frames: number): Sections | undefined {
  const seed = seeds.get(page);
  if (!seed) return undefined;
  return 'marks' in seed ? seed : sectionsOf(recipe, frames, seed);
}

/** The editor's sections kept for a page that was seeded, so a later mount opens with them as they now are. */
export function followSeed(page: string, sections: Sections): void {
  if (seeds.has(page)) seeds.set(page, sections);
}
