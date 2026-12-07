/**
 * Where a recording might be cut, and what each slice is (decision 082): cuts spread evenly or found where a sound
 * starts, a cut moved to the nearest zero crossing, the sounding stretch of a span and the dead band after a slice's
 * sound dies, and a slice's measures (its length, its peak, the tags its features suggest) and a name made from them.
 * Every frame is the recording's own; nothing here decides, each is a suggestion the person sees before keeping it.
 */
import { featuresOf, noteWord, suggestTags, type Suggestion } from './features';

/** `n` slices of equal length between `start` and `end`: the `n − 1` cuts between them. */
export function evenCuts(start: number, end: number, n: number): number[] {
  const k = Math.max(1, Math.floor(n));
  return Array.from({ length: k - 1 }, (_, i) => Math.round(start + ((end - start) * (i + 1)) / k));
}

const HOP_MS = 5;

/** The level of each 5 ms hop of `[start, end)`, dBFS RMS, and the hop's length in frames. */
function envelope(mono: Float32Array, rate: number, start: number, end: number): { readonly db: Float64Array; readonly hop: number } {
  const hop = Math.max(1, Math.round((rate * HOP_MS) / 1000));
  const n = Math.max(0, Math.ceil((end - start) / hop));
  const db = new Float64Array(n);
  for (let h = 0; h < n; h++) {
    const a = start + h * hop;
    const b = Math.min(end, a + hop);
    let s = 0;
    for (let i = a; i < b; i++) s += mono[i]! * mono[i]!;
    db[h] = 10 * Math.log10(s / Math.max(1, b - a) + 1e-12);
  }
  return { db, hop };
}

/**
 * Where sounds start in `[start, end)`: a hop whose level rises sharply over the hops just before it, above a floor
 * under the loudest. `sensitivity` from 0 (only the clearest hits) to 1 (every small rise); onsets at least `gapMs`
 * apart; each placed at the quietest frame just before its rise, so a cut does not clip a transient.
 */
export function onsets(mono: Float32Array, rate: number, start: number, end: number, sensitivity = 0.5, gapMs = 60): number[] {
  const { db, hop } = envelope(mono, rate, start, end);
  if (db.length < 3) return [];
  const s = Math.min(1, Math.max(0, sensitivity));
  const rise = 18 - 14 * s; // dB over the recent past
  const floor = Math.max(...db) - (30 + 30 * s); // dB under the loudest hop
  const gap = Math.max(1, Math.round(gapMs / HOP_MS));
  const out: number[] = [];
  let last = -Infinity;
  for (let h = 2; h < db.length; h++) {
    if (db[h]! < floor) continue;
    const before = Math.min(db[h - 1]!, db[h - 2]!);
    if (db[h]! - before < rise || h - last < gap) continue;
    // back to the quietest frame in the hop before, so the cut sits ahead of the attack
    const from = start + (h - 1) * hop;
    let at = from;
    for (let i = from, q = Infinity; i < Math.min(end, from + hop); i++)
      if (Math.abs(mono[i]!) < q) {
        q = Math.abs(mono[i]!);
        at = i;
      }
    if (at > start + hop) out.push(at);
    last = h;
  }
  return out;
}

/** The frame nearest `at`, within `reach` frames, where the signal crosses zero; `at` itself when none does. */
export function nearestZero(mono: Float32Array, at: number, reach: number): number {
  const n = mono.length;
  for (let d = 0; d <= reach; d++) {
    for (const i of [at - d, at + d]) {
      if (i <= 0 || i >= n) continue;
      const a = mono[i - 1]!;
      const b = mono[i]!;
      if (b === 0 || a < 0 !== b < 0) return i;
    }
  }
  return at;
}

/** The stretch of `[start, end)` that sounds: from its first to its last 5 ms within `floorDb` of its loudest. */
export function soundingSpan(mono: Float32Array, rate: number, start: number, end: number, floorDb = 50): [number, number] {
  const { db, hop } = envelope(mono, rate, start, end);
  if (!db.length) return [start, end];
  const loudest = Math.max(...db);
  if (loudest <= -119) return [start, end];
  let a = 0;
  while (a < db.length && db[a]! < loudest - floorDb) a++;
  let b = db.length - 1;
  while (b > a && db[b]! < loudest - floorDb) b--;
  return [Math.max(start, start + a * hop), Math.min(end, start + (b + 1) * hop)];
}

/** What a slice is: its length, its peak and the tags its features suggest, and a word for its name. */
export interface SliceInfo {
  readonly seconds: number;
  /** dBFS. */
  readonly peakDb: number;
  readonly pitchHz?: number;
  readonly tags: readonly Suggestion[];
  /** A word for what it sounds like (`kick`, `snare`, `hat`, a note like `a3`, `hit`), or none. */
  readonly word?: string;
}

/** A slice `[start, end)` measured; its features are its first minute's. */
export function sliceInfo(mono: Float32Array, rate: number, start: number, end: number): SliceInfo {
  const a = Math.max(0, Math.min(start, mono.length));
  const b = Math.max(a, Math.min(end, mono.length, a + 60 * rate));
  const f = featuresOf(mono.subarray(a, b), rate);
  const tags = suggestTags(f);
  const has = (t: string) => tags.some((s) => s.tag === t);
  const word = ['kick', 'snare', 'hat'].find(has) ?? (f.pitchHz !== undefined ? noteWord(f.pitchHz) : has('percussive') ? 'hit' : undefined);
  return { seconds: (end - start) / rate, peakDb: f.peakDb, ...(f.pitchHz !== undefined ? { pitchHz: f.pitchHz } : {}), tags, ...(word ? { word } : {}) };
}

/** Each slice's title: `<base> <n>`, and its word when it has one (`beat 1 kick`, `beat 2 hat`). */
export const sliceTitles = (base: string, infos: readonly (Pick<SliceInfo, 'word'> | undefined)[]): string[] =>
  infos.map((s, i) => `${base} ${i + 1}${s?.word ? ` ${s.word}` : ''}`);
