// What a list is filtered by (cell-universe decision 165): words searched, and facets, each a few values an item has
// (a patch's category, its genre, its tags). Within a facet any value picked lets an item through, across facets every
// facet must; a facet's values are counted over what the other facets and the words let through, so a count says what
// pressing it would show. Pure, for `Facets.svelte` and its callers.

/** One way a list is filtered: its name, and the values an item has under it. */
export interface Facet<T> {
  readonly id: string;
  readonly label: string;
  readonly of: (item: T) => readonly string[];
  /** The order its values are shown in; by count, then by name, where left out. */
  readonly order?: readonly string[];
}

/** What is picked, facet by facet. */
export type Picked = Readonly<Record<string, readonly string[]>>;

/** A facet's value, with how many items pressing it would show. */
export interface FacetValue {
  readonly value: string;
  readonly count: number;
  readonly picked: boolean;
}

/** A facet as it is drawn: its values counted. */
export interface FacetShown {
  readonly id: string;
  readonly label: string;
  readonly values: readonly FacetValue[];
}

const words = (query: string): string[] => query.toLowerCase().split(/\s+/).filter(Boolean);

/** Whether an item's text holds every word searched. */
const found = (text: string, ws: readonly string[]): boolean => {
  const t = text.toLowerCase();
  return ws.every((w) => t.includes(w));
};

/** Whether an item passes every facet picked but one (`but`), and the words. */
function passes<T>(item: T, facets: readonly Facet<T>[], picked: Picked, ws: readonly string[], text: (item: T) => string, but?: string): boolean {
  if (ws.length && !found(text(item), ws)) return false;
  for (const f of facets) {
    if (f.id === but) continue;
    const want = picked[f.id];
    if (want?.length && !f.of(item).some((v) => want.includes(v))) return false;
  }
  return true;
}

/** The items the words and the facets picked let through, in their order. */
export function filtered<T>(items: readonly T[], facets: readonly Facet<T>[], picked: Picked, query: string, text: (item: T) => string): T[] {
  const ws = words(query);
  return items.filter((i) => passes(i, facets, picked, ws, text));
}

/** Each facet's values, counted over what the other facets and the words let through; a picked value is kept at 0. */
export function shown<T>(items: readonly T[], facets: readonly Facet<T>[], picked: Picked, query: string, text: (item: T) => string): FacetShown[] {
  const ws = words(query);
  return facets.map((f) => {
    const counts = new Map<string, number>();
    for (const i of items) for (const v of f.of(i)) counts.set(v, 0);
    for (const i of items) if (passes(i, facets, picked, ws, text, f.id)) for (const v of new Set(f.of(i))) counts.set(v, (counts.get(v) ?? 0) + 1);
    const want = picked[f.id] ?? [];
    const rank = (v: string) => (f.order ? f.order.indexOf(v) : -1);
    const values = [...counts]
      .map(([value, count]) => ({ value, count, picked: want.includes(value) }))
      .sort((a, b) => (f.order ? rank(a.value) - rank(b.value) : b.count - a.count) || a.value.localeCompare(b.value));
    return { id: f.id, label: f.label, values };
  });
}

/** One value pressed or let go. */
export function toggled(picked: Picked, facet: string, value: string): Picked {
  const now = picked[facet] ?? [];
  const next = now.includes(value) ? now.filter((v) => v !== value) : [...now, value];
  const out: Record<string, readonly string[]> = { ...picked };
  if (next.length) out[facet] = next;
  else delete out[facet];
  return out;
}

/** Whether anything is picked or searched. */
export const filtering = (picked: Picked, query: string): boolean => words(query).length > 0 || Object.values(picked).some((v) => v.length > 0);
