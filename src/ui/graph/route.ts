// How a setup's graph draws its wires (cell-universe#282): each a path of straight runs and right angles, never behind
// a node. A wire leaves its output to the right, runs down or up a lane of its own in the gap after its column, crosses
// the columns between in a corridor free of nodes (between two of them, or above or below them all), runs a lane in the
// gap before its target's column and enters its input from the left. A wire back to an earlier column, or within one,
// goes round the same way. Lanes and corridors keep a wire's width apart, so two wires never run on top of each other
// and each can be followed by eye. Pure: boxes and ends come in, points go out. Part of the graph kit (decision 189), its
// own: lifted from cell-universe's core (src/core/setups/wiring.ts), where a setup's layout keeps its columns' gaps
// to these lanes.

/** A wire's lane's width, and the clearance its lanes keep from a node, in the graph's units (pixels at zoom 1). */
export const LANE = 8;
export const CLEAR = 14;

/** A node as drawn: its place and size, what hangs under it included. */
export interface Box {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A wire to route: from an output on its source's right edge to an input on its target's left. */
export interface WireEnds {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly sx: number;
  readonly sy: number;
  readonly tx: number;
  readonly ty: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

interface Column {
  readonly left: number;
  readonly right: number;
  readonly boxes: Box[];
}

/** The boxes in columns: those whose spans overlap one column, left to right. */
function columnsOf(boxes: readonly Box[]): Column[] {
  const out: { left: number; right: number; boxes: Box[] }[] = [];
  for (const b of [...boxes].sort((p, q) => p.x - q.x)) {
    const last = out[out.length - 1];
    if (last && b.x < last.right) {
      last.right = Math.max(last.right, b.x + b.w);
      last.boxes.push(b);
    } else out.push({ left: b.x, right: b.x + b.w, boxes: [b] });
  }
  return out;
}

/** Spans of `y` a run across columns `lo` to `hi` may not take: their boxes, kept clear of. */
const blockedIn = (columns: readonly Column[], lo: number, hi: number): [number, number][] =>
  columns
    .slice(Math.max(0, lo), hi + 1)
    .flatMap((c) => c.boxes.map((b): [number, number] => [b.y - CLEAR, b.y + b.h + CLEAR]))
    .sort((a, b) => a[0] - b[0]);

/** A horizontal run taken: its height and its span, so another keeps a lane's width from it. */
interface Run {
  readonly y: number;
  readonly x1: number;
  readonly x2: number;
}

/** The nearest height to `want` that is clear of every blocked span and a lane away from every run over the same stretch. */
function corridor(want: number, blocked: readonly [number, number][], runs: readonly Run[], x1: number, x2: number): number {
  const lo = Math.min(x1, x2);
  const hi = Math.max(x1, x2);
  const free = (y: number) => !blocked.some(([a, b]) => y > a && y < b) && !runs.some((r) => Math.abs(r.y - y) < LANE && r.x1 < hi && r.x2 > lo);
  // candidates: what is wanted, then each blocked span's edges, nearest first, then stepping a lane off each
  const edges = [want, ...blocked.flatMap(([a, b]) => [a, b])].sort((p, q) => Math.abs(p - want) - Math.abs(q - want));
  for (const e of edges) for (let k = 0; k < 40; k++) for (const y of [e + k * LANE, e - k * LANE]) if (free(y)) return y;
  return want;
}

/** A wire's upright run in a gap: the height it comes in at from the left, the one it leaves at to the right, and its span. */
interface Upright {
  readonly y1: number;
  readonly y2: number;
  readonly top: number;
  readonly bottom: number;
}

/** How often two runs' wires cross with `a` left of `b`: `a` leaving over `b`'s upright, `b` coming in over `a`'s. */
const crossings = (a: Upright, b: Upright) => (a.y2 > b.top && a.y2 < b.bottom ? 1 : 0) + (b.y1 > a.top && b.y1 < a.bottom ? 1 : 0);

/** The runs of a gap from left to right with their crossings fewest: each put where it adds the fewest, over again while any moves. */
function untangled<V extends Upright>(given: readonly V[]): V[] {
  let out = [...given].sort((p, q) => p.top - q.top || p.bottom - q.bottom);
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const v of [...out]) {
      const others = out.filter((o) => o !== v);
      const costs = Array.from({ length: others.length + 1 }, (_, i) => others.reduce((sum, o, k) => sum + (k < i ? crossings(o, v) : crossings(v, o)), 0));
      const at = out.indexOf(v);
      const best = Math.min(...costs);
      if (costs[at]! <= best) continue;
      others.splice(costs.indexOf(best), 0, v);
      out = others;
      moved = true;
    }
    if (!moved) break;
  }
  return out;
}

/**
 * Each wire's path, its first point its output and its last its input. Columns are found from the boxes; a gap's lanes
 * are shared out in the order wires reach them, a lane reused once the wire before it has ended.
 */
export function routeWires(boxes: readonly Box[], wires: readonly WireEnds[]): ReadonlyMap<string, readonly Point[]> {
  const columns = columnsOf(boxes);
  const columnOf = new Map(columns.flatMap((c, i) => c.boxes.map((b) => [b.id, i] as const)));
  // first, each wire's shape: which gap its first and last lanes are in, and the height it crosses at, if it must
  type Shape = { w: WireEnds; first: number; last: number; cross?: number };
  const shapes: Shape[] = [];
  const runs: Run[] = [];
  const gapX = (g: number): [number, number] => {
    const left = g < 0 ? columns[0]!.left - CLEAR - 3 * LANE : columns[g]!.right + CLEAR;
    const right = g + 1 >= columns.length ? left + 8 * LANE : g < 0 ? columns[0]!.left - CLEAR : columns[g + 1]!.left - CLEAR;
    return [left, Math.max(left, right)];
  };
  for (const w of wires) {
    const a = columnOf.get(w.from);
    const b = columnOf.get(w.to);
    if (a === undefined || b === undefined) continue;
    if (b === a + 1) {
      shapes.push({ w, first: a, last: a });
      continue;
    }
    // across columns between, or back round: a corridor over every column it passes
    const [lo, hi] = b > a ? [a + 1, b - 1] : [b, a];
    const first = a;
    const last = b - 1;
    const [x1] = gapX(first);
    const [x2] = gapX(last);
    const y = corridor((w.sy + w.ty) / 2, blockedIn(columns, lo, hi), runs, x1, x2);
    runs.push({ y, x1: Math.min(x1, x2), x2: Math.max(x1, x2) });
    shapes.push({ w, first, last, cross: y });
  }
  // then each gap's lanes: a vertical run each, the one reaching furthest down outermost, a lane reused when free
  type Vertical = Upright & { shape: Shape; end: 'first' | 'last'; x?: number };
  const verticals = new Map<number, Vertical[]>();
  for (const shape of shapes) {
    const legs: [number, 'first' | 'last', number, number][] =
      shape.cross === undefined
        ? [[shape.first, 'first', shape.w.sy, shape.w.ty]]
        : [
            [shape.first, 'first', shape.w.sy, shape.cross],
            [shape.last, 'last', shape.cross, shape.w.ty],
          ];
    for (const [g, end, y1, y2] of legs) {
      const list = verticals.get(g) ?? verticals.set(g, []).get(g)!;
      // (one that runs level takes no lane)
      if (y1 !== y2) list.push({ shape, end, y1, y2, top: Math.min(y1, y2), bottom: Math.max(y1, y2) });
    }
  }
  for (const [g, list] of verticals) {
    const [left, right] = gapX(g);
    // left to right so that as few wires as can be cross; two that never run beside each other may share a lane
    const ordered = untangled(list);
    const laneOf = new Map<Vertical, number>();
    ordered.forEach((v, i) => {
      const beside = ordered.slice(0, i).filter((o) => o.top < v.bottom + LANE && v.top < o.bottom + LANE);
      laneOf.set(v, Math.max(-1, ...beside.map((o) => laneOf.get(o)!)) + 1);
    });
    const used = Math.max(0, ...laneOf.values()) + 1;
    const mid = (left + right) / 2;
    const step = Math.min(LANE * 1.5, used > 1 ? (right - left) / (used - 1) : 0);
    for (const v of list) v.x = Math.round(mid + (laneOf.get(v)! - (used - 1) / 2) * step);
  }
  const out = new Map<string, Point[]>();
  for (const shape of shapes) {
    const { w } = shape;
    const legs = [...verticals.values()].flat().filter((v) => v.shape === shape);
    const x1 = legs.find((v) => v.end === 'first')?.x ?? w.sx;
    const x2 = legs.find((v) => v.end === 'last')?.x ?? x1;
    const points: Point[] =
      shape.cross === undefined
        ? [
            { x: w.sx, y: w.sy },
            { x: x1, y: w.sy },
            { x: x1, y: w.ty },
            { x: w.tx, y: w.ty },
          ]
        : [
            { x: w.sx, y: w.sy },
            { x: x1, y: w.sy },
            { x: x1, y: shape.cross },
            { x: x2, y: shape.cross },
            { x: x2, y: w.ty },
            { x: w.tx, y: w.ty },
          ];
    out.set(w.id, points);
  }
  return out;
}

/** A path through points with each corner rounded, no more than half of either run it joins. */
export function roundedPath(points: readonly Point[], radius = 6): string {
  const ps = points.filter((p, i) => i === 0 || p.x !== points[i - 1]!.x || p.y !== points[i - 1]!.y);
  if (!ps.length) return '';
  let d = `M ${ps[0]!.x} ${ps[0]!.y}`;
  for (let i = 1; i < ps.length - 1; i++) {
    const [a, b, c] = [ps[i - 1]!, ps[i]!, ps[i + 1]!];
    const r = Math.min(radius, Math.hypot(b.x - a.x, b.y - a.y) / 2, Math.hypot(c.x - b.x, c.y - b.y) / 2);
    const into = { x: b.x - Math.sign(b.x - a.x) * r, y: b.y - Math.sign(b.y - a.y) * r };
    const out = { x: b.x + Math.sign(c.x - b.x) * r, y: b.y + Math.sign(c.y - b.y) * r };
    d += ` L ${into.x} ${into.y} Q ${b.x} ${b.y} ${out.x} ${out.y}`;
  }
  const z = ps[ps.length - 1]!;
  return `${d} L ${z.x} ${z.y}`;
}

/** Where a wire's label stands: on its first run beside its source, or the middle of its longest level run. */
export function labelAt(points: readonly Point[], atSource: boolean): Point {
  if (atSource || points.length < 2) return points[0] ?? { x: 0, y: 0 };
  let best = { x: (points[0]!.x + points[1]!.x) / 2, y: points[0]!.y, len: -1 };
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const len = Math.abs(b.x - a.x);
    if (a.y === b.y && len > best.len) best = { x: (a.x + b.x) / 2, y: a.y, len };
  }
  return { x: best.x, y: best.y };
}
