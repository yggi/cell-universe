// The atlas's geometry (cell-universe decision 103, staged for cell-ui's ui layer, decision 061): a view zoomed and
// panned over a shape (points scattered on the unit square, a stack of rows, a grid of cells), and the marks laid out
// in it. Scattered, the layout finds a balance for any number of points: at most `max` marks on the screen, the
// nearest groups made clusters until there are no more; each mark as large as the space it has allows; overlapping
// marks pushing each other free while a spring pulls each back to its place, and what can't get free a cluster. Pure:
// nothing here draws.

/** One point: where it stands, how long it lasts, its colour, its outline's weight (0 to 1). */
export interface AtlasPoint {
  readonly key: string;
  /** Across: 0 to 1 scattered or a row's tone, a column in a grid. */
  readonly u: number;
  /** Down: 0 to 1 scattered, a row, a grid's row. */
  readonly v: number;
  readonly seconds: number;
  /** A CSS colour. */
  readonly colour: string;
  readonly weight: number;
  readonly label: string;
  /** A line under its label on a hover. */
  readonly detail?: string;
  /** What it is in a word, for its cluster's name. */
  readonly word?: string;
  /** Its colour's hue, degrees, to order a cluster's ring by; none for a grey, which goes last. */
  readonly hue?: number;
}

/** How the points stand: scattered by their places, a stack of rows each as long as its point lasts, or a grid of cells. */
export type Shape =
  | {
      readonly kind: 'scatter';
      /** The most marks on the screen at once. */
      readonly max?: number;
      /** How wide a second is at the whole atlas, px: a mark is a pill once its length at the zoom is wider than it is tall. */
      readonly pxPerSecond?: number;
    }
  | {
      readonly kind: 'rows';
      readonly count: number;
      /** Where a row's pill stands across: shifted by its tone (`u`), at the centre, or from the left. */
      readonly across: 'tone' | 'centre' | 'left';
    }
  | {
      readonly kind: 'grid';
      readonly columns: number;
      readonly rows: number;
      readonly gapsAfterColumns?: readonly number[];
      readonly gapsAfterRows?: readonly number[];
      /** A cell's word, drawn in it when it is empty. */
      readonly word?: (column: number, row: number) => string | undefined;
    };

export const SCATTER: Shape = { kind: 'scatter' };

/** A view: the zoom `k` (1 the whole atlas) and the pan, in px, of the atlas's box drawn at that zoom. */
export interface View {
  readonly k: number;
  readonly x: number;
  readonly y: number;
}

export const WHOLE: View = { k: 1, x: 0, y: 0 };
export const MAX_ZOOM = 64;

/** The margins the atlas keeps inside its box for its rules, its words and (at the right) its tools, px. */
export const MARGIN = { left: 56, right: 60, top: 26, bottom: 26 } as const;
/** How narrow an atlas is drawn as on a phone: its tools in a row at its foot, its margins kept small. */
export const NARROW = 560;
/** A phone's margins: the words at the edges kept, the tools' row at the foot. */
const SLIM = { left: 24, right: 24, top: 24, bottom: 48 } as const;
/** The margins an atlas of this width keeps. */
export const marginOf = (w: number): { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number } => (w < NARROW ? SLIM : MARGIN);

const inner = (w: number, h: number) => {
  const m = marginOf(w);
  return { w: Math.max(1, w - m.left - m.right), h: Math.max(1, h - m.top - m.bottom) };
};

/** A grid's cell size and where its first cell's corner stands, at the whole atlas, its gaps half a cell. */
export function gridFrame(s: Extract<Shape, { kind: 'grid' }>, w: number, h: number): { cell: number; left: number; top: number } {
  const box = inner(w, h);
  const gc = (s.gapsAfterColumns?.length ?? 0) * 0.5;
  const gr = (s.gapsAfterRows?.length ?? 0) * 0.5;
  const cell = Math.min(box.w / (s.columns + gc), box.h / (s.rows + gr));
  const m = marginOf(w);
  return { cell, left: m.left + (box.w - cell * (s.columns + gc)) / 2, top: m.top + (box.h - cell * (s.rows + gr)) / 2 };
}
const gapsBefore = (gaps: readonly number[] | undefined, i: number) => (gaps ?? []).filter((g) => g < i).length * 0.5;

/** Where a point is placed at the whole atlas, px: on the unit square, a row's middle, a cell's centre. */
export function placed(p: { readonly u: number; readonly v: number }, shape: Shape, w: number, h: number): [number, number] {
  const box = inner(w, h);
  const m = marginOf(w);
  if (shape.kind === 'rows') return [m.left + p.u * box.w, m.top + ((p.v + 0.5) * box.h) / Math.max(1, shape.count)];
  if (shape.kind === 'grid') {
    const f = gridFrame(shape, w, h);
    return [f.left + (p.u + gapsBefore(shape.gapsAfterColumns, p.u) + 0.5) * f.cell, f.top + (p.v + gapsBefore(shape.gapsAfterRows, p.v) + 0.5) * f.cell];
  }
  return [m.left + p.u * box.w, m.top + p.v * box.h];
}

/** Where a point is placed on the screen, in `view`. */
export function toScreen(p: { readonly u: number; readonly v: number }, view: View, w: number, h: number, shape: Shape = SCATTER): [number, number] {
  const [x, y] = placed(p, shape, w, h);
  return [x * view.k + view.x, y * view.k + view.y];
}

/** A view kept from running off: at the whole atlas none of it, zoomed in a third of the box past each edge at most. */
export function held(view: View, w: number, h: number): View {
  const k = Math.min(MAX_ZOOM, Math.max(1, view.k));
  if (k === 1) return WHOLE;
  const x = Math.min(w * 0.3, Math.max(w - w * k - w * 0.3, view.x));
  const y = Math.min(h * 0.3, Math.max(h - h * k - h * 0.3, view.y));
  return { k, x, y };
}

/** The view zoomed by `f` about a point of the screen, held. */
export function zoomAbout(view: View, f: number, cx: number, cy: number, w: number, h: number): View {
  const k = Math.min(MAX_ZOOM, Math.max(1, view.k * f));
  const g = k / view.k;
  return held({ k, x: cx - (cx - view.x) * g, y: cy - (cy - view.y) * g }, w, h);
}

/**
 * How far a view was pushed past what `held` lets it reach, for a rubber band: the zoom beyond its bounds as a factor
 * (below 1 zoomed out past the whole, above 1 in past `MAX_ZOOM`) about a point of the screen, and the pan beyond its
 * bounds, px.
 */
export interface Stretch {
  readonly k: number;
  readonly cx: number;
  readonly cy: number;
  readonly dx: number;
  readonly dy: number;
}
export const SLACK: Stretch = { k: 1, cx: 0, cy: 0, dx: 0, dy: 0 };

/** How far past a bound a rubber band gives: as much as it is pulled at first, ever less, never past `reach`. */
export const give = (d: number, reach: number): number => Math.sign(d) * reach * (1 - 1 / (1 + Math.abs(d) / reach));

/** The view drawn while it is stretched past its bounds: zoomed and panned by what the band gives, about the stretch's point. */
export function stretched(view: View, s: Stretch, w: number, h: number): View {
  if (s.k === 1 && !s.dx && !s.dy) return view;
  const f = Math.exp(give(Math.log(s.k), 0.22));
  return {
    k: view.k * f,
    x: s.cx - (s.cx - view.x) * f + give(s.dx, w * 0.12),
    y: s.cy - (s.cy - view.y) * f + give(s.dy, h * 0.12),
  };
}

/** A stretch eased back towards none, `t` from 0 (as pulled) to 1 (let go). */
export const slackened = (s: Stretch, t: number): Stretch => ({ ...s, k: Math.exp(Math.log(s.k) * (1 - t)), dx: s.dx * (1 - t), dy: s.dy * (1 - t) });

/**
 * The view zoomed by `f` about a point and held, and how far the zoom went past where it was held, added to the stretch
 * already pulled (`was`); a zoom back towards the bounds takes the stretch in first.
 */
export function zoomStretched(view: View, was: Stretch, f: number, cx: number, cy: number, w: number, h: number): { readonly view: View; readonly stretch: Stretch } {
  const pulled = was.k * f;
  // a stretch past the whole, or past the deepest zoom, is given back before the view moves
  if ((was.k < 1 && pulled <= 1) || (was.k > 1 && pulled >= 1)) return { view, stretch: { ...was, k: pulled, cx, cy } };
  const next = zoomAbout(view, pulled, cx, cy, w, h);
  const want = view.k * pulled;
  return { view: next, stretch: { ...was, k: want / next.k, cx, cy } };
}

/** The view that fits these points with `pad` px around them, zoomed in at least `least` times the view it leaves. */
export function fitting(points: readonly { readonly u: number; readonly v: number }[], from: View, w: number, h: number, shape: Shape = SCATTER, pad = 64, least = 1.6): View {
  if (!points.length) return from;
  const at = points.map((p) => placed(p, shape, w, h));
  const x0 = Math.min(...at.map((a) => a[0]));
  const x1 = Math.max(...at.map((a) => a[0]));
  const y0 = Math.min(...at.map((a) => a[1]));
  const y1 = Math.max(...at.map((a) => a[1]));
  const k = Math.min(MAX_ZOOM, Math.max(from.k * least, Math.min(w / (x1 - x0 + 2 * pad), h / (y1 - y0 + 2 * pad))));
  return held({ k, x: w / 2 - ((x0 + x1) / 2) * k, y: h / 2 - ((y0 + y1) / 2) * k }, w, h);
}

/** A cluster's name: the word most of its points share, or its two commonest; none when its points have none. */
export function wordOf(points: readonly AtlasPoint[]): string | undefined {
  const count = new Map<string, number>();
  for (const p of points) if (p.word) count.set(p.word, (count.get(p.word) ?? 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (!top.length) return undefined;
  return top[0]![1] * 2 > points.length || top.length === 1 ? top[0]![0] : `${top[0]![0]}, ${top[1]![0]}`;
}

/** A mark as laid out, on the screen: a point's cartouche (a circle, or a pill when wider), or a cluster's disc. */
export interface Item {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly points: readonly AtlasPoint[];
  readonly cluster: boolean;
}

/** A grid's cell, drawn whether a point is in it or not. */
export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly d: number;
  readonly word?: string | undefined;
  /** Whether a point stands in it. */
  readonly filled: boolean;
}

export interface Laid {
  readonly items: readonly Item[];
  /** A grid's cells; none for the other shapes. */
  readonly cells: readonly Cell[];
  /** The size the marks were given, px: a scatter's from the space it has, a row's height, a cell's circle. */
  readonly size: number;
}

/** The most marks a scatter draws on the screen, the rest gathered into clusters. */
export const MAX_MARKS = 72;
/** The share of the room each mark has that it takes, across: what is left is space between them. */
export const MARK_ROOM = 0.34;
/** The bounds of a scatter's marks, px: never under `min` (a mark you can tap), never over `max`. */
export const MARK_SIZE = { min: 10, max: 42 } as const;
/** The height from which a mark shows its waveform inside, px. */
export const WAVE_FROM = 24;

/** A mark being laid out: where it is now and where it was placed. */
export interface Moving {
  x: number;
  y: number;
  readonly ax: number;
  readonly ay: number;
  readonly w: number;
  readonly h: number;
  readonly points: readonly AtlasPoint[];
}
const round = (m: { w: number; h: number }) => m.w <= m.h + 0.5;

/** How far two marks overlap, px (0 when apart): circles by their centres' distance, anything longer by its box. */
export function overlap(a: Moving, b: Moving, pad = 0): { readonly depth: number; readonly dx: number; readonly dy: number } {
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  if (round(a) && round(b)) {
    const d = Math.hypot(ex, ey);
    const depth = (a.w + b.w) / 2 + pad - d;
    if (depth <= 0) return { depth: 0, dx: 0, dy: 0 };
    return d > 1e-6 ? { depth, dx: ex / d, dy: ey / d } : { depth, dx: 1, dy: 0 };
  }
  const ox = (a.w + b.w) / 2 + pad - Math.abs(ex);
  const oy = (a.h + b.h) / 2 + pad - Math.abs(ey);
  if (ox <= 0 || oy <= 0) return { depth: 0, dx: 0, dy: 0 };
  return oy < ox ? { depth: oy, dx: 0, dy: ey < 0 ? -1 : 1 } : { depth: ox, dx: ex < 0 ? -1 : 1, dy: 0 };
}

/**
 * Every pair of marks whose boxes come within `pad`, found by a sweep along x; `order` (the marks' indices) kept sorted
 * by their left edges in place, by an insertion sort, as a round moves them only a little.
 */
function pairs(ms: readonly Moving[], pad: number, order: number[] = ms.map((_, i) => i)): [number, number][] {
  const left = (i: number) => ms[i]!.x - ms[i]!.w / 2;
  for (let a = 1; a < order.length; a++) {
    const i = order[a]!;
    const l = left(i);
    let b = a - 1;
    for (; b >= 0 && left(order[b]!) > l; b--) order[b + 1] = order[b]!;
    order[b + 1] = i;
  }
  const out: [number, number][] = [];
  for (let a = 0; a < order.length; a++) {
    const i = order[a]!;
    const right = ms[i]!.x + ms[i]!.w / 2 + pad;
    for (let b = a + 1; b < order.length; b++) {
      const j = order[b]!;
      if (left(j) > right) break;
      if (Math.abs(ms[j]!.y - ms[i]!.y) < (ms[i]!.h + ms[j]!.h) / 2 + pad) out.push(i < j ? [i, j] : [j, i]);
    }
  }
  return out;
}

/**
 * Marks pushed free of each other, each pulled back to where it was placed by a spring: up to `rounds` rounds of each
 * mark drawn a share of the way home, then each overlapping pair parted by its depth (shared by their sizes, the
 * smaller moving more), so a round ends with the pairs it saw apart; each held inside `bounds` (or the box it gives
 * that mark), when given. Moves the
 * marks in place.
 */
type Box = { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number };
export function relax(ms: Moving[], rounds = 48, pad = 2, spring = 0.08, bounds?: Box | ((m: Moving) => Box)): void {
  const order = ms.map((_, i) => i);
  for (let r = 0; r < rounds; r++) {
    let moved = false;
    // the spring eases off round by round, so the last rounds only part what still overlaps
    const pull = spring * (1 - r / rounds);
    if (r) for (const m of ms) ((m.x += (m.ax - m.x) * pull), (m.y += (m.ay - m.y) * pull));
    for (const [i, j] of pairs(ms, pad, order)) {
      const a = ms[i]!;
      const b = ms[j]!;
      const o = overlap(a, b, pad);
      if (!o.depth) continue;
      const share = (b.w * b.h) / (a.w * a.h + b.w * b.h);
      a.x -= o.dx * o.depth * share;
      a.y -= o.dy * o.depth * share;
      b.x += o.dx * o.depth * (1 - share);
      b.y += o.dy * o.depth * (1 - share);
      moved = true;
    }
    if (bounds)
      for (const m of ms) {
        const b = typeof bounds === 'function' ? bounds(m) : bounds;
        m.x = Math.min(Math.max(m.x, b.x0 + m.w / 2), Math.max(b.x0 + m.w / 2, b.x1 - m.w / 2));
        m.y = Math.min(Math.max(m.y, b.y0 + m.h / 2), Math.max(b.y0 + m.h / 2, b.y1 - m.h / 2));
      }
    if (!moved) break;
  }
}

/** The room a scatter keeps between marks, px: for their outlines; more once they carry a name under them. */
export const MARK_GAP = { bare: 8, named: 16 } as const;
/** The size a crowd's marks shrink to before they are made clusters, px. */
export const CROWD_SIZE = 22;
/** How far a mark may be pushed from its place, in its sizes, before it joins its nearest. */
export const STRAY = 3;

/**
 * How near points stand on the screen, px, before they are one cluster whatever the count, once the screen is full
 * (`joinAt`): a cluster so made no wider than this, so a crowd becomes several, and a zoom parts them.
 */
export const JOIN = 34;
/** The join for `n` points where `max` marks may stand: none while a quarter of them would, all of it once they all would. */
export const joinAt = (n: number, max: number): number => JOIN * Math.min(1, Math.max(0, (n - max / 4) / (max * 0.75)));

/**
 * Points made at most `max` groups, the nearest first, and those nearer than `join` one while their group stays no
 * wider than it: each group merged with its nearest (single linkage) until few enough remain; then each pair nearer
 * than `join` merged where what they make is that narrow. Above four times `max`, first gathered by a grid grown until
 * they are that few. The links are only
 * those between groups within a reach, found by a grid of that reach and doubled until the merging is done, so a
 * zoom's layout weighs a few thousand links rather than every pair.
 */
function grouped<T extends { readonly x: number; readonly y: number }>(near: readonly T[], max: number, w: number, h: number, join = 0): T[][] {
  let groups: T[][] = near.map((n) => [n]);
  if (groups.length <= 1 || (groups.length <= max && !join)) return groups;
  for (let cell = Math.sqrt((w * h) / (max * 4)) * 0.25; groups.length > max * 4; cell *= 1.25) {
    const by = new Map<string, T[]>();
    for (const n of near) {
      const key = `${Math.floor(n.x / cell)},${Math.floor(n.y / cell)}`;
      const g = by.get(key);
      if (g) g.push(n);
      else by.set(key, [n]);
    }
    groups = [...by.values()];
  }
  const at = groups.map(centreOf);
  const n = at.length;
  const xs = at.map((a) => a[0]);
  const ys = at.map((a) => a[1]);
  const span = Math.max(1, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const parent = new Int32Array(n);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  for (let reach = Math.max(join, (span / Math.sqrt(max)) * 0.5); ; reach *= 2) {
    // the links within reach, by a grid of cells that wide: each group against its own cell and the next ones
    const cells = new Map<string, number[]>();
    at.forEach(([x, y], i) => {
      const key = `${Math.floor(x / reach)},${Math.floor(y / reach)}`;
      const c = cells.get(key);
      if (c) c.push(i);
      else cells.set(key, [i]);
    });
    const links: number[] = [];
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(xs[i]! / reach);
      const cy = Math.floor(ys[i]! / reach);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (const j of cells.get(`${cx + dx},${cy + dy}`) ?? []) {
            if (j <= i) continue;
            const d = Math.hypot(xs[i]! - xs[j]!, ys[i]! - ys[j]!);
            if (d <= reach) links.push(d, i, j);
          }
    }
    const order = Array.from({ length: links.length / 3 }, (_, l) => l).sort((a, b) => links[a * 3]! - links[b * 3]!);
    for (let i = 0; i < n; i++) parent[i] = i;
    // each group's box, by its root, so a join keeps a cluster narrow
    const box = at.map(([x, y]) => [x, x, y, y]);
    let left = n;
    for (const l of order) {
      const d = links[l * 3]!;
      if (left <= max && d > join) break;
      const a = find(links[l * 3 + 1]!);
      const b = find(links[l * 3 + 2]!);
      if (a === b) continue;
      const p = box[a]!;
      const q = box[b]!;
      const u = [Math.min(p[0]!, q[0]!), Math.max(p[1]!, q[1]!), Math.min(p[2]!, q[2]!), Math.max(p[3]!, q[3]!)];
      if (left <= max && Math.max(u[1]! - u[0]!, u[3]! - u[2]!) > join) continue;
      parent[a] = b;
      box[b] = u;
      left--;
    }
    // every group within one reach of another at the span: all were linked, so no reach further is needed
    if (left <= max || reach > span * 2) break;
  }
  const out = new Map<number, T[]>();
  groups.forEach((g, i) => {
    const r = find(i);
    const o = out.get(r);
    if (o) o.push(...g);
    else out.set(r, [...g]);
  });
  return [...out.values()];
}
const centreOf = (g: readonly { readonly x: number; readonly y: number }[]) => [g.reduce((s, n) => s + n.x, 0) / g.length, g.reduce((s, n) => s + n.y, 0) / g.length] as const;

/**
 * A scatter laid out in a view, balanced: the points placed in or near the screen, made at most `max` groups, the
 * nearest first; every mark started as large as the space the groups share allows (`MARK_SIZE`), a point's as wide as
 * its length at the zoom's scale, and relaxed; while any still overlap, or were pushed further than `STRAY` times their size
 * from their place, all shrink a step, down to `CROWD_SIZE`, and relax again; past it, what still overlaps (or strayed)
 * is made one cluster with what it meets (or its nearest), and laid out again.
 */
export function scatter(
  points: readonly AtlasPoint[],
  view: View,
  w: number,
  h: number,
  max = MAX_MARKS,
  pxPerSecond = 0.5,
  prior?: ReadonlyMap<string, readonly [number, number]>,
): Laid {
  const k = view.k;
  // the screen in the atlas's px at this zoom, with a margin (`REACH`) so a layout held while the view moves a little
  // (`nextBasis`) still covers the screen, and marks entering it are laid out with their neighbours
  const x0 = -view.x - w * REACH;
  const x1 = -view.x + w * (1 + REACH);
  const y0 = -view.y - h * REACH;
  const y1 = -view.y + h * (1 + REACH);
  // how much more of the atlas the margin lays out than the screen shows, so the cap and the sizes are the screen's
  const within = (a0: number, a1: number, b: number) => Math.max(1, Math.min(a1, b) - Math.max(a0, 0));
  const share = (within(x0, x1, w * k) * within(y0, y1, h * k)) / (within(-view.x, w - view.x, w * k) * within(-view.y, h - view.y, h * k));
  type Near = { readonly p: AtlasPoint; readonly x: number; readonly y: number };
  const at = (p: AtlasPoint): Near => {
    const [bx, by] = placed(p, SCATTER, w, h);
    return { p, x: bx * k, y: by * k };
  };
  const near = points.map(at).filter((n) => n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1);
  const cap = Math.round(max * share);
  const groups = grouped(near, cap, w, h, joinAt(near.length, cap));
  // the atlas's box at this zoom, clear of the tools (at its right, or on a phone in a row at its foot) and a name under
  // its foot; a mark whose place is on the screen held on the screen too, so one pushed by its neighbours never leaves
  // the view that shows its place
  const [right, foot] = w < NARROW ? [4, 44] : [44, 18];
  const atlasBox = { x0: 4, x1: w * k - right, y0: 4, y1: h * k - foot };
  const screenBox = {
    x0: Math.max(atlasBox.x0, -view.x + 4),
    x1: Math.min(atlasBox.x1, -view.x + w - right),
    y0: Math.max(atlasBox.y0, -view.y + 4),
    y1: Math.min(atlasBox.y1, -view.y + h - foot),
  };
  const inside = (m: Moving) => (m.ax >= screenBox.x0 && m.ax <= screenBox.x1 && m.ay >= screenBox.y0 && m.ay <= screenBox.y1 ? screenBox : atlasBox);
  let size = Math.min(MARK_SIZE.max, Math.max(MARK_SIZE.min, Math.sqrt((w * h * share) / Math.max(1, groups.length)) * MARK_ROOM));
  const floor = Math.min(size, Math.max(MARK_SIZE.min, CROWD_SIZE));
  // a mark starts as far from its place as its points' marks stood from theirs in the layout before, so a layout
  // follows the one it replaces, at any zoom
  const before = (g: readonly Near[]): readonly [number, number] | undefined => {
    const at = g.flatMap((n) => {
      const d = prior?.get(n.p.key);
      return d ? [[n.x + d[0], n.y + d[1]] as const] : [];
    });
    return at.length ? [at.reduce((s, a) => s + a[0], 0) / at.length, at.reduce((s, a) => s + a[1], 0) / at.length] : undefined;
  };
  const mark = (g: readonly Near[], x?: number, y?: number): Moving => {
    const [ax, ay] = centreOf(g);
    const was = x === undefined ? before(g) : undefined;
    const from = { x: x ?? was?.[0] ?? ax, y: y ?? was?.[1] ?? ay, ax, ay };
    if (g.length === 1) return { ...from, h: size, w: Math.min(w * 0.7, Math.max(size, g[0]!.p.seconds * pxPerSecond * k)), points: [g[0]!.p] };
    const d = Math.min(MARK_SIZE.max * 1.3, Math.max(20, size * (0.9 + 0.12 * Math.log2(g.length))));
    return { ...from, w: d, h: d, points: g.map((n) => n.p) };
  };
  let ms = groups.map((g) => mark(g));
  for (let pass = 0; pass < 24; pass++) {
    relax(ms, 32, size >= WAVE_FROM ? MARK_GAP.named : MARK_GAP.bare, 0.08, inside);
    const crowded = pairs(ms, 0).filter(([i, j]) => overlap(ms[i]!, ms[j]!, 0).depth > 0);
    const far = ms.flatMap((m, i) => (ms.length > 1 && Math.hypot(m.x - m.ax, m.y - m.ay) > STRAY * Math.max(m.w, m.h) ? [i] : []));
    if (!crowded.length && !far.length) break;
    // all shrink a step while they can
    if (size > floor) {
      size = Math.max(floor, size * 0.85);
      ms = ms.map((m) => mark(m.points.map(at), m.x, m.y));
      continue;
    }
    // what couldn't get free joins what it overlaps, the nearest pairs first and each mark once a pass, so a crowd
    // becomes a few clusters rather than one; what went too far from home joins the nearest
    const parent = ms.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
    const taken = new Set<number>();
    const home = ([i, j]: [number, number]) => Math.hypot(ms[i]!.ax - ms[j]!.ax, ms[i]!.ay - ms[j]!.ay);
    for (const [i, j] of crowded.sort((a, b) => home(a) - home(b)))
      if (!taken.has(i) && !taken.has(j)) {
        parent[find(i)] = find(j);
        taken.add(i).add(j);
      }
    for (const i of far) {
      if (taken.has(i)) continue;
      const m = ms[i]!;
      let best = -1;
      let dist = Infinity;
      ms.forEach((o, j) => {
        const d = Math.hypot(o.ax - m.ax, o.ay - m.ay);
        if (j !== i && d < dist) ((dist = d), (best = j));
      });
      parent[find(i)] = find(best);
      taken.add(i).add(best);
    }
    const joined = new Map<number, Near[]>();
    ms.forEach((m, i) => {
      const r = find(i);
      const j = joined.get(r);
      if (j) j.push(...m.points.map(at));
      else joined.set(r, m.points.map(at));
    });
    ms = [...joined.values()].map((g) => mark(g));
  }
  return {
    items: ms.map((m) => ({
      key: m.points.length === 1 ? m.points[0]!.key : `cluster:${m.points[0]!.key}:${m.points.length}`,
      x: m.x + view.x,
      y: m.y + view.y,
      w: m.w,
      h: m.h,
      points: m.points,
      cluster: m.points.length > 1,
    })),
    cells: [],
    size,
  };
}

/**
 * A stack of rows laid out in a view: each point a pill on its row (`v`), as long as it lasts against the longest
 * (which takes 86 % of the width), as tall as the rows allow; across, from the left, at the centre, or shifted by its
 * tone (`u`) in what its length leaves.
 */
export function rows(points: readonly AtlasPoint[], shape: Extract<Shape, { kind: 'rows' }>, view: View, w: number, h: number): Laid {
  const box = inner(w, h);
  const m = marginOf(w);
  const k = view.k;
  const rowH = (box.h / Math.max(1, shape.count)) * k;
  const ph = Math.min(72, Math.max(4, rowH * 0.68));
  const longest = Math.max(1e-6, ...points.map((p) => p.seconds));
  const items = points.map((p): Item => {
    const pw = Math.max(ph, (p.seconds / longest) * box.w * 0.86 * k);
    const left = m.left * k + view.x;
    const span = box.w * k;
    const x = shape.across === 'left' ? left + pw / 2 : shape.across === 'centre' ? left + span / 2 : left + p.u * (span - pw) + pw / 2;
    return { key: p.key, x, y: (m.top + ((p.v + 0.5) * box.h) / Math.max(1, shape.count)) * k + view.y, w: pw, h: ph, points: [p], cluster: false };
  });
  return { items, cells: [], size: ph };
}

/** A grid laid out in a view: every cell a circle, each point in its cell (`u` its column, `v` its row). */
export function grid(points: readonly AtlasPoint[], shape: Extract<Shape, { kind: 'grid' }>, view: View, w: number, h: number): Laid {
  const f = gridFrame(shape, w, h);
  const d = f.cell * view.k * 0.74;
  const cells: Cell[] = [];
  const filled = new Set(points.map((p) => `${p.u},${p.v}`));
  for (let r = 0; r < shape.rows; r++)
    for (let c = 0; c < shape.columns; c++) {
      const [x, y] = toScreen({ u: c, v: r }, view, w, h, shape);
      cells.push({ x, y, d, word: shape.word?.(c, r), filled: filled.has(`${c},${r}`) });
    }
  const items = points.map((p): Item => {
    const [x, y] = toScreen(p, view, w, h, shape);
    return { key: p.key, x, y, w: d, h: d, points: [p], cluster: false };
  });
  return { items, cells, size: d };
}

/**
 * The points laid out in their shape, in a view; a scatter's marks started as far from their places as `prior` says
 * each point's mark stood from its own before, px (`priorOf`).
 */
export function layout(points: readonly AtlasPoint[], shape: Shape, view: View, w: number, h: number, prior?: ReadonlyMap<string, readonly [number, number]>): Laid {
  if (shape.kind === 'rows') return rows(points, shape, view, w, h);
  if (shape.kind === 'grid') return grid(points, shape, view, w, h);
  return scatter(points, view, w, h, shape.max, shape.pxPerSecond, prior);
}

/** How far each point's mark stands from the point's place in a layout made at `basis`, px: the next one's `prior`. */
export function priorOf(laid: Laid, basis: View, w: number, h: number): Map<string, readonly [number, number]> {
  const out = new Map<string, readonly [number, number]>();
  for (const it of laid.items)
    for (const p of it.points) {
      const [x, y] = toScreen(p, basis, w, h);
      out.set(p.key, [it.x - x, it.y - y]);
    }
  return out;
}

/** How far past the screen a scatter is laid out, in screens. */
export const REACH = 0.35;
/** How far the view moves before a scatter is laid out again: a zoom by this factor either way, a pan by this share of the screen. */
export const HOLD = { zoom: 1.25, pan: 0.15 } as const;

/**
 * The view a scatter is laid out at, given the one it was last laid out at (`basis`) and the one shown: kept while the
 * view zooms less than `HOLD.zoom` either way and pans less than `HOLD.pan` of the screen, so a mark doesn't split
 * and merge back as a zoom wavers about where it would; the view shown once past it, and the whole atlas always.
 */
export function nextBasis(basis: View, view: View, w: number, h: number): View {
  if (view.k === basis.k && view.x === basis.x && view.y === basis.y) return basis;
  if (view.k === 1 || Math.abs(Math.log(view.k / basis.k)) >= Math.log(HOLD.zoom)) return view;
  const cx = (v: View) => (w / 2 - v.x) / v.k;
  const cy = (v: View) => (h / 2 - v.y) / v.k;
  return Math.abs(cx(view) - cx(basis)) * view.k > w * HOLD.pan || Math.abs(cy(view) - cy(basis)) * view.k > h * HOLD.pan ? view : basis;
}

/** A mark as drawn while it moves: its centre in the atlas's px at the whole atlas, its size in px, its opacity. */
export interface Frame {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly o: number;
}

/** A laid-out mark's frame, from the view it was laid out at. */
export const frameOf = (it: Item, basis: View): Frame => ({ x: (it.x - basis.x) / basis.k, y: (it.y - basis.y) / basis.k, w: it.w, h: it.h, o: 1 });

/** Between two frames, `t` 0 to 1. */
export const between = (a: Frame, b: Frame, t: number): Frame => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  w: a.w + (b.w - a.w) * t,
  h: a.h + (b.h - a.h) * t,
  o: a.o + (b.o - a.o) * t,
});

/** A frame on the screen, in `view`. */
export const onScreen = (f: Frame, view: View): Frame => ({ ...f, x: f.x * view.k + view.x, y: f.y * view.k + view.y });

/**
 * From one layout to the next: where each new mark starts (where it was; else where the mark that held its first point
 * was, emerging from it, faded in if that mark stays; else where it goes, faded in) and each mark that goes away, moving
 * into the mark that now holds its first point (or where it was) as it fades out. `now` holds the frames drawn now.
 */
export function transition(
  now: ReadonlyMap<string, Frame>,
  old: readonly Item[],
  items: readonly Item[],
  to: ReadonlyMap<string, Frame>,
): { readonly from: Map<string, Frame>; readonly leaving: { readonly item: Item; readonly from: Frame; readonly to: Frame }[] } {
  const was = new Map<string, string>();
  for (const it of old) for (const p of it.points) was.set(p.key, it.key);
  const is = new Map<string, string>();
  for (const it of items) for (const p of it.points) is.set(p.key, it.key);
  const from = new Map<string, Frame>();
  for (const it of items) {
    const target = to.get(it.key)!;
    const same = now.get(it.key);
    const ownerKey = was.get(it.points[0]!.key);
    const owner = ownerKey !== undefined ? now.get(ownerKey) : undefined;
    from.set(it.key, same ?? (owner ? (to.has(ownerKey!) ? { ...owner, w: target.w, h: target.h, o: 0 } : owner) : { ...target, o: 0 }));
  }
  const leaving = old
    .filter((it) => !to.has(it.key) && now.has(it.key))
    .map((it) => {
      const f = now.get(it.key)!;
      const into = to.get(is.get(it.points[0]!.key) ?? '');
      return { item: it, from: f, to: into ? { ...into, w: f.w, h: f.h, o: 0 } : { ...f, o: 0 } };
    });
  return { from, leaving };
}

/**
 * A waveform's path inside a mark at (cx, cy), `w` by `h`: each column's peak (0 to 255) mirrored about the middle,
 * in the inner box a rounded end leaves clear (the peaks resampled by their maximum).
 */
export function wavePath(peaks: ArrayLike<number>, cx: number, cy: number, w: number, h: number): string {
  if (!peaks.length) return '';
  const iw = w - h * 0.6;
  const ih = h * 0.34;
  const columns = Math.max(4, Math.min(peaks.length, Math.floor(iw / 2.5)));
  const left = cx - iw / 2;
  const step = iw / columns;
  let d = '';
  for (let c = 0; c < columns; c++) {
    let m = 0;
    for (let i = Math.floor((c * peaks.length) / columns), end = Math.max(i + 1, Math.floor(((c + 1) * peaks.length) / columns)); i < end; i++) m = Math.max(m, peaks[i]!);
    const a = Math.max(0.5, (m / 255) * ih);
    const x = left + (c + 0.5) * step;
    d += `M${x.toFixed(1)} ${(cy - a).toFixed(1)}V${(cy + a).toFixed(1)}`;
  }
  return d;
}

/**
 * A shade's stops for a gradient along a waveform: each column's hue (0–255 of the turn) and strength (0–255), two
 * bytes a column, as CSS colours from grey to its hue at `light` % lightness.
 */
export function shadeStops(shade: ArrayLike<number>, light = 66): { readonly at: number; readonly colour: string }[] {
  const n = Math.floor(shade.length / 2);
  return Array.from({ length: n }, (_, i) => ({
    at: n > 1 ? i / (n - 1) : 0,
    colour: `hsl(${((shade[i * 2]! / 255) * 360).toFixed(0)} ${Math.round((shade[i * 2 + 1]! / 255) * 85)}% ${light}%)`,
  }));
}
