/**
 * Where a signal goes in a graph, and where one comes from (decision 207): along each edge, and through a node by its
 * row, or by the rows it is made of, or by the ways out of the whole node (a mixer's buses). What lights a wire, says
 * what a jack is for and finds what is missing all ask this, of any graph. Pure.
 */
import { edgesOf, portText, type End, type Graph, type GraphNode, type Row } from './graph';
import { overlap } from './signals';

/** The rows a signal into a row leaves by: its own, else those of it, else the node's own ways out. */
function throughOf(n: GraphNode, id: string, forward: boolean): Row[] {
  const [into, out] = forward ? (['in', 'out'] as const) : (['out', 'in'] as const);
  const row = n.rows.find((r) => r.id === id);
  if (!row) return [];
  if (row[out]) return [row];
  // (a drum's sound from the one drum track's notes, and back)
  const kin = n.rows.filter((r) => r[out] && (r.of === id || r.id === row.of));
  return kin.length ? kin : n.rows.filter((r) => r[out] && !r[into]);
}

/** Every port reached from a port, or from a row by what goes through it, in the order they are come to: `forward` where its signal goes, else where it comes from. */
export function follow(g: Graph, start: Pick<End, 'node' | 'row'> & Partial<Pick<End, 'path'>>, forward = true): string[] {
  const edges = edgesOf(g);
  const [near, far] = forward ? (['from', 'to'] as const) : (['to', 'from'] as const);
  const seen = new Set<string>();
  const next: (Pick<End, 'node' | 'row'> & Partial<Pick<End, 'path'>>)[] = [start];
  const first = g.nodes.find((x) => x.id === start.node);
  if (first) next.push(...throughOf(first, start.row, forward).map((r) => ({ node: first.id, row: r.id })));
  for (let at = next.shift(); at; at = next.shift())
    for (const e of edges) {
      if (!e[near].some((x) => portText(x) === portText(at) && (!at.path || overlap(x.path, at.path)))) continue;
      for (const to of e[far]) {
        if (seen.has(portText(to))) continue;
        seen.add(portText(to));
        const n = g.nodes.find((x) => x.id === to.node);
        if (n) next.push(...throughOf(n, to.row, forward).map((r) => ({ node: n.id, row: r.id })));
      }
    }
  return [...seen];
}
