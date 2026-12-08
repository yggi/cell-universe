/**
 * Where a recording stands on the atlas (decision 101), from its measured features: down by its length, on a log scale
 * from 40 ms to 400 s; across by its tone, from noise to a sine (its spectrum's flatness and its pitch's clarity
 * together); in the colour its sound casts, a tone its pitch's by the hub's pitch-colour contract, a noise tinted by its
 * slope (brown, pink, white); its outline weighed by its loudness. Overview over exactness: places too close are pushed
 * apart a little (`spreadPlaces`), so a cluster reads as many and not as one.
 */
import { midiOf, pitchColour } from '@yggi/cell-ui/dsp';
import type { Features } from './features';

/** The shortest and longest lengths the atlas spans, s: shorter sits at its top, longer at its foot. */
export const ATLAS_SECONDS = [0.04, 400] as const;
/** The lengths its rows are ruled at, with their words. */
export const ATLAS_RULES: readonly (readonly [number, string])[] = [
  [0.1, '100 ms'],
  [1, '1 s'],
  [10, '10 s'],
  [60, '1 min'],
];

/** A colour: hue in degrees, saturation and lightness in percent. */
export interface Hsl {
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

export interface AtlasPlace {
  /** Across, 0 (noise) to 1 (a sine). */
  readonly u: number;
  /** Down, 0 (40 ms) to 1 (400 s). */
  readonly v: number;
  readonly seconds: number;
  /** How tonal it is, 0 to 1 (`u` before it was spread). */
  readonly tone: number;
  readonly colour: Hsl;
  /** Its loudness, 0 (−40 dBFS or quieter) to 1 (−3 dBFS or louder): its outline's weight. */
  readonly weight: number;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const LOG_SPAN = Math.log10(ATLAS_SECONDS[1] / ATLAS_SECONDS[0]);

/** Where a length sits down the atlas, 0 to 1. */
export const downOf = (seconds: number): number => clamp01(Math.log10(Math.max(seconds, 1e-6) / ATLAS_SECONDS[0]) / LOG_SPAN);

/**
 * How tonal a sound is, 0 to 1: half its spectrum's lines (flatness 0.5 none, 0.0005 all, on a log scale) and half its
 * pitch's clarity, so a kick's few lines without a steady pitch sit between a snare and a bass.
 */
export function toneOf(f: Pick<Features, 'flatness' | 'clarity'>): number {
  const lines = clamp01(Math.log10(0.5 / Math.max(f.flatness, 1e-6)) / 3);
  return clamp01((lines + clamp01(f.clarity)) / 2);
}

// brown, pink and white, as a noise is tinted by its slope: −6, −3 and 0 dB an octave
const BROWN: Hsl = { h: 25, s: 45, l: 42 };
const PINK: Hsl = { h: 345, s: 55, l: 72 };
const WHITE: Hsl = { h: 220, s: 10, l: 84 };
const mixHsl = (a: Hsl, b: Hsl, t: number): Hsl => {
  let h2 = b.h;
  if (Math.abs(h2 - a.h) > 180) h2 += h2 < a.h ? 360 : -360;
  return { h: (((a.h + (h2 - a.h) * t) % 360) + 360) % 360, s: a.s + (b.s - a.s) * t, l: a.l + (b.l - a.l) * t };
};

/** A noise's tint by its spectrum's slope, dB an octave: brown at −6 or steeper, pink at −3, white at 0 or rising. */
export function noiseTint(slopeDb: number): Hsl {
  const t = clamp01((slopeDb + 6) / 6);
  return t < 0.5 ? mixHsl(BROWN, PINK, t * 2) : mixHsl(PINK, WHITE, (t - 0.5) * 2);
}

/**
 * The colour a sound casts: with a pitch and a tone of a half or more, its pitch's colour by the contract (its lightness
 * kept between 38 and 78 so a low bass and a high bell both read), as saturated as it is tonal; otherwise its noise's
 * tint, greyed as it nears a tone it doesn't hold.
 */
export function colourOf(f: Pick<Features, 'pitchHz' | 'slopeDb'>, tone: number): Hsl {
  if (f.pitchHz !== undefined && tone >= 0.5) {
    const c = pitchColour(midiOf(f.pitchHz));
    return { h: c.hue, s: 20 + 70 * clamp01((tone - 0.5) / 0.4), l: Math.min(78, Math.max(38, c.l)) };
  }
  const n = noiseTint(f.slopeDb);
  return { ...n, s: n.s * (1 - 0.5 * clamp01(tone / 0.5)) };
}

/** A recording's place on the atlas, before it is spread. */
export function placeOf(f: Features): AtlasPlace {
  const tone = toneOf(f);
  return {
    u: tone,
    v: downOf(f.seconds),
    seconds: f.seconds,
    tone,
    colour: colourOf(f, tone),
    weight: Number.isFinite(f.loudnessDb) ? clamp01((f.loudnessDb + 40) / 37) : 0,
  };
}

/** An atlas's width over its height, in its own units, so `spread` keeps a distance round on the screen. */
export const ATLAS_ASPECT = 1.45;

/**
 * Places pushed apart where closer than `gap` (in the atlas's height), a few rounds, so none hides another; a place
 * moves at most a little and stays inside the atlas. Neighbours found by a grid of `gap`, so a thousand places spread
 * in milliseconds. Pure: the same places in give the same places out.
 */
export function spreadPlaces<T extends { readonly u: number; readonly v: number }>(places: readonly T[], gap = 0.012, rounds = 24): T[] {
  const u = places.map((p) => p.u * ATLAS_ASPECT);
  const v = places.map((p) => p.v);
  const touched = new Set<number>();
  for (let r = 0; r < rounds; r++) {
    const grid = new Map<string, number[]>();
    for (let i = 0; i < u.length; i++) {
      const k = `${Math.floor(u[i]! / gap)},${Math.floor(v[i]! / gap)}`;
      const cell = grid.get(k);
      if (cell) cell.push(i);
      else grid.set(k, [i]);
    }
    let moved = false;
    for (let i = 0; i < u.length; i++) {
      const cx = Math.floor(u[i]! / gap);
      const cy = Math.floor(v[i]! / gap);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (const j of grid.get(`${cx + dx},${cy + dy}`) ?? []) {
            if (j <= i) continue;
            let ex = u[j]! - u[i]!;
            let ey = v[j]! - v[i]!;
            let d = Math.hypot(ex, ey);
            if (d >= gap) continue;
            // two at one place part along a direction their indices fix
            if (d === 0) ((ex = Math.cos(i + j) * 1e-6), (ey = Math.sin(i + j) * 1e-6), (d = 1e-6));
            const push = ((gap - d) / d) * 0.5;
            u[i] = u[i]! - ex * push;
            v[i] = v[i]! - ey * push;
            u[j] = u[j]! + ex * push;
            v[j] = v[j]! + ey * push;
            moved = true;
            touched.add(i).add(j);
          }
    }
    if (!moved) break;
  }
  return places.map((p, i) => (touched.has(i) ? { ...p, u: clamp01(u[i]! / ATLAS_ASPECT), v: clamp01(v[i]!) } : p));
}
