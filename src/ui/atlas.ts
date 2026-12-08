// The atlas's geometry (cell-universe decision 101, staged for cell-ui's ui layer, decision 061): a view of the atlas's
// unit square zoomed and panned, the clusters cut from one hierarchy by how large a cell stands on the screen, and a
// mark's cartouche, a circle that stretches into a pill once its length at the zoom's scale is wider than it is tall.
// Pure: nothing here draws.

/** One mark: where it stands (0 to 1 each way), how long it lasts, its colour, its outline's weight (0 to 1). */
export interface AtlasPoint {
  readonly key: string;
  readonly u: number;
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

/** Where a point stands on the screen, in a box `w` by `h`, in `view`. */
export function toScreen(p: { readonly u: number; readonly v: number }, view: View, w: number, h: number): [number, number] {
  const bx = MARGIN.left + p.u * Math.max(1, w - MARGIN.left - MARGIN.right);
  const by = MARGIN.top + p.v * Math.max(1, h - MARGIN.top - MARGIN.bottom);
  return [bx * view.k + view.x, by * view.k + view.y];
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

/** The view that fits these points with `pad` px around them, zoomed in at least `least` times the view it leaves. */
export function fitting(points: readonly { readonly u: number; readonly v: number }[], from: View, w: number, h: number, pad = 64, least = 1.6): View {
  if (!points.length) return from;
  const at = points.map((p) => toScreen(p, WHOLE, w, h));
  const x0 = Math.min(...at.map((a) => a[0]));
  const x1 = Math.max(...at.map((a) => a[0]));
  const y0 = Math.min(...at.map((a) => a[1]));
  const y1 = Math.max(...at.map((a) => a[1]));
  const k = Math.min(MAX_ZOOM, Math.max(from.k * least, Math.min(w / (x1 - x0 + 2 * pad), h / (y1 - y0 + 2 * pad))));
  return held({ k, x: w / 2 - ((x0 + x1) / 2) * k, y: h / 2 - ((y0 + y1) / 2) * k }, w, h);
}

/** The grids clusters are cut from, cells across the atlas's height, coarsest first; a cell's width the atlas's aspect. */
export const LEVELS = [3, 5, 8, 13, 21, 34, 55, 89] as const;
const ASPECT = 1.45;

/** A level: each cell's points by its key (`col,row`). */
export interface Level {
  readonly n: number;
  readonly cells: ReadonlyMap<string, readonly AtlasPoint[]>;
}

/** The hierarchy, built once for a set of points: a cell of one level the union of cells of the next. */
export function levelsOf(points: readonly AtlasPoint[]): readonly Level[] {
  return LEVELS.map((n) => {
    const cells = new Map<string, AtlasPoint[]>();
    for (const p of points) {
      const k = `${Math.min(Math.ceil(n * ASPECT) - 1, Math.floor(p.u * n * ASPECT))},${Math.min(n - 1, Math.floor(p.v * n))}`;
      const c = cells.get(k);
      if (c) c.push(p);
      else cells.set(k, [p]);
    }
    return { n, cells };
  });
}

/** What is drawn at a zoom: each cell of six or more a cluster, the rest their points; at the finest level, every point. */
export interface Cut {
  readonly level: Level;
  readonly clusters: readonly { readonly key: string; readonly points: readonly AtlasPoint[] }[];
  readonly points: readonly AtlasPoint[];
}

/** Clusters of at least `least` points, at the finest level whose cells stand `cell` px or more across on the screen. */
export function cut(levels: readonly Level[], view: View, w: number, cell = 44, least = 6): Cut {
  const span = Math.max(1, w - MARGIN.left - MARGIN.right) * view.k;
  let level = levels[0]!;
  for (const l of levels) if (span / (l.n * ASPECT) >= cell) level = l;
  const finest = level === levels[levels.length - 1];
  const clusters: { key: string; points: readonly AtlasPoint[] }[] = [];
  const points: AtlasPoint[] = [];
  for (const [key, c] of level.cells)
    if (!finest && c.length >= least) clusters.push({ key, points: c });
    else points.push(...c);
  return { level, clusters, points };
}

/** A cluster's name: the word most of its points share, or its two commonest; none when its points have none. */
export function wordOf(points: readonly AtlasPoint[]): string | undefined {
  const count = new Map<string, number>();
  for (const p of points) if (p.word) count.set(p.word, (count.get(p.word) ?? 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (!top.length) return undefined;
  return top[0]![1] * 2 > points.length || top.length === 1 ? top[0]![0] : `${top[0]![0]}, ${top[1]![0]}`;
}

/** A cartouche's size at a zoom: its height grows slowly with the zoom, its width is its length at the zoom's scale, never under its height. */
export function cartouche(seconds: number, k: number, pxPerSecond = 0.5, base = 10): { readonly w: number; readonly h: number } {
  const h = Math.min(56, base * Math.sqrt(k));
  return { w: Math.max(h, seconds * pxPerSecond * k), h };
}

/** The height from which a cartouche shows its waveform inside, px. */
export const WAVE_FROM = 24;

/**
 * A waveform's path inside a cartouche at (cx, cy), `w` by `h`: each column's peak (0 to 255) mirrored about the middle,
 * in the inner box a rounded end leaves clear, `columns` of them (the peaks resampled by their maximum).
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
