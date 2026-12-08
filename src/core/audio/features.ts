/**
 * What a recording sounds like, measured, and the tags that follow from it (decision 033): its length and level, its
 * envelope (how fast it starts, how far it falls), its spectrum (where its energy sits, how noisy it is) and its pitch,
 * each a number with its unit; then the tags those numbers suggest, each with the measure that suggested it, so a
 * person sees why before taking one. A suggestion is a guess the person confirms; nothing here tags a page by itself.
 *
 * The measures read cell-ui's pure dsp (its FFT and McLeod's pitch estimator), the mono mix at the file's rate.
 */
import { dbOf, estimatePitch, Spectra } from '@yggi/cell-ui/dsp';
import { decodeWav, monoOf } from '../wav';

export interface Features {
  readonly seconds: number;
  /** The loudest sample, dBFS. */
  readonly peakDb: number;
  /** The level of the sounding part (frames within 40 dB of the loudest), dBFS RMS. */
  readonly loudnessDb: number;
  /** ms from the first sounding frame to the loudest frame. */
  readonly attackMs: number;
  /** dB the level falls in the 500 ms after its loudest frame (to the end, when shorter). */
  readonly fallDb: number;
  /** The last 50 ms against the loudest frame, dB (−∞: silence). */
  readonly tailDb: number;
  /** The share of sounding frames within 10 dB of the loudest, 0 to 1. */
  readonly sustain: number;
  /** Where the energy sits: the spectrum's centre of mass, Hz. */
  readonly centroidHz: number;
  /** How noise-like the spectrum is, 0 (a single sine) to 1 (white noise): its geometric mean over its mean. */
  readonly flatness: number;
  /** The share of the energy under 150 Hz, 0 to 1. */
  readonly lowShare: number;
  /** How periodic the sound is, 0 to 1: the median of its windows' clarity (McLeod's), a sine near 1, noise near 0. */
  readonly clarity: number;
  /** How the spectrum falls with frequency, dB an octave, 40 Hz to 16 kHz: about 0 for white noise, −3 pink, −6 brown. */
  readonly slopeDb: number;
  /** The pitch most windows agree on, Hz; undefined when fewer than half have a clear one. */
  readonly pitchHz?: number;
  /** Runs of three or more samples at full scale. */
  readonly clips: number;
}

/** A tag a recording's features suggest, and the measure behind it. */
export interface Suggestion {
  readonly tag: string;
  readonly why: string;
}

const FRAME_MS = 10;
const SOUNDING_DB = 40;
const WINDOW = 4096;
const WINDOWS = 32;

/** A mono recording's features. */
export function featuresOf(mono: Float32Array, rate: number): Features {
  const n = mono.length;
  const seconds = n / rate;
  let peak = 0;
  let clips = 0;
  for (let i = 0, run = 0; i < n; i++) {
    const a = Math.abs(mono[i]!);
    if (a > peak) peak = a;
    // a run is at one rail: a sign change starts another
    if (a >= 0.999 && (run === 0 || Math.sign(mono[i]!) === Math.sign(mono[i - 1]!))) run++;
    else run = a >= 0.999 ? 1 : 0;
    if (run === 3) clips++;
  }

  // the envelope: RMS a 10 ms frame, in dB
  const hop = Math.max(1, Math.round((FRAME_MS / 1000) * rate));
  const frames = Math.max(1, Math.ceil(n / hop));
  const env = new Float64Array(frames);
  let top = -Infinity;
  let topAt = 0;
  for (let f = 0; f < frames; f++) {
    let s = 0;
    const end = Math.min(n, (f + 1) * hop);
    for (let i = f * hop; i < end; i++) s += mono[i]! * mono[i]!;
    env[f] = dbOf(Math.sqrt(s / Math.max(1, end - f * hop)));
    if (env[f]! > top) ((top = env[f]!), (topAt = f));
  }
  const sounding = (f: number) => env[f]! > top - SOUNDING_DB && env[f]! > -90;
  let first = 0;
  while (first < frames && !sounding(first)) first++;
  let last = frames - 1;
  while (last > first && !sounding(last)) last--;
  let power = 0;
  let count = 0;
  let near = 0;
  for (let f = first; f <= last; f++)
    if (sounding(f)) {
      power += 10 ** (env[f]! / 10);
      count++;
      if (env[f]! > top - 10) near++;
    }
  const after = Math.min(frames - 1, topAt + Math.round(500 / FRAME_MS));
  const tailFrames = Math.max(1, Math.round(50 / FRAME_MS));
  let tail = 0;
  for (let f = frames - tailFrames; f < frames; f++) tail += 10 ** (env[Math.max(0, f)]! / 10);

  // the spectrum: the mean of up to 32 windows across the sounding part
  const from = first * hop;
  const to = Math.min(n, (last + 1) * hop);
  const span = to - from;
  const size = WINDOW;
  const spectra = new Spectra(size, size);
  const bins = size / 2 + 1;
  const mean = new Float64Array(bins);
  const windows = span >= size ? Math.min(WINDOWS, 1 + Math.floor((span - size) / (size / 2))) : 1;
  const frame = new Float32Array(size);
  for (let w = 0; w < windows; w++) {
    const at = from + (windows > 1 ? Math.round(((span - size) * w) / (windows - 1)) : 0);
    frame.fill(0);
    frame.set(mono.subarray(at, Math.min(at + size, n)));
    const s = spectra.read(frame, rate);
    for (let b = 0; b < bins; b++) mean[b]! += (s.magnitudes[b]! * s.magnitudes[b]!) / windows;
  }
  const binHz = rate / size;
  let total = 0;
  let moment = 0;
  let low = 0;
  let logSum = 0;
  let used = 0;
  for (let b = 1; b < bins; b++) {
    const hz = b * binHz;
    const p = mean[b]!;
    total += p;
    moment += p * hz;
    if (hz < 150) low += p;
    if (hz >= 40 && hz <= 16000) ((logSum += Math.log(p + 1e-20)), used++);
  }
  let arith = 0;
  for (let b = 1; b < bins; b++) if (b * binHz >= 40 && b * binHz <= 16000) arith += mean[b]!;
  arith /= Math.max(1, used);
  const flatness = used && arith > 0 ? Math.min(1, Math.exp(logSum / used) / arith) : 0;
  // the slope: each third of an octave's mean power, a line fitted to its decibels against its octave
  const xs: number[] = [];
  const ys: number[] = [];
  for (let lo = 40; lo * 2 ** (1 / 3) <= 16000; lo *= 2 ** (1 / 3)) {
    const hi = lo * 2 ** (1 / 3);
    let sum = 0;
    let bands = 0;
    for (let b = Math.ceil(lo / binHz); b * binHz < hi && b < bins; b++) ((sum += mean[b]!), bands++);
    if (bands && sum > 0) (xs.push(Math.log2(Math.sqrt(lo * hi))), ys.push(10 * Math.log10(sum / bands)));
  }

  return {
    seconds,
    peakDb: dbOf(peak),
    loudnessDb: count ? 10 * Math.log10(power / count) : -Infinity,
    attackMs: Math.max(0, topAt - first) * FRAME_MS,
    fallDb: top - env[after]!,
    tailDb: 10 * Math.log10(tail / tailFrames) - top,
    sustain: count ? near / count : 0,
    centroidHz: total > 0 ? moment / total : 0,
    flatness,
    lowShare: total > 0 ? low / total : 0,
    slopeDb: slopeOf(xs, ys),
    ...pitchOf(mono, rate, from, to),
    clips,
  };
}

// The least-squares slope of ys against xs; 0 with fewer than two points.
function slopeOf(xs: readonly number[], ys: readonly number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) ((num += (xs[i]! - mx) * (ys[i]! - my)), (den += (xs[i]! - mx) ** 2));
  return den ? num / den : 0;
}

// How clear the pitch is across the sounding part (the median of every window's clarity, a frame of silence 0), and the
// pitch most windows agree on: the median of the clear ones, when at least half the windows have one.
function pitchOf(mono: Float32Array, rate: number, from: number, to: number): { clarity: number; pitchHz?: number } {
  const span = to - from - WINDOW;
  if (span < 0) return { clarity: 0 };
  const windows = Math.min(WINDOWS, 1 + Math.floor(span / (WINDOW / 2)));
  const found: number[] = [];
  const clear: number[] = [];
  for (let w = 0; w < windows; w++) {
    const at = from + Math.round((span * w) / Math.max(1, windows - 1));
    const p = estimatePitch(mono.subarray(at, at + WINDOW), rate, { minHz: 30, maxHz: 2000, minClarity: 0 });
    clear.push(p ? Math.max(0, Math.min(1, p.clarity)) : 0);
    if (p && p.clarity >= 0.85) found.push(p.hz);
  }
  found.sort((a, b) => a - b);
  clear.sort((a, b) => a - b);
  const clarity = clear[clear.length >> 1]!;
  return found.length * 2 >= windows ? { clarity, pitchHz: found[found.length >> 1]! } : { clarity };
}

const NAMES = ['c', 'cs', 'd', 'ds', 'e', 'f', 'fs', 'g', 'gs', 'a', 'as', 'b'];

/** A pitch's nearest note as a tag's word: `a3`, `cs4` (a sharp spelled `s`, since a tag keeps letters and digits). */
export function noteWord(hz: number): string {
  const m = Math.round(69 + 12 * Math.log2(hz / 440));
  return `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}

const hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`);
const db = (v: number) => `${v.toFixed(1)} dB`;

/**
 * The tags a recording's features suggest, each with its reason, in a fixed vocabulary: `clipped`, `quiet`;
 * `one-shot`, `long`; `percussive`, `sustained`; `pitched` and `note/<name>`, `tonal`, `noisy`; `low`, `bright`;
 * and for a short percussive sound, `drum` and a guess at which: `kick`, `snare` or `hat`.
 */
export function suggestTags(f: Features): Suggestion[] {
  const out: Suggestion[] = [];
  const say = (tag: string, why: string) => out.push({ tag, why });
  if (f.peakDb === -Infinity) return out;
  if (f.clips) say('clipped', `${f.clips} run${f.clips > 1 ? 's' : ''} at full scale`);
  if (f.peakDb < -20) say('quiet', `peaks at ${db(f.peakDb)}FS`);
  if (f.seconds < 2 && f.tailDb < -30) say('one-shot', `${f.seconds.toFixed(2)} s, ending ${db(-f.tailDb)} under its loudest`);
  if (f.seconds > 10) say('long', `${f.seconds.toFixed(1)} s`);
  const percussive = f.attackMs <= 30 && f.fallDb >= 20;
  if (percussive) say('percussive', `loudest ${f.attackMs} ms in, falling ${db(f.fallDb)} in the 500 ms after`);
  else if (f.sustain >= 0.5 && f.seconds >= 0.5) say('sustained', `${Math.round(f.sustain * 100)} % of it within 10 dB of its loudest`);
  if (f.pitchHz !== undefined) {
    say('pitched', `a clear pitch, ${f.pitchHz.toFixed(1)} Hz`);
    say(`note/${noteWord(f.pitchHz)}`, `${f.pitchHz.toFixed(1)} Hz is nearest ${noteWord(f.pitchHz).replace('s', '♯').toUpperCase()}`);
    if (f.flatness < 0.05) say('tonal', `a spectrum of lines (flatness ${f.flatness.toFixed(2)})`);
  } else if (f.flatness >= 0.25) say('noisy', `no clear pitch, a spectrum like noise (flatness ${f.flatness.toFixed(2)})`);
  if (f.lowShare >= 0.5) say('low', `${Math.round(f.lowShare * 100)} % of its energy under 150 Hz`);
  else if (f.centroidHz >= 4000) say('bright', `its energy centred at ${hz(f.centroidHz)}`);
  if (percussive && f.seconds < 2) {
    say('drum', 'short and percussive');
    if (f.lowShare >= 0.5 || f.centroidHz < 300) say('kick', `a guess: short, percussive, centred at ${hz(f.centroidHz)}`);
    else if (f.centroidHz >= 7000 && f.flatness >= 0.2) say('hat', `a guess: short, percussive, noisy, centred at ${hz(f.centroidHz)}`);
    else if (f.centroidHz >= 700 && f.flatness >= 0.1) say('snare', `a guess: short, percussive, noisy, centred at ${hz(f.centroidHz)}`);
  }
  return out;
}

/** Seconds of a file measured at most: its features are its first minute's. */
export const FEATURES_SPAN = 60;

/** A WAV file's features, of the mean of its channels over its first minute. */
export function featuresOfWav(wav: Uint8Array): Features | { readonly problem: string } {
  const d = decodeWav(wav);
  if ('problem' in d) return d;
  if (!d.channels.length) return { problem: 'no channels' };
  const n = Math.min(d.channels[0]!.length, FEATURES_SPAN * d.rate);
  return featuresOf(monoOf(d.channels, 0, n), d.rate);
}
