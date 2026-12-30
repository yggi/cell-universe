/**
 * A grid turned on its side (decision 207): a line a column, read down as its signals go, and each node that columns go
 * through a frame across those: what splits them stands over the ones it gives, what mixes them under the ones it takes,
 * a mixer within another nearer to them. Read from the net as the grid is. It knows no device, no play and no value. Pure.
 */
import { gridOf, type GridCell, type GridColumn } from './grid';
import type { Net, NetNode, NetWire } from './net';

export interface RackColumn {
  readonly id: string;
  readonly label: string;
  /** Its places by row; none where it passes a row by. */
  readonly cells: readonly (GridCell | undefined)[];
}

export interface RackFrame {
  /** The first column that goes through it and the last. */
  readonly from: number;
  readonly to: number;
  /** How many of its own role stand one within another before it: 0, only columns come to it. */
  readonly deep: number;
}

export interface Rack {
  readonly rows: readonly GridColumn[];
  readonly columns: readonly RackColumn[];
  /** By a node's id. */
  readonly frames: ReadonlyMap<string, RackFrame>;
  /** What each node has on no column, by its id: its ways in and out that are no column's own. */
  readonly rest: ReadonlyMap<string, GridCell['rows']>;
}

/** What a mixer takes in, a strip each: the columns of a rack of what it is in, an instrument's part and an input alike. None without one. */
export const stripsOf = (net: Net): string[] | undefined => net.nodes.find((n) => n.role === 'mixer')?.rows.flatMap((r) => (r.in ? [r.id] : []));

/** The rack of a net: a column a line, or, where they are given, one for each row of these ids in their order, one no node has a row for too. */
export function rackOf(net: Net, order?: readonly string[]): Rack {
  const grid = gridOf(net);
  const isOf = (c: GridCell | undefined, id: string) => !!c?.rows.some(({ row }) => row.id === id || (row.step && row.of?.row === id));
  const columns: readonly RackColumn[] = order
    ? order.map((id) => {
        const lines = grid.lines.filter((l) => l.cells.some((c) => isOf(c, id)));
        return { id, label: lines[0]?.label ?? id, cells: grid.columns.map((_, i) => lines.find((l) => l.cells[i])?.cells[i]) };
      })
    : grid.lines;

  const byId = new Map(net.nodes.map((n) => [n.id, n]));
  const wiresOf = new Map<string, NetWire[]>();
  for (const w of net.wires) wiresOf.set(w.from, [...(wiresOf.get(w.from) ?? []), w]);
  /** Where what goes in at a row comes out: on that row, through a chain's last, or in all the node gives of what it takes; a mixer's strip is of its mix though nothing is heard on it now. */
  const outOf = (n: NetNode, row: string) => {
    const r = n.rows.find((x) => x.id === row);
    return new Set((r?.step ? n.rows.filter((x) => x.step) : r?.out ? [r] : r?.in || n.role === 'mixer' ? n.rows.filter((x) => !x.in) : []).map((x) => x.id));
  };
  /** Every node reached from these rows on, themselves among them. */
  const reached = (from: readonly { readonly node: string; readonly row: string }[]): Set<string> => {
    const seen = new Set<string>();
    const nodes = new Set<string>();
    const next = [...from];
    for (let p = next.pop(); p; p = next.pop()) {
      const key = `${p.node} ${p.row}`;
      if (seen.has(key)) continue;
      seen.add(key);
      nodes.add(p.node);
      const outs = outOf(byId.get(p.node)!, p.row);
      for (const w of wiresOf.get(p.node) ?? []) if (outs.has(w.fromRow)) next.push({ node: w.to, row: w.toRow });
    }
    return nodes;
  };

  const spans = new Map<string, { from: number; to: number }>();
  for (const [at, c] of columns.entries())
    for (const id of reached(c.cells.flatMap((x) => x?.rows.map(({ row }) => ({ node: x.node.id, row: row.id })) ?? []))) {
      const had = spans.get(id);
      if (had) had.to = at;
      else spans.set(id, { from: at, to: at });
    }
  // (what comes back to where it left, a send's return, is not within itself)
  const past = new Map([...spans.keys()].map((id) => [id, reached(byId.get(id)!.rows.map((r) => ({ node: id, row: r.id })))]));
  const deep = (id: string): number =>
    Math.max(0, ...[...spans.keys()].filter((x) => x !== id && byId.get(x)!.role === byId.get(id)!.role && past.get(x)!.has(id) && !past.get(id)!.has(x)).map((x) => 1 + deep(x)));
  const onOne = new Set(columns.flatMap((c) => c.cells.flatMap((x) => x?.rows.map(({ row }) => `${x.node.id}/${row.id}`) ?? [])));
  const rest = new Map<string, GridCell['rows']>();
  for (const x of grid.lines.flatMap((l) => l.cells))
    if (x)
      rest.set(x.node.id, [
        ...(rest.get(x.node.id) ?? []),
        ...x.rows.filter(({ row }) => !onOne.has(`${x.node.id}/${row.id}`)).map((r) => (r.label ? r : { ...r, label: r.row.label })),
      ]);
  return {
    rows: grid.columns,
    columns,
    rest,
    frames: new Map([...spans].filter(([id]) => !byId.get(id)!.jack).map(([id, s]) => [id, { ...s, deep: deep(id) }])),
  };
}
