/**
 * A recipe's effect (decision 075): the edited sound played once by one cells voice whose parameters are the effect's,
 * rendered by cells at the sound's own rate with a tail for what rings after it, the tail's silence cut. What each
 * parameter does is cells' (its voice parameters); this writes the line and trims what comes back. Pure.
 */
import { EFFECTS, type Effect, type Recipe } from '../format/library';

/** What still rings after the sound (s), at most: a long room's or a delay's feedback. */
export const EFFECT_TAIL = 4;

/** The name the sound goes by in the piece, as `sound(…)` names it. */
export const EFFECT_SOUND = 'edit';

/** An effect with its parameters each in range and in a fixed order, none left when empty. */
export function effectClamped(e: Effect | undefined): Effect | undefined {
  if (!e) return undefined;
  const out: Record<string, number> = {};
  for (const p of EFFECTS) {
    const v = e[p.key];
    if (typeof v === 'number' && Number.isFinite(v)) out[p.key] = Math.min(p.max, Math.max(p.min, v));
  }
  return Object.keys(out).length ? out : undefined;
}

/** The piece that plays the sound once through the effect: one voice, its parameters the effect's, the voice the whole mix. */
export function effectPiece(e: Effect, sound = EFFECT_SOUND): string {
  const params = Object.entries(effectClamped(e) ?? {})
    .map(([k, v]) => `${k}=${+v.toFixed(4)}`)
    .join(' ');
  return `&rec s=sound(${sound}) oneshot=1${params ? ` ${params}` : ''}\n&out map=sample [&rec]\n`;
}

/** Samples at the end below this (about −80 dB) are the tail's silence. */
const SILENT = 1e-4;

/**
 * A render's channels as the sound's were (decision 086): a stereo sound's two kept, a mono one's folded back into one
 * (cells places a mono sound in the middle of its pair); the tail's silence, where every channel is silent, cut, never
 * shorter than `least` frames.
 */
export function effectTrimmed(channels: readonly Float32Array[], least: number, count = 1): Float32Array[] {
  const n = channels[0]?.length ?? 0;
  let out: Float32Array[];
  if (count >= 2 && channels.length >= 2) out = channels.slice(0, count).map((c) => c);
  else {
    const mono = new Float32Array(n);
    for (const c of channels) for (let i = 0; i < n; i++) mono[i]! += c[i]! / channels.length;
    out = [mono];
  }
  let end = n;
  while (end > least && out.every((c) => Math.abs(c[end - 1]!) < SILENT)) end--;
  return out.map((c) => c.slice(0, end));
}

/**
 * A recipe parted where its effect goes: the edits before it (trim, reverse, fades), the effect, and those after it
 * (normalise and gain, the level of what comes out); none of the effect when it has none.
 */
export function partedRecipe(recipe: Recipe): { readonly before: Recipe; readonly effect?: Effect; readonly after: Recipe } {
  const { effect, normalise, gain, ...before } = recipe;
  const e = effectClamped(effect);
  return { before, ...(e ? { effect: e } : {}), after: { ...(normalise ? { normalise } : {}), ...(gain ? { gain } : {}) } };
}
