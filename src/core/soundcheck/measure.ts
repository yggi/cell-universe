/**
 * A note measured as a soundcheck hears it (decision 096): the silence before it (its noise floor and any mains hum)
 * and the note itself (whether it was heard at all, its peak and loudness, clipping, DC, and how far it is off the
 * pitch played). The note's sound is `featuresOf`'s (decision 033); its pitch is looked for only near the note played,
 * by McLeod's estimator as the tuner reads it, so a harmonic is not taken for it. Pure: samples in, numbers out.
 */
import { dbOf, estimatePitch } from '@yggi/cell-ui/dsp';
import { featuresOf, type Features } from '../audio/features';
import { heard, peakDb } from '../setups/listen';

/** The mains a hum is looked for at, and the harmonics of each. */
export const MAINS = [50, 60] as const;
const HARMONICS = 3;
/** Frequencies the hum is measured against: at least 10 Hz off every harmonic of either mains. */
const QUIET = [40, 75, 85, 135, 165, 195];
/** A note's DC offset that is told, as a fraction of full scale (−40 dBFS). */
export const DC_TOLD = 0.01;
/** A hum quieter than this is no hum at all, however far it stands over a silence of nothing, dBFS. */
const HUM_HEARD = -100;

export interface Hum {
  readonly hz: 50 | 60;
  /** How far its loudest harmonic stands over the silence around it, dB. */
  readonly db: number;
  /** Its loudest harmonic's level, dBFS. */
  readonly levelDb: number;
}

export interface NoteMeasure {
  /** The note played, 0–127. */
  readonly key: number;
  /** Whether a sound rose over the silence before it (decision 048's `heard`). */
  readonly heard: boolean;
  readonly peakDb: number;
  readonly loudnessDb: number;
  readonly clips: number;
  /** The silence before it, dBFS RMS. */
  readonly floorDb: number;
  /** Mains hum in the silence, where one stands over it at all. */
  readonly hum?: Hum;
  /** The pitch heard near the note played, Hz, and how far off that note it is, cents; none for a sound with no clear pitch. */
  readonly pitchHz?: number;
  readonly cents?: number;
  /** The note's mean, as a fraction of full scale. */
  readonly dc: number;
  readonly features: Features;
}

/** A note's frequency at a reference for A4. */
export const hzOf = (key: number, a4 = 440): number => a4 * 2 ** ((key - 69) / 12);

/** How far a frequency is off a note, cents. */
export const centsOff = (hz: number, key: number, a4 = 440): number => 1200 * Math.log2(hz / hzOf(key, a4));

/** Some samples' level, dBFS RMS; −∞ for silence or none. */
export function rmsDb(samples: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < samples.length; i++) s += samples[i]! * samples[i]!;
  return samples.length ? dbOf(Math.sqrt(s / samples.length)) : -Infinity;
}

/** A sine's amplitude at one frequency, dBFS: Goertzel's over a Hann window. */
export function toneDb(samples: ArrayLike<number>, rate: number, hz: number): number {
  const n = samples.length;
  if (n < 2) return -Infinity;
  const k = (2 * Math.PI * hz) / rate;
  const c = 2 * Math.cos(k);
  let s1 = 0;
  let s2 = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    sum += w;
    const s0 = samples[i]! * w + c * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const re = s1 - s2 * Math.cos(k);
  const im = s2 * Math.sin(k);
  return dbOf((2 * Math.hypot(re, im)) / sum);
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[s.length >> 1]!;
};

/** Mains hum in a silence: the mains whose loudest harmonic stands furthest over the quiet frequencies between them; none when neither stands over them or the silence is nothing. */
export function humOf(silence: ArrayLike<number>, rate: number): Hum | undefined {
  // a 50 Hz period at least twice over, so the harmonics are told from what lies between them
  if (silence.length < (2 * rate) / 50) return undefined;
  const ground = median(QUIET.map((f) => toneDb(silence, rate, f)));
  let best: Hum | undefined;
  for (const hz of MAINS) {
    let levelDb = -Infinity;
    for (let h = 1; h <= HARMONICS; h++) levelDb = Math.max(levelDb, toneDb(silence, rate, hz * h));
    if (!(levelDb > HUM_HEARD)) continue;
    const db = ground === -Infinity ? Infinity : levelDb - ground;
    if (db > 0 && (!best || db > best.db)) best = { hz, db, levelDb };
  }
  return best;
}

/** The pitch heard near a note, Hz: the median of the clear readings within 20 dB of the loudest window, looked for within a fifth either side. */
export function pitchNear(mono: Float32Array, rate: number, key: number, a4 = 440): number | undefined {
  const expected = hzOf(key, a4);
  const minHz = expected / 1.5;
  const maxHz = expected * 1.5;
  // a window holding two periods of the lowest looked for, at least 2048 frames
  let size = 2048;
  while (size < (2 * rate) / minHz) size *= 2;
  if (mono.length < size) return undefined;
  const hop = size >> 1;
  const windows: { at: number; db: number }[] = [];
  for (let at = 0; at + size <= mono.length; at += hop) windows.push({ at, db: rmsDb(mono.subarray(at, at + size)) });
  const top = Math.max(...windows.map((w) => w.db));
  const found: number[] = [];
  for (const w of windows) {
    if (!(w.db > top - 20)) continue;
    const p = estimatePitch(mono.subarray(w.at, w.at + size), rate, { minHz, maxHz, minClarity: 0.85 });
    if (p) found.push(p.hz);
  }
  return found.length ? median(found) : undefined;
}

/**
 * A note measured: `before` the silence just before it was played, `during` from its note-on through its tail, both
 * mono at `rate`; `pitched` false for a drum, whose pitch is not looked for.
 */
export function measureNote(o: {
  readonly key: number;
  readonly before: Float32Array;
  readonly during: Float32Array;
  readonly rate: number;
  readonly a4?: number;
  readonly pitched?: boolean;
}): NoteMeasure {
  const features = featuresOf(o.during, o.rate);
  const was = heard(peakDb(o.before), features.peakDb);
  let mean = 0;
  for (let i = 0; i < o.during.length; i++) mean += o.during[i]!;
  mean /= Math.max(1, o.during.length);
  const hum = humOf(o.before, o.rate);
  const pitchHz = was && o.pitched !== false ? pitchNear(o.during, o.rate, o.key, o.a4) : undefined;
  return {
    key: o.key,
    heard: was,
    peakDb: features.peakDb,
    loudnessDb: features.loudnessDb,
    clips: features.clips,
    floorDb: rmsDb(o.before),
    ...(hum ? { hum } : {}),
    ...(pitchHz !== undefined ? { pitchHz, cents: centsOff(pitchHz, o.key, o.a4) } : {}),
    dc: mean,
    features,
  };
}
