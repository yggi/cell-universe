/**
 * Where a recording stands on the atlas (decision 103), from its measured features: down by its length, on a log scale
 * from 40 ms to 400 s; across by its tone, from noise to a sine (its spectrum's flatness and its pitch's clarity
 * together); in the colour its sound casts, a tone its pitch's by the hub's pitch-colour contract, a noise tinted by its
 * slope (brown, pink, white); its outline weighed by its loudness. Overview over exactness: places too close are pushed
 * apart a little (`spreadPlaces`), so a cluster reads as many and not as one.
 */
import { maxChroma, midiOf, pitchColour } from '@yggi/cell-ui/dsp';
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

/** The colour a sound casts: its hue in degrees, how saturated it is in percent of what that hue can be, its CSS. */
export interface Tint {
  readonly h: number;
  readonly s: number;
  readonly css: string;
}

export interface AtlasPlace {
  /** Across, 0 (noise) to 1 (a sine). */
  readonly u: number;
  /** Down, 0 (40 ms) to 1 (400 s). */
  readonly v: number;
  readonly seconds: number;
  /** How tonal it is, 0 to 1 (`u` before it was spread). */
  readonly tone: number;
  readonly colour: Tint;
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
 * The colour a sound casts: with a pitch and a tone of a half or more, its pitch's colour by the hub's pitch-colour
 * contract (v2, OKLCH: its lightness kept between 0.5 and 0.85 so a low bass and a high bell both read), as vivid as it is
 * tonal, a share of the most that hue holds at that lightness; otherwise its noise's tint, greyed as it nears a tone it
 * doesn't hold.
 */
export function colourOf(f: Pick<Features, 'pitchHz' | 'slopeDb'>, tone: number): Tint {
  if (f.pitchHz !== undefined && tone >= 0.5) {
    const c = pitchColour(midiOf(f.pitchHz));
    const s = 20 + 70 * clamp01((tone - 0.5) / 0.4);
    const L = Math.min(0.85, Math.max(0.5, c.L));
    const C = (maxChroma(L, c.hue) * s) / 100;
    return { h: c.hue, s, css: `oklch(${L.toFixed(3)} ${C.toFixed(3)} ${c.hue.toFixed(1)})` };
  }
  const n = noiseTint(f.slopeDb);
  const s = n.s * (1 - 0.5 * clamp01(tone / 0.5));
  return { h: n.h, s, css: `hsl(${n.h.toFixed(1)} ${s.toFixed(0)}% ${n.l.toFixed(0)}%)` };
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
