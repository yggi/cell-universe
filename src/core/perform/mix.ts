/**
 * A play's mix as it plays (decision 184, #350 step 6): each part's strip, found by the part's name in the mix, laid on
 * its voices as a level, a pan and whether it is heard; a part with no strip plays as it is. Pure.
 */
import type { Strip } from '../format/play';
import type { Performance } from './performance';

/** A part's name in the mix: its own where the play gives one, else its `track:channel`. */
export const stripName = (p: Performance, part: string): string => p.names?.[part] ?? part;

/** A part's strip, where the play's mix has one. */
export const stripOf = (p: Performance, part: string): Strip | undefined => p.mix?.strips.find((s) => s.part === stripName(p, part));

/** Whether a strip leaves its part as played: level 1, the middle, heard. */
const plain = (s: Strip): boolean => (s.level ?? 1) === 1 && (s.pan ?? 0) === 0 && !s.mute && !s.solo;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The performance as its mix has it heard: each voice's level and pan from its part's strip, and muted where its part is,
 * or where another part is soloed and its own isn't. Its voices stay in their places, so a voice is found by its index still.
 */
export function mixed(p: Performance): Performance {
  const strips = p.mix?.strips ?? [];
  if (!strips.length) return p;
  const soloed = strips.some((s) => s.solo);
  return {
    ...p,
    voicings: p.voicings.map((v) => {
      const s = stripOf(p, v.part);
      const muted = !!s?.mute || (soloed && !s?.solo);
      const level = s?.level ?? 1;
      const pan = s?.pan ?? 0;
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
  const tidy: Strip = {
    part: name,
    ...(level !== 1 ? { level } : {}),
    ...(pan ? { pan } : {}),
    ...(next.mute ? { mute: true } : {}),
    ...(next.solo ? { solo: true } : {}),
  };
  const strips = [...(p.mix?.strips ?? []).filter((s) => s.part !== name), ...(plain(tidy) ? [] : [tidy])];
  const main = p.mix?.main ?? [];
  const { mix: _, ...rest } = p;
  return strips.length || main.length ? { ...rest, mix: { strips, main } } : rest;
}
