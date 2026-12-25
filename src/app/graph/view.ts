// What the net's nodes and wires ask of the view they stand in (decision 207): the net says where everything is and never
// changes with a value, so what a cell shows, what is plugged into a jack and what is chosen are asked for as they are
// drawn, and a value turned draws its cell anew and no wire.
import type { Snippet } from 'svelte';
import type { NetCell, NodeAt, PluggedIn } from '../../core';
import type { NetNode, NetRow } from '../../core/graph';

export interface NetView {
  /** What a row's cell shows, by its column. */
  readonly cell: (row: NetRow, column: string) => NetCell | undefined;
  /** What stands in a cell of its own making (a sequence's steps). */
  readonly own?: Snippet<[NodeAt, string]> | undefined;
  /** What the setup has at a jack; none said, not asked. */
  readonly plugged?: ((n: NetNode) => readonly (PluggedIn & { readonly href?: string | undefined })[] | undefined) | undefined;
  readonly chosen: NodeAt | undefined;
  readonly choose: (at: NodeAt) => void;
  /** The rows that are another by another name, shown or left out again. */
  readonly aliases: () => void;
  /** What is inside a node, shown in the graph's place. */
  readonly enter: (node: string) => void;
  /** Whether what passes by a switch is heard now. */
  readonly heard: (when: NetRow['when']) => boolean;
}

/** The place a row is, where it is one of the graph's: a step of a chain its whole node. */
export const placeOf = (n: Pick<NetNode, 'chain' | 'plain'>, r: NetRow): NodeAt | undefined => (r.of ? (n.chain || n.plain ? { node: r.of.node } : r.of) : undefined);
