// Cuts handed to the sample editor for a page (decision 089): a direct take's slices, found by the trigger while it
// recorded, become the cuts its editor opens with, however often it is mounted; once there, they follow the editor's own
// cuts. Kept for this visit only.

const seeds = new Map<string, [number, number][]>();

/** A page's cuts, frames from its start, for its editor to open with. */
export const seedCuts = (page: string, cuts: readonly number[]): void =>
  void seeds.set(
    page,
    cuts.map((f) => [f, f]),
  );

/** A page's seeded cuts, each `[from, to]`, if it has any. */
export const seededCuts = (page: string): [number, number][] | undefined => seeds.get(page)?.map(([a, b]) => [a, b]);

/** The editor's cuts kept for a page that was seeded, so a later mount opens with them as they now are. */
export function followSeed(page: string, cuts: readonly (readonly [number, number])[]): void {
  if (seeds.has(page))
    seeds.set(
      page,
      cuts.map(([a, b]) => [a, b]),
    );
}
