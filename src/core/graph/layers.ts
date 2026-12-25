/**
 * Values laid over a graph (decision 207): a setup is a set of open layers, each a page, and a change is a draft, a layer
 * below the page that holds the value now. Nothing is written into a page by turning a knob; a draft is moved elsewhere
 * by hand. Pure: the open layers come in, bottom first, and go out with the change in the right draft.
 */
import { foldOne } from '../layers';

export type LayerValue = number | string | boolean;

/** An open page: what it places and what it sets, by address (`bass.cutoff`, `[[devices/l6max#mixer/ch-3.level]]`). */
export interface Layer {
  readonly id: string;
  /** The page it is a draft of; `kept` in the library, or in `memory` alone (heard from a device). */
  readonly draft?: { readonly of: string; readonly in: 'library' | 'memory' };
  /** The nodes it places, by id: a page, its own. */
  readonly nodes?: readonly string[];
  readonly set?: Readonly<Record<string, LayerValue>>;
}

/** The node an address is on: the page of a link, else what stands before its row or its parameter. */
export const nodeOf = (address: string): string => /^\[\[([^\]#]+)/.exec(address)?.[1] ?? address.split(/[/.]/)[0]!;

/** An address's value over the open layers, and the layer that gives it. */
export const valueAt = (layers: readonly Layer[], address: string) => foldOne(layers.map((l) => ({ layer: l.id, value: l.set?.[address] })));

/** The layer that holds a value now: the highest that sets it, else the one that placed its node (its default stands there). */
export const holderOf = (layers: readonly Layer[], address: string): string | undefined =>
  valueAt(layers, address).from ?? layers.filter((l) => l.nodes?.includes(nodeOf(address))).at(-1)?.id;

/** A change laid in: into the draft that holds the value, else into the draft of the page that does, right over it. Unchanged where nothing open holds its node. */
export function changed(layers: readonly Layer[], address: string, value: LayerValue, keep: 'library' | 'memory'): readonly Layer[] {
  const holder = holderOf(layers, address);
  if (holder === undefined) return layers;
  const at = layers.findIndex((l) => l.id === holder);
  const own = layers[at]!.draft ? at : layers.findIndex((l) => l.draft?.of === holder);
  if (own < 0) return [...layers.slice(0, at + 1), { id: `${holder}/draft`, draft: { of: holder, in: keep }, set: { [address]: value } }, ...layers.slice(at + 1)];
  const draft = layers[own]!;
  // (one page has one draft: an edit in it keeps the whole of it)
  const kept = draft.draft!.in === 'library' ? 'library' : keep;
  return layers.map((l, i) => (i === own ? { ...draft, draft: { ...draft.draft!, in: kept }, set: { ...draft.set, [address]: value } } : l));
}
