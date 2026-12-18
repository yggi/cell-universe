// The recordings' atlas (decision 103): each recording's features measured once and kept in this browser by its file's
// hash, so an atlas of a thousand draws from what is kept and measures only what is new; a page's point on the atlas
// from them; and its waveform for a cartouche tall enough to show one, from its kept peaks (decision 030) or, until
// they are read, its icon's outline (decision 023).
import { SvelteMap } from 'svelte/reactivity';
import { ATLAS_RULES, downOf, noteWord, PAD_GRIDS, placeOf, soundWord, standings, type Arrangement, type Features, type ItemPage, type LibraryPage, type Peaks } from '../core';
import { type AtlasPoint, type AtlasShape as Shape } from '@yggi/cell-ui/widgets';
import { dbSaid } from '@yggi/cell-ui/dsp';
import { known, shades } from './features-kept.svelte';
import { lengthOf, seconds } from './kinds';
import { featuresFor, measurable } from './suggest.svelte';
import { session } from './session.svelte';
import { MEASURERS } from '../web/features';
import { keptPeaks } from '../web/peaks';
import { outlineOf } from './waveicons.svelte';

// as many measured at once as there are workers to measure them: a thousand asked at once would hold the files they read
const queue: ItemPage[] = [];
const asked = new Set<string>();
let running = 0;
async function next(): Promise<void> {
  if (running >= MEASURERS) return;
  const page = queue.shift();
  if (!page) return;
  running++;
  try {
    await featuresFor(page);
  } finally {
    running--;
    void next();
  }
}

/** A recording's features when known (null: it can't be measured); asks for them otherwise, undefined until measured. */
export function featuresKnown(page: LibraryPage): Features | null | undefined {
  if (!measurable(page) || !page.hash) return null;
  const f = known.get(page.hash);
  if (f !== undefined) return f;
  if (!asked.has(page.hash)) {
    asked.add(page.hash);
    queue.push(page);
    queueMicrotask(() => void next());
  }
  return undefined;
}

const note = (hz: number | undefined) => (hz === undefined ? undefined : noteWord(hz).replace('s', '♯').toUpperCase());

/** A recording's point on the atlas by its sound, from its features. */
export function pointOf(page: LibraryPage, measured: Features): AtlasPoint {
  // its length the page's, the whole of it: its features are its first minute's
  const f = { ...measured, seconds: lengthOf(page) ?? measured.seconds };
  const p = placeOf(f);
  const tonal = f.pitchHz !== undefined && p.tone >= 0.5;
  // a role names a cluster (`kick`, `pad`), a bare note doesn't
  const word =
    soundWord(f)
      ?.word.split(' ')[0]
      ?.replace(/^[a-g]s?-?\d+$/, '') || undefined;
  return {
    key: page.name,
    u: p.u,
    v: p.v,
    seconds: p.seconds,
    colour: `hsl(${p.colour.h.toFixed(1)} ${p.colour.s.toFixed(0)}% ${p.colour.l.toFixed(0)}%)`,
    weight: p.weight,
    label: page.title,
    detail: [seconds(f.seconds), tonal ? note(f.pitchHz) : 'noise', Number.isFinite(f.loudnessDb) ? dbSaid(f.loudnessDb, 0) : 'silent'].filter(Boolean).join(' · '),
    ...(word ? { word } : {}),
    ...(tonal ? { hue: p.colour.h } : {}),
  };
}

/**
 * The shape an arrangement lays its points in, for `rows` many of an album's: the same object for the same shape, so a
 * point measured doesn't hand the atlas a new shape, which it takes for another atlas (its view reset, its easing begun
 * again).
 */
const shapes = new Map<string, Shape>();
export function shapeOf(a: Arrangement, rows: number): Shape {
  const key = a.kind === 'album' ? `album:${Math.max(1, rows)}:${a.across}` : a.kind === 'pads' ? `pads:${a.device}` : 'scatter';
  let s = shapes.get(key);
  if (!s) {
    if (a.kind === 'album') s = { kind: 'rows', count: Math.max(1, rows), across: a.across };
    else if (a.kind === 'pads' && PAD_GRIDS[a.device]) {
      const g = PAD_GRIDS[a.device]!;
      s = { kind: 'grid', columns: g.columns, rows: g.rows, gapsAfterColumns: g.gapsAfterColumns, gapsAfterRows: g.gapsAfterRows, ...(g.word ? { word: g.word } : {}) };
    } else s = { kind: 'scatter' };
    shapes.set(key, s);
  }
  return s;
}

/**
 * The pages' points in an arrangement (the list's order is a pack's slots or a crate's order), the shape they stand in,
 * and how many of the measurable are still being measured or can't be drawn.
 */
export function pointsOf(
  pages: readonly (LibraryPage | undefined)[],
  a: Arrangement = { kind: 'sound' },
): { readonly points: AtlasPoint[]; readonly shape: Shape; readonly measuring: number; readonly undrawn: number } {
  let measuring = 0;
  let undrawn = 0;
  const fs = pages.map((p) => {
    if (!p) return undefined;
    const f = featuresKnown(p);
    if (f === undefined) measuring++;
    else if (f === null) undrawn++;
    return f ?? undefined;
  });
  const at = standings(fs, a);
  const points: AtlasPoint[] = [];
  at.forEach((s, i) => {
    const f = fs[i];
    if (s && f) points.push({ ...pointOf(pages[i]!, f), u: s.u, v: s.v });
    else if (f) undrawn++;
  });
  return { points, shape: shapeOf(a, points.length), measuring, undrawn };
}

/** A page's shade along its time (decision 103): two bytes a column, hue and strength, once it is measured. */
export const shadeOf = (page: LibraryPage | undefined): Uint8Array | undefined => (page && 'hash' in page && page.hash ? shades.get(page.hash) : undefined);

/** The atlas's ruled rows. */
export const RULES = ATLAS_RULES.map(([s, label]) => ({ v: downOf(s), label }));

// a waveform for a cartouche: its kept peaks by hash, at most 512 columns of each one's loudest, 0 to 255
const WAVE_COLUMNS = 512;
const waves = new SvelteMap<string, Uint8Array>();
const wanted = new Set<string>();
function columnsOf(p: Peaks): Uint8Array {
  const blocks = p.minmax.length / 2;
  const n = Math.max(1, Math.min(WAVE_COLUMNS, blocks));
  const out = new Uint8Array(n);
  let top = 0;
  for (let i = 0; i < p.minmax.length; i++) top = Math.max(top, Math.abs(p.minmax[i]!));
  for (let c = 0; c < n; c++) {
    let m = 0;
    for (let b = Math.floor((c * blocks) / n), end = Math.max(b + 1, Math.floor(((c + 1) * blocks) / n)); b < end; b++)
      m = Math.max(m, Math.abs(p.minmax[b * 2]!), Math.abs(p.minmax[b * 2 + 1]!));
    out[c] = top > 0 ? Math.round((m / top) * 255) : 0;
  }
  return out;
}

// waveforms read as a zoom shows them arrive together, every 80 ms, so the atlas draws them in one go rather than one by one
const arriving = new Map<string, Uint8Array>();
function arrived(hash: string, w: Uint8Array): void {
  if (!arriving.size)
    setTimeout(() => {
      for (const [k, v] of arriving) waves.set(k, v);
      arriving.clear();
    }, 80);
  arriving.set(hash, w);
}

/** A page's waveform as peaks 0 to 255: its kept peaks once read, its icon's outline meanwhile. */
export function waveOf(page: LibraryPage | undefined): ArrayLike<number> | undefined {
  if (!page || !measurable(page) || !page.hash) return undefined;
  const hash = page.hash;
  const w = waves.get(hash);
  if (w) return w;
  if (!wanted.has(hash) && session.store) {
    wanted.add(hash);
    const store = session.store;
    queueMicrotask(() => void keptPeaks(store, hash).then((p) => p && arrived(hash, columnsOf(p))));
  }
  return outlineOf(page) ?? undefined;
}
