/**
 * Where a drum score's drums land on a device's pads (decision 070): a voice of drums (decision 068) plays a General MIDI
 * drum note on the key its driver places it on; a sampler's pads hold the person's own sounds, so the person may say,
 * for each drum, which pad it finds, or that it is not played; what each pad holds, where its driver reads it, names the
 * pads and lets the map be guessed from the sounds' names. A map is the person's taste for one device, kept by the app.
 * Pure.
 */
import type { DeviceVoice } from './voices';

/** A hat not said to be open. */
const CLOSED_HAT = /^(?!.*(open|\bohh?\b)).*(hat|\bhh\b)/i;

/** The General MIDI drums a score most often plays (Level 1 Percussion Key Map), by key, each with its family's words. */
export const GM_DRUMS: readonly { readonly key: number; readonly label: string; readonly words: readonly RegExp[] }[] = [
  { key: 36, label: 'Kick', words: [/kick/i, /\bbd\b/i, /bass ?drum/i, /\bkik\b/i] },
  { key: 35, label: 'Kick 2', words: [/kick/i, /\bbd\b/i, /bass ?drum/i] },
  { key: 38, label: 'Snare', words: [/snare/i, /\bsd\b/i, /\bsnr\b/i] },
  { key: 40, label: 'Snare 2', words: [/snare/i, /\bsd\b/i] },
  { key: 37, label: 'Side stick', words: [/rim/i, /stick/i, /\brs\b/i] },
  { key: 39, label: 'Clap', words: [/clap/i, /\bcp\b/i, /\bclp\b/i] },
  { key: 42, label: 'Closed hat', words: [/closed/i, /\bchh?\b/i, CLOSED_HAT] },
  { key: 44, label: 'Pedal hat', words: [/pedal/i, /closed/i, CLOSED_HAT] },
  { key: 46, label: 'Open hat', words: [/open/i, /\bohh?\b/i] },
  { key: 41, label: 'Low tom', words: [/(low|lo|floor).*tom/i, /tom/i] },
  { key: 45, label: 'Mid tom', words: [/(mid|med).*tom/i, /tom/i] },
  { key: 48, label: 'High tom', words: [/(high|hi).*tom/i, /tom/i] },
  { key: 49, label: 'Crash', words: [/crash/i, /cymbal/i, /\bcy\b/i] },
  { key: 51, label: 'Ride', words: [/ride/i, /cymbal/i] },
  { key: 54, label: 'Tambourine', words: [/tamb/i, /shak/i] },
  { key: 56, label: 'Cowbell', words: [/cow ?bell/i, /\bcb\b/i, /bell/i] },
];

/** For each drum (a General MIDI key), the key of the pad it finds, or null where it is not played; a drum not named lands as placed. */
export type DrumMap = Readonly<Record<string, number | null>>;

/** A pad of a voice of drums: its key, what is printed on it, and what it holds, where that was read. */
export interface PadHeld {
  readonly key: number;
  readonly label: string;
  readonly slot?: string;
  readonly name?: string;
  /** Its own level and pan, and how it plays, as the device counts and calls them. */
  readonly level?: number;
  readonly pan?: number;
  readonly mode?: string;
}

/** A voice of drums with a map laid over where its driver places them. */
export function drumMapped<V extends Pick<DeviceVoice, 'drum'>>(voice: V, map: DrumMap | undefined): V {
  if (!map || !voice.drum || !Object.keys(map).length) return voice;
  const placed = voice.drum;
  return {
    ...voice,
    drum: (key: number) => {
      const k = String(key);
      return k in map ? (map[k] ?? undefined) : placed(key);
    },
  };
}

/** A map as kept, each entry a General MIDI drum key on one of the voice's pads or null; anything else passed by. */
export function drumMapOf(value: unknown, pads: readonly Pick<PadHeld, 'key'>[]): DrumMap {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const keys = new Set(pads.map((p) => p.key));
  const out: Record<string, number | null> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const gm = Number(k);
    if (!Number.isInteger(gm) || gm < 0 || gm > 127) continue;
    if (v === null || (typeof v === 'number' && keys.has(v))) out[String(gm)] = v;
  }
  return out;
}

/**
 * A map guessed from what the pads hold: each drum on the first pad whose sound's name says it (a kick on a pad named
 * `BD 909`), the most particular words first (a `Hi Tom` the high tom's before any tom's), a pad already taken given to
 * a second drum only when no other pad says that one. Drums no name says are left out, so they land as placed.
 */
export function guessDrums(pads: readonly PadHeld[]): DrumMap {
  const named = pads.filter((p): p is PadHeld & { name: string } => !!p.name?.trim());
  const out: Record<string, number> = {};
  const taken = new Set<number>();
  const ranks = Math.max(...GM_DRUMS.map((d) => d.words.length));
  for (const fresh of [true, false])
    for (let r = 0; r < ranks; r++)
      for (const d of GM_DRUMS) {
        const w = d.words[r];
        if (!w || String(d.key) in out) continue;
        const hit = named.find((p) => w.test(p.name) && (!fresh || !taken.has(p.key)));
        if (!hit) continue;
        out[String(d.key)] = hit.key;
        taken.add(hit.key);
      }
  return out;
}
