// The recordings' atlas (decision 101): each recording's features measured once and kept in this browser by its file's
// hash, so an atlas of a thousand draws from what is kept and measures only what is new; a page's point on the atlas
// from them; and its waveform for a cartouche tall enough to show one, from its kept peaks (decision 030) or, until
// they are read, its icon's outline (decision 023).
import { SvelteMap } from 'svelte/reactivity';
import { ATLAS_RULES, downOf, noteWord, placeOf, soundWord, spreadPlaces, type Features, type ItemPage, type LibraryPage, type Peaks } from '../core';
import type { AtlasPoint } from '../ui/atlas';
import { known } from './features-kept.svelte';
import { seconds } from './kinds';
import { featuresFor, measurable } from './suggest.svelte';
import { session } from './session.svelte';
import { keptPeaks } from '../web/peaks';
import { outlineOf } from './waveicons.svelte';

// one measured at a time: the worker takes one anyway, and a thousand asked at once would hold the files they read
const queue: ItemPage[] = [];
const asked = new Set<string>();
let running = false;
async function next(): Promise<void> {
  if (running) return;
  const page = queue.shift();
  if (!page) return;
  running = true;
  try {
    await featuresFor(page);
  } finally {
    running = false;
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

/** A recording's point on the atlas, from its features, before it is spread. */
export function pointOf(page: LibraryPage, f: Features): AtlasPoint {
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
    detail: [seconds(f.seconds), tonal ? note(f.pitchHz) : 'noise', Number.isFinite(f.loudnessDb) ? `${f.loudnessDb.toFixed(0)} dB` : 'silent'].filter(Boolean).join(' · '),
    ...(word ? { word } : {}),
    ...(tonal ? { hue: p.colour.h } : {}),
  };
}

/** The pages' points, spread so none hides another, and how many of the measurable are still being measured. */
export function pointsOf(pages: readonly LibraryPage[]): { readonly points: AtlasPoint[]; readonly measuring: number; readonly undrawn: number } {
  const points: AtlasPoint[] = [];
  let measuring = 0;
  let undrawn = 0;
  for (const p of pages) {
    const f = featuresKnown(p);
    if (f) points.push(pointOf(p, f));
    else if (f === undefined) measuring++;
    else undrawn++;
  }
  return { points: spreadPlaces(points), measuring, undrawn };
}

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

/** A page's waveform as peaks 0 to 255: its kept peaks once read, its icon's outline meanwhile. */
export function waveOf(page: LibraryPage | undefined): ArrayLike<number> | undefined {
  if (!page || !measurable(page) || !page.hash) return undefined;
  const hash = page.hash;
  const w = waves.get(hash);
  if (w) return w;
  if (!wanted.has(hash) && session.store) {
    wanted.add(hash);
    const store = session.store;
    queueMicrotask(() => void keptPeaks(store, hash).then((p) => p && waves.set(hash, columnsOf(p))));
  }
  return outlineOf(page) ?? undefined;
}
