/**
 * A graph as a grid (decision 207): the net's nodes a column each in the order their signals go, the rows that follow
 * from one another a line across, and every wire that doesn't go to the next place on its line named at its ends. Read
 * from the net, so what stands for another, what is passed and what is one node in turn is the same in both. It knows no
 * device and no value. Pure.
 */
import type { Net, NetNode, NetRow, NetWire } from './net';

/** An end of a wire that isn't beside its other end: where it goes, or comes from. */
export interface GridEnd {
  readonly side: 'in' | 'out';
  readonly node: string;
  readonly row: string;
  /** What it is called: the node, and its row where it has others. */
  readonly label: string;
  readonly kind: NetWire['kind'];
  readonly when?: NetRow['when'];
}

/** A node's place on a line: its row there, or its rows, where a line goes through several of it in turn or by a switch. */
export interface GridCell {
  readonly node: NetNode;
  readonly rows: readonly { readonly row: NetRow; /** Its name, where the line has another. */ readonly label?: string; readonly ends: readonly GridEnd[] }[];
}

export interface GridLine {
  readonly id: string;
  readonly label: string;
  /** By column; none where the line passes a column by. */
  readonly cells: readonly (GridCell | undefined)[];
}

/** A column: a node, or several alike of which each line has one. */
export interface GridColumn {
  readonly id: string;
  readonly nodes: readonly NetNode[];
}

export interface Grid {
  readonly columns: readonly GridColumn[];
  readonly lines: readonly GridLine[];
}

interface Place {
  readonly node: NetNode;
  readonly rows: NetRow[];
}
/** A line as it is found: the places it goes through, one a node. */
type Found = Map<string, Place>;

const at = (node: string, row: string) => `${node} ${row}`;

/** Which rows are one place of a node: a chain's all, what a switch chooses between with what comes of it, else each its own. */
function placesOf(n: NetNode): NetRow[][] {
  if (n.chain && n.rows.every((r) => r.step)) return [[...n.rows]];
  // (what has no way in or out is told where the row it is one of stands: an instrument's layers)
  const layers = (id: string) => n.rows.filter((r) => r.within === id);
  const outs = n.rows.filter((r) => r.out);
  return outs.length === 1 && n.rows.some((r) => r.when) ? [[...n.rows]] : n.rows.filter((r) => r.within === undefined && !r.step).map((r) => [r, ...layers(r.id)]);
}

/** The name most of a line's rows have, the first of them where none is had more often. */
function nameOf(names: readonly string[]): string {
  const count = (x: string) => names.filter((y) => y === x).length;
  return names.reduce((best, x) => (count(x) > count(best) ? x : best), names[0] ?? '');
}

export function gridOf(net: Net): Grid {
  const nodes = net.nodes.filter((n) => !n.jack).sort((a, b) => a.x - b.x || a.y - b.y);
  const order = new Map(nodes.map((n, i) => [n.id, i]));
  const byId = new Map(net.nodes.map((n) => [n.id, n]));

  // a line for every place, then two made one where a wire joins them and no node would stand on it twice: first by the
  // rows of one name, so that a channel led to another's instrument doesn't take that one's place
  const lineAt = new Map<string, Found>();
  for (const n of nodes)
    for (const rows of placesOf(n)) {
      const line: Found = new Map([[n.id, { node: n, rows }]]);
      for (const r of rows) lineAt.set(at(n.id, r.id), line);
    }
  const one = (from: string, to: string) => {
    const a = lineAt.get(from);
    const b = lineAt.get(to);
    if (!a || !b || a === b || [...b.keys()].some((id) => a.has(id))) return;
    for (const [id, place] of b) {
      a.set(id, place);
      for (const r of place.rows) lineAt.set(at(id, r.id), a);
    }
  };
  const inner = net.wires.filter((w) => order.has(w.from) && order.has(w.to));
  for (const w of [...inner.filter((x) => x.fromRow === x.toRow), ...inner.filter((x) => x.fromRow !== x.toRow)]) one(at(w.from, w.fromRow), at(w.to, w.toRow));
  // (a track and its strip are one line though the way between them leaves the device: their ends say so)
  for (const [i, n] of nodes.entries()) for (const r of n.rows) for (const m of nodes.slice(i + 1)) if (m.rows.some((x) => x.id === r.id)) one(at(n.id, r.id), at(m.id, r.id));
  // in the order of the node the most lines go through, the rest after them
  const spine = nodes.reduce<NetNode | undefined>((best, n) => (!best || placesOf(n).length > placesOf(best).length ? n : best), undefined);
  const found = [...new Set([...(spine ? [spine] : []), ...nodes].flatMap((n) => placesOf(n).map(([r]) => lineAt.get(at(n.id, r!.id))!)))];

  // a node a column, but nodes alike and side by side in one, where no line has two of them
  const alike = (a: NetNode, b: NetNode) =>
    (a.x === b.x || (a.rank !== undefined && a.rank === b.rank)) &&
    a.role === b.role &&
    a.columns.map((c) => c.id).join() === b.columns.map((c) => c.id).join() &&
    !found.some((l) => l.has(a.id) && l.has(b.id));
  const columns: NetNode[][] = [];
  for (const n of nodes) {
    const with_ = columns.find((c) => c.every((x) => alike(x, n)));
    if (with_) with_.push(n);
    else columns.push([n]);
  }

  /** The next place on a line after a node, by the columns. */
  const columnOf = new Map(columns.flatMap((c, i) => c.map((n) => [n.id, i] as const)));
  const next = (line: Found, from: string) => [...line.keys()].filter((id) => columnOf.get(id)! > columnOf.get(from)!).sort((a, b) => columnOf.get(a)! - columnOf.get(b)!)[0];
  const beside = (w: NetWire) => {
    const line = lineAt.get(at(w.from, w.fromRow));
    return !!line && line === lineAt.get(at(w.to, w.toRow)) && next(line, w.from) === w.to;
  };
  const named = net.wires.filter((w) => !beside(w));
  /** A wire's far end, in words: on a line of its own name it needs only the node's, and what is only the line's name again, none. */
  const end = (w: NetWire, side: 'in' | 'out', line: string): GridEnd[] => {
    const [node, row] = side === 'in' ? [w.from, w.fromRow] : [w.to, w.toRow];
    const n = byId.get(node)!;
    if (n.jack && n.title === line) return [];
    const r = n.rows.find((x) => x.id === row);
    const label = n.plain || n.chain || !r || n.rows.length === 1 || r.label === line ? n.title : `${n.title} · ${r.label}`;
    return [{ side, node, row, label, kind: w.kind, ...(w.when ? { when: w.when } : {}) }];
  };
  const endsOf = (n: NetNode, r: NetRow, line: string) => [
    ...named.filter((w) => w.to === n.id && w.toRow === r.id).flatMap((w) => end(w, 'in', line)),
    ...named.filter((w) => w.from === n.id && w.fromRow === r.id).flatMap((w) => end(w, 'out', line)),
  ];

  return {
    columns: columns.map((c) => ({ id: c.map((n) => n.id).join(' '), nodes: c })),
    lines: found.map((l) => {
      const places = [...l.values()].sort((a, b) => columnOf.get(a.node.id)! - columnOf.get(b.node.id)!);
      // (a line of effects alone is called by what comes in, its steps by themselves)
      const own = places.filter((p) => !p.node.chain && !p.node.plain);
      const first = places[0]!;
      const source = net.wires.find((w) => w.to === first.node.id && first.rows.some((r) => r.id === w.toRow));
      const label = own.length ? nameOf(own.map((p) => (p.rows.find((r) => r.out) ?? p.rows[0]!).label)) : source ? byId.get(source.from)!.title : first.node.title;
      return {
        id: at(first.node.id, first.rows[0]!.id),
        label,
        cells: columns.map((c) => {
          const place = places.find((p) => c.includes(p.node));
          if (!place) return undefined;
          return {
            node: place.node,
            rows: place.rows.flatMap((r) => {
              const name = place.node.plain ? place.node.title : r.label;
              const ends = endsOf(place.node, r, label);
              const said = name !== label && !(place.node.plain && c.length === 1) && !ends.some((e) => e.label === name);
              // (what a switch chooses goes on along the line: only what it chooses between is said)
              if (place.rows.length > 1 && !said && !ends.length && !r.note && !Object.keys(r.cells).length) return [];
              return [{ row: r, ...(said ? { label: name } : {}), ends }];
            }),
          };
        }),
      };
    }),
  };
}
