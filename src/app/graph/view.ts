// What the net's nodes and wires ask of the view they stand in (decision 207): the net says where everything is and never
// changes with a value, so what a cell shows, what is plugged into a jack and what is chosen are asked for as they are
// drawn, and a value turned draws its cell anew and no wire.
import type { Snippet } from 'svelte';
import type { NetCell, NodeAt, PluggedIn } from '../../core';
import type { NetNode, NetRow, NetWire } from '../../core/graph';

/** What a place is besides what the graph says of it: a play's part by its colour, the page it stands for, what stands in its way. */
export interface Told {
  /** What it is, in place of its role. */
  readonly word?: string | undefined;
  readonly colour?: string | undefined;
  /** Its page: its title a link there, where nothing is set on it here. */
  readonly href?: string | undefined;
  /** Where it meets another graph (a device in its setup): the word on its link, and what that says. */
  readonly seam?: { readonly href: string; readonly word: string; readonly words: string } | undefined;
  readonly verdict?: 'look' | 'warn' | undefined;
  readonly says?: string | undefined;
  /** The part it is of: pointed at, that part is followed. */
  readonly part?: string | undefined;
  readonly faded?: boolean | undefined;
  /** Lit as chosen, beside the one place whose face is open: a part's rows. */
  readonly chosen?: boolean | undefined;
  /** Something is asked or said about it this moment (decision 175). */
  readonly moment?: boolean | undefined;
  /** Why it stays where it is, in a word or two on it (`this page`). */
  readonly fixed?: { readonly word: string; readonly words: string } | undefined;
  /** Not here now, or left out of what the graph is of. */
  readonly standing?: 'away' | 'outside' | undefined;
  /** Takes it off. */
  readonly remove?: (() => void) | undefined;
  /** Puts something before it in its chain. */
  readonly before?: (() => void) | undefined;
}

/** What a wire is besides what it carries: whose, whether something passes on it now, and what puts something on it. */
export interface WireTold {
  readonly colour?: string | undefined;
  readonly part?: string | undefined;
  readonly lit?: boolean | undefined;
  readonly faded?: boolean | undefined;
  readonly add?: (() => void) | undefined;
  /** Where that goes, by name, for whoever looks for it. */
  readonly at?: string | undefined;
  /** What it stands for, by its key, and how that is now. */
  readonly key?: string | undefined;
  readonly state?: string | undefined;
  /** What it says in full. */
  readonly says?: string | undefined;
  /** A word on it; at its start where it is that end's to say. */
  readonly words?: string | undefined;
  readonly from?: 'start' | undefined;
  /** How it is drawn where that says how it is: whole where neither. */
  readonly drawn?: 'dashed' | 'dotted' | undefined;
  readonly arrow?: boolean | undefined;
  readonly chosen?: boolean | undefined;
  readonly choose?: (() => void) | undefined;
}

/** A row's port, by its node and its side: what a wire is drawn from or to. */
export interface PortAt {
  readonly node: string;
  readonly row: string;
}

export interface NetView {
  /** What a row's cell shows, by its column. */
  readonly cell: (row: NetRow, column: string) => NetCell | undefined;
  /** What stands in a cell of its own making (a sequence's steps). */
  readonly own?: Snippet<[NodeAt, string]> | undefined;
  /** What the setup has at a jack; none said, not asked. */
  readonly plugged?: ((n: NetNode) => readonly (PluggedIn & { readonly href?: string | undefined })[] | undefined) | undefined;
  readonly chosen: NodeAt | undefined;
  /** A place pressed; none, a graph only read. */
  readonly choose?: ((at: NodeAt) => void) | undefined;
  /** What a node, or a row of it, is besides. */
  readonly about?: ((at: NodeAt) => Told | undefined) | undefined;
  readonly wire?: ((w: NetWire) => WireTold | undefined) | undefined;
  /** The part pointed at, by what is pointed at; none, nothing. */
  readonly follow?: ((part: string | undefined) => void) | undefined;
  /** How loud a row is as it plays, a share of its meter; none, no meter. */
  readonly meter?: ((at: NodeAt) => number | undefined) | undefined;
  /** What a place holds, in the strip the net left for it. */
  readonly strip?: Snippet<[NodeAt]> | undefined;
  /** What may be dragged to another place in a chain, and let go with its top at a height of the net's. */
  readonly drag?: { readonly can: (node: string) => boolean; readonly drop: (node: string, y: number) => void } | undefined;
  /** Where nodes were let go, all of them, by id: one is moved freely then, and every one keeps where it stands. */
  readonly place?: ((at: Readonly<Record<string, { readonly x: number; readonly y: number }>>) => void) | undefined;
  /** A wire drawn by hand, from a row's way out to another's way in: which ports take one, and which two go together. */
  readonly connect?: { readonly port: (at: PortAt) => boolean; readonly can: (from: PortAt, to: PortAt) => boolean; readonly make: (from: PortAt, to: PortAt) => void } | undefined;
  /** What stands in a node besides its rows, in the room the net left for it: in its head, on its edge, between its two sides, at its foot. */
  readonly mark?: Snippet<[string]> | undefined;
  readonly edge?: Snippet<[string]> | undefined;
  readonly between?: Snippet<[NetNode]> | undefined;
  readonly foot?: Snippet<[string]> | undefined;
  /** The rows that are another by another name, shown or left out again. */
  readonly aliases?: () => void;
  /** What is inside a node, shown in the graph's place. */
  readonly enter?: (node: string) => void;
  /** Whether what passes by a switch is heard now. */
  readonly heard: (when: NetRow['when']) => boolean;
}

/** What a rack needs of a view besides: every place's face open where it stands. */
export interface RackView {
  /** What its shut rows are kept under in this browser. */
  readonly id: string;
  readonly colour: (column: string) => string | undefined;
  /** What is set at a place, open: a node's without what its rows have of their own. */
  readonly face: Snippet<[NodeAt, string]>;
  /** The parameters set there, by id: what a face shows no cell says again. */
  readonly sets: (at: NodeAt) => ReadonlySet<string>;
}

/** The place a row is, where it is one of the graph's: a step of a chain its whole node. */
export const placeOf = (n: Pick<NetNode, 'plain'>, r: NetRow): NodeAt | undefined => (r.of ? (r.step || n.plain ? { node: r.of.node } : r.of) : undefined);
