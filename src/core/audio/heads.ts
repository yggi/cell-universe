/**
 * A recording's head (decision 121): the first second of what a recipe sounds like, played the moment it is asked for
 * while the whole is made behind it, the whole taking over where the head ends, sample for sample the same sound.
 * Made from the recording's channels already read, rendered only as far as the head reaches, where the recipe allows:
 * its trim, channels, envelope, fade in, gain and a resample all work from the start; a normalise (the whole one's
 * peak), a reverse (the head is the end), an effect (cells' render) and a fade out begun inside the head do not, and
 * their head is the whole one's first second, kept in the library's hidden `.heads/`. A sound no longer than its head
 * is its own whole.
 */

import { recipeKey, type Recipe } from '../format/library';
import { applyRecipe, applyRecipeChannels } from './render';
import { FILTER, resample } from './resample';

/** How long a head is, s: longer than a whole take of minutes takes to render and decode on a tablet. */
export const HEAD_SECONDS = 1;
/** How far past the head its render reaches, s, so the resampler's window at its end sees what the whole one's does. */
const MARGIN = 0.05;

/**
 * The recipe a head is rendered by for a recording of `frames` at `rate`: the recipe cut a little past the head, its fade
 * out (beyond it) let go; the recipe itself when it is no longer than its head; none when the head cannot be had
 * without the whole.
 */
export function headRecipe(recipe: Recipe, frames: number, rate: number): Recipe | undefined {
  if (recipe.normalise || recipe.reverse || recipe.effect) return undefined;
  const start = recipe.start ?? 0;
  const end = Math.min(recipe.end ?? frames, frames);
  const cut = start + Math.ceil(rate * (HEAD_SECONDS + MARGIN));
  if (cut >= end) return recipe;
  if (recipe.fadeOut && end - recipe.fadeOut < cut) return undefined;
  const { fadeOut: _o, fadeOutCurve: _c, ...rest } = recipe;
  return { ...rest, end: cut };
}

/** A head: its channels at the rate it plays at, and whether it is the whole sound. */
export interface Head {
  readonly channels: readonly Float32Array[];
  readonly rate: number;
  readonly whole: boolean;
}

/**
 * The head of a recipe over a recording's channels at `fileRate`, played at `rate`: as a rendition makes it (mono), or
 * each channel the recipe plays as a bounce does (`perChannel`); none when the recipe needs the whole (`headRecipe`).
 */
export function headOf(source: readonly Float32Array[], fileRate: number, recipe: Recipe, rate: number, perChannel: boolean): Head | { readonly problem: string } | undefined {
  const frames = source[0]?.length ?? 0;
  const r = headRecipe(recipe, frames, fileRate);
  if (!r) return undefined;
  const whole = r === recipe;
  // only as far as the head reaches is read: the recording's time kept, so its envelope lies where it did
  const reach = Math.min(frames, r.end ?? frames);
  const near = source.map((c) => c.subarray(0, reach));
  const shaped = perChannel ? applyRecipeChannels(near, r) : applyRecipe(near, r);
  if ('problem' in shaped) return shaped;
  const n = Math.round(HEAD_SECONDS * rate);
  const k = r.gain ? 10 ** (r.gain / 20) : 1;
  const channels = (Array.isArray(shaped) ? shaped : [shaped as Float32Array]).map((c) => {
    const out = resample(c, fileRate, rate, FILTER);
    const cut = whole ? out : out.slice(0, n);
    if (k !== 1) for (let i = 0; i < cut.length; i++) cut[i]! *= k;
    return cut;
  });
  return { channels, rate, whole };
}

/** A short, stable name for a recipe as heard at a rate, by its channels' treatment: FNV-1a, 64 bits as hex. */
function fnv(text: string): string {
  let a = 0x811c9dc5;
  let b = 0xcbf29ce4;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x01000193 ^ 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** Where a recording's head is kept: by its file's hash and its recipe as heard at a rate, mono or per channel. */
export const headPath = (hash: string, recipe: Recipe, rate: number, perChannel: boolean): string =>
  `.heads/${hash.replace(/^sha256:/, '')}/${fnv(`${rate}|${perChannel ? 'c' : 'm'}|${recipeKey(recipe)}`)}.wav`;

/** What `.heads/` keeps: each head's size, bytes, and when it was last kept or played (ms since the epoch). */
export type HeadIndex = Readonly<Record<string, { readonly size: number; readonly at: number }>>;

/** How much `.heads/` holds at most, bytes: about 340 stereo heads at 48 kHz, more of mono ones. */
export const HEADS_BUDGET = 64 * 1024 * 1024;

/** The heads let go to bring what is kept within `budget`, least recently played first. */
export function headsOverBudget(index: HeadIndex, budget = HEADS_BUDGET): string[] {
  let total = Object.values(index).reduce((t, e) => t + e.size, 0);
  const out: string[] = [];
  for (const [path, e] of Object.entries(index).sort(([, a], [, b]) => a.at - b.at)) {
    if (total <= budget) break;
    out.push(path);
    total -= e.size;
  }
  return out;
}
