// A recording's recipe with an effect made into sound (decision 075): the edits before it applied at the recording's
// own rate, kept as 32-bit float, played once through the effect by cells in its worker, the tail's silence cut; what
// comes back is a recording to which the rest of the recipe (normalise, gain) and any rate or depth are then applied.
import {
  EFFECT_SOUND,
  EFFECT_TAIL,
  bounced,
  decodeWav,
  effectPiece,
  effectTrimmed,
  encodeWavFloat32,
  partedRecipe,
  readWavInfo,
  render,
  type ChannelsOut,
  type Depth,
  type Recipe,
  type Rendition,
  type Target,
} from '../core';
import { effectOf } from './cells/client';

/** The source through its recipe's edits and effect at its own rate, 32-bit float, its channels kept (decision 086); the recipe left to apply after. */
export async function throughEffect(source: Uint8Array, recipe: Recipe): Promise<{ readonly wav: Uint8Array; readonly rest: Recipe } | { readonly problem: string }> {
  const { before, effect, after } = partedRecipe(recipe);
  if (!effect) return { wav: source, rest: recipe };
  const info = readWavInfo(source);
  if ('problem' in info) return info;
  const pre = bounced(source, before, info.rate, 'float32');
  if ('problem' in pre) return pre;
  const r = await effectOf(effectPiece(effect), { [EFFECT_SOUND]: pre.wav }, info.rate, pre.frames / info.rate, EFFECT_TAIL);
  const decoded = decodeWav(r.wav);
  if ('problem' in decoded) return decoded;
  return { wav: encodeWavFloat32(effectTrimmed(decoded.channels, pre.frames, info.channels), decoded.rate), rest: after };
}

/**
 * A bounce of a recipe with or without an effect: `bounced`, the effect rendered by cells first where there is one; its
 * channels kept unless `out` folds them into one or takes one side (decision 086).
 */
export async function bouncedThrough(source: Uint8Array, recipe: Recipe, rate: number, depth: Depth, out?: ChannelsOut): Promise<Rendition | { readonly problem: string }> {
  const t = await throughEffect(source, recipe);
  return 'problem' in t ? t : bounced(t.wav, t.rest, rate, depth, out);
}

/** A rendition of a recipe with or without an effect: `render`, the effect rendered by cells first where there is one. */
export async function renderedThrough(source: Uint8Array, recipe: Recipe, target: Target): Promise<Rendition | { readonly problem: string }> {
  const t = await throughEffect(source, recipe);
  return 'problem' in t ? t : render(t.wav, t.rest, target);
}
