/**
 * Effects a play's parts share by sends (decision 197): an effect stands once in the mix, by its name, and each part's
 * strip says how much of it goes there, tapped after the strip; what the effect plays comes back into the mixer beside the
 * parts. An effect is one while it has a processor. Pure.
 */
import { CHAIN_NAME_MOST, EFFECTS_MOST, type MixEffect, type FeatureValues, type Strip } from '../format/play';
import { withMix } from './mix-groups';
import { stripName, withStrip } from './mix';
import type { Performance } from './performance';

export const mixEffectsOf = (p: Performance): readonly MixEffect[] => p.mix?.effects ?? [];

/** What a part sends, by its name in the mix: each effect it sends to and how much, over 0. */
export function sendsOf(p: Performance, name: string): { readonly effect: string; readonly amount: number }[] {
  const sends = p.mix?.strips.find((s) => s.part === name)?.sends ?? {};
  return mixEffectsOf(p).flatMap((e) => ((sends[e.name] ?? 0) > 0 ? [{ effect: e.name, amount: sends[e.name]! }] : []));
}

/** How much of a part, by its id in the score or its name in the mix, goes to an effect: 0 to 1, 0 none. */
export function withSend(p: Performance, part: string, effect: string, amount: number): Performance {
  if (!mixEffectsOf(p).some((e) => e.name === effect)) return p;
  const was = p.mix?.strips.find((s) => s.part === stripName(p, part))?.sends ?? {};
  return withStrip(p, part, { sends: { ...was, [effect]: amount } });
}

/** A page's name as an effect is first called: `processors/seed/tape-echo`, `Tape echo`. */
function nameOf(page: string): string {
  const words = (page.split('/').at(-1) ?? page).replace(/[-_]+/g, ' ').trim();
  return (words.charAt(0).toUpperCase() + words.slice(1)).slice(0, CHAIN_NAME_MOST) || 'Effect';
}

/** A new effect of one processor, named by it; no part sends to it yet. As it was where there is no room. */
export function withEffect(p: Performance, feature: string, values?: FeatureValues): Performance {
  const all = mixEffectsOf(p);
  if (all.length >= EFFECTS_MOST) return p;
  const base = nameOf(feature);
  let name = base;
  for (let n = 2; all.some((e) => e.name === name); n++) name = `${base} ${n}`;
  return withMix(p, { effects: [...all, { name, audio: [feature], ...(values ? { audioValues: [values] } : {}) }] });
}

/** An effect taken away, and every part's send to it. */
export const withoutEffect = (p: Performance, name: string): Performance => withMix(p, { effects: mixEffectsOf(p).filter((e) => e.name !== name) });

/** An effect's processors set anew, their values kept where a feature stays, or as given; none left, it is taken away. */
export const withEffectAudio = (p: Performance, name: string, audio: readonly string[], values?: readonly (FeatureValues | undefined)[]): Performance =>
  withMix(p, {
    effects: mixEffectsOf(p).flatMap((e): MixEffect[] => {
      if (e.name !== name) return [e];
      const { audio: was, audioValues, ...rest } = e;
      const kept = values ?? audio.map((a) => audioValues?.[was.indexOf(a)]);
      return audio.length ? [{ ...rest, audio: [...audio], ...(kept.some((x) => x) ? { audioValues: [...kept] } : {}) }] : [];
    }),
  });

/** An effect's strip moved: what comes back of it into the mixer. */
export const withEffectStrip = (p: Performance, name: string, change: Partial<Pick<Strip, 'level' | 'pan' | 'mute'>>): Performance =>
  withMix(p, {
    effects: mixEffectsOf(p).map((e): MixEffect => {
      if (e.name !== name) return e;
      const { level = 1, pan = 0, mute, ...rest } = { ...e, ...change };
      const at = (x: number, lo: number) => Math.round(Math.max(lo, Math.min(1, x)) * 1000) / 1000;
      return { ...rest, ...(at(level, 0) !== 1 ? { level: at(level, 0) } : {}), ...(at(pan, -1) ? { pan: at(pan, -1) } : {}), ...(mute ? { mute } : {}) };
    }),
  });

/** An effect called otherwise, the parts' sends with it; as it was where the name is another's or none. */
export function renameEffect(p: Performance, from: string, to: string): Performance {
  const name = to.trim().slice(0, CHAIN_NAME_MOST);
  if (!name || name === from || mixEffectsOf(p).some((e) => e.name === name)) return p;
  return withMix(p, {
    effects: mixEffectsOf(p).map((e) => (e.name === from ? { ...e, name } : e)),
    strips: (p.mix?.strips ?? []).map((s) => (s.sends ? { ...s, sends: Object.fromEntries(Object.entries(s.sends).map(([k, v]) => [k === from ? name : k, v])) } : s)),
  });
}
