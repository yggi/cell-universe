/**
 * A play's mix as it plays (decision 184, #350 step 6): each part's strip, found by the part's name in the mix, laid on
 * its voices as a level, a pan and whether it is heard; a part with no strip plays as it is. Pure.
 */
import type { Strip } from '../format/play';
import { groupsAround, mixGroupsOf, withMix } from './mix-groups';
import type { Performance } from './performance';

/** A part's name in the mix: its own where the play gives one, else its `track:channel`. */
export const stripName = (p: Performance, part: string): string => p.names?.[part] ?? part;

/** A part's strip, where the play's mix has one. */
export const stripOf = (p: Performance, part: string): Strip | undefined => p.mix?.strips.find((s) => s.part === stripName(p, part));

/** Whether a strip leaves its part as played: level 1, the middle, heard. */
const plain = (s: Strip): boolean => (s.level ?? 1) === 1 && (s.pan ?? 0) === 0 && !s.mute && !s.solo && !s.sends;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Whether any strip of the mix, a group's too, is soloed: what isn't is quiet then. */
export const anySoloed = (p: Performance): boolean => !!p.mix?.strips.some((s) => s.solo) || mixGroupsOf(p).some((g) => g.solo);

/** Whether a part or a group is silent, by its name in the mix: muted, or in a group that is, or another soloed and neither it nor one around it. */
export function silentIn(p: Performance, name: string): boolean {
  const own = p.mix?.strips.find((s) => s.part === name) ?? mixGroupsOf(p).find((g) => g.name === name);
  const all = [...(own ? [own] : []), ...groupsAround(mixGroupsOf(p), name)];
  return all.some((s) => s.mute) || (anySoloed(p) && !all.some((s) => s.solo));
}

/**
 * The performance as its mix has it heard: each voice's level and pan from its part's strip, and muted where its part is
 * (`silentIn`). Its voices stay in their places, so a voice is found by its index still. A group's level and pan come
 * after its processors, where its sound passes through it; they are laid on the voices themselves where it doesn't: this
 * browser's own, and every one with `whole` (a performance rendered, its processors of audio not in it).
 */
export function mixed(p: Performance, whole = false): Performance {
  const groups = mixGroupsOf(p);
  if (!p.mix?.strips.length && !groups.length) return p;
  return {
    ...p,
    voicings: p.voicings.map((v) => {
      const name = stripName(p, v.part);
      const s = stripOf(p, v.part);
      const muted = silentIn(p, name);
      const on = whole || v.to === 'browser' ? groupsAround(groups, name) : [];
      const level = on.reduce((x, g) => x * (g.level ?? 1), s?.level ?? 1);
      const pan = on.reduce((x, g) => x + (g.pan ?? 0), s?.pan ?? 0);
      return { ...v, ...(level !== 1 ? { level: clamp(level, 0, 1) } : {}), ...(pan ? { pan: clamp(pan, -1, 1) } : {}), ...(muted ? { muted } : {}) };
    }),
  };
}

/** The performance with a part's strip changed; a strip back to as played is taken out, and a mix with nothing left with it. */
export function withStrip(p: Performance, part: string, change: Partial<Omit<Strip, 'part'>>): Performance {
  const name = stripName(p, part);
  const was = stripOf(p, part) ?? { part: name };
  const next: Strip = { ...was, ...change, part: name };
  const level = Math.round(clamp(next.level ?? 1, 0, 1) * 1000) / 1000;
  const pan = Math.round(clamp(next.pan ?? 0, -1, 1) * 1000) / 1000;
  const sends = Object.entries(next.sends ?? {}).filter(([, x]) => x > 0);
  const tidy: Strip = {
    part: name,
    ...(level !== 1 ? { level } : {}),
    ...(pan ? { pan } : {}),
    ...(next.mute ? { mute: true } : {}),
    ...(next.solo ? { solo: true } : {}),
    ...(sends.length ? { sends: Object.fromEntries(sends) } : {}),
  };
  const strips = [...(p.mix?.strips ?? []).filter((s) => s.part !== name), ...(plain(tidy) ? [] : [tidy])];
  return withMix(p, { strips });
}
