/**
 * Layers folded into one (decisions 149 and 168): a driver's layers over its hardware, a setup's own page over its base.
 * Each field folds by one rule, said once where the layers are kept: `one`, the uppermost layer that gives it; `by-key`,
 * every layer's items gathered by a key, an upper one's in the lower one's place; `first`, the same, the lowest's kept.
 * Where each item came from is kept, so a page can say which layer gave a row. Pure.
 */

/** How a field folds across layers. */
export type FoldRule = 'one' | 'by-key' | 'first';

/** A layer's items for a field, by the layer's id (bottom first). */
export interface LayerItems<T> {
  readonly layer: string;
  readonly items?: readonly T[] | undefined;
}

/** A list folded: its items in order, and the layer each came from, by its key. */
export interface FoldedList<T> {
  readonly items: T[];
  readonly from: ReadonlyMap<string, string>;
}

/**
 * Items of layers gathered by a key, bottom first: an upper layer's item of a key the lower gave takes its place
 * (`by-key`), or is passed by (`first`); a key new to the fold goes at its end.
 */
export function foldList<T>(layers: readonly LayerItems<T>[], key: (item: T) => string, rule: 'by-key' | 'first' = 'by-key'): FoldedList<T> {
  const items = new Map<string, T>();
  const from = new Map<string, string>();
  for (const l of layers)
    for (const x of l.items ?? []) {
      const k = key(x);
      if (rule === 'first' && items.has(k)) continue;
      items.set(k, x);
      from.set(k, l.layer);
    }
  return { items: [...items.values()], from };
}

/** A field one layer gives: the uppermost's that gives it, and which layer that is. */
export function foldOne<T>(layers: readonly { readonly layer: string; readonly value?: T | undefined }[]): { readonly value?: T; readonly from?: string } {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i]!;
    if (l.value !== undefined) return { value: l.value, from: l.layer };
  }
  return {};
}
