// Where a setup's graph draws its nodes (decisions 051 and 053): the signal runs left to right, from the computer as it
// plays and sends, through the devices that only play and the audio interfaces, to the computer as it records and
// hears, so no wire runs back; each node as tall as its jacks make it, its inputs on its left and its outputs on its
// right. What only plays stands below the interfaces, so its own wires to the computer pass them by. A place the person
// kept on the setup's page wins; the computer that plays stands a column left of the leftmost.
import { COMPUTER, type Place } from '../format/library';
import type { Node, Wire } from './setup';

/** The distance between columns, and between nodes in a column, in the graph's units (pixels at zoom 1). */
export const COLUMN = 360;
export const GAP = 48;
/** A node's height: its head, and a row for each stream on its taller side. */
export const HEAD = 52;
export const ROW = 20;

/** The computer as the graph draws it twice: where it plays and sends (its outputs, at the left) beside `COMPUTER`, where it records and hears. */
export const PLAYS = 'computer:plays';

/** A node's height as the graph draws it. */
export function heightOf(node: Node): number {
  const side = (d: 'in' | 'out') => node.anchors.filter((a) => a.stream.direction === d).length;
  return HEAD + ROW * Math.max(side('in'), side('out'));
}

/** The column a node stands in: 0 a device that only plays or listens, 1 an audio interface, 2 the computer. */
export function columnOf(node: string, wires: readonly Wire[]): 0 | 1 | 2 {
  if (node === COMPUTER) return 2;
  return wires.some((w) => w.signal === 'audio' && w.via === 'usb' && (w.from === node || w.to === node)) ? 1 : 0;
}

/** Each node's place: kept, else its column, its row by title, each column centred on the computer's line, the first below the second. */
export function placesOf(nodes: readonly Node[], wires: readonly Wire[], kept: readonly Place[] = []): ReadonlyMap<string, { readonly x: number; readonly y: number }> {
  const columns: Node[][] = [[], [], []];
  for (const n of nodes) columns[columnOf(n.id, wires)]!.push(n);
  const tall = (column: readonly Node[]) => column.reduce((h, n) => h + heightOf(n), 0) + GAP * Math.max(0, column.length - 1);
  const at = new Map<string, { x: number; y: number }>();
  columns.forEach((column, c) => {
    column.sort((a, b) => a.title.localeCompare(b.title));
    let y = -tall(column) / 2 + (c === 0 && columns[1]!.length ? tall(columns[1]!) / 2 + GAP + tall(column) / 2 : 0);
    for (const n of column) {
      at.set(n.id, { x: c * COLUMN, y: Math.round(y) });
      y += heightOf(n) + GAP;
    }
  });
  for (const p of kept) if (at.has(p.node)) at.set(p.node, { x: p.x, y: p.y });
  const computer = at.get(COMPUTER);
  if (computer) at.set(PLAYS, { x: Math.min(...[...at.values()].map((p) => p.x)) - COLUMN, y: computer.y });
  return at;
}
