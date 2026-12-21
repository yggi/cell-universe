// An instrument's or a processor's page heard on its ministage, kept on the page (decision 190 step 4, format 11): what
// it is heard over, what accompanies it, its knobs as turned, its level; read back as the page opens.
//   audition:
//     over: "[[scores/seed/bassline]]"
//     with: { voice: "cells:instruments/seed/drum-kit", score: "[[scores/seed/drums-breakbeat]]" }
//     along: true
//     knobs: { cutoff: 0.6 }
//     level: 0.8
import { linkedPage, linkTo } from './library';
import type { YamlValue } from './yaml';

export interface Audition {
  /** The score it is heard over (an instrument's) or runs over (a processor's), by page name. */
  readonly over?: string;
  /** Its accompaniment: the voice it plays on (a target's id) and the score it plays, by page name. */
  readonly with?: { readonly voice: string; readonly score?: string };
  /** Played along: the accompaniment alone heard, the lead left to the hands. */
  readonly along?: true;
  /** Its knobs as turned, by name. */
  readonly knobs?: Readonly<Record<string, number>>;
  /** Its level on the front panel, 0 to 1; absent at 1. */
  readonly level?: number;
}

const pageOf = (v: unknown): string | undefined => (typeof v === 'string' && v ? (linkedPage(v) ?? v) : undefined);
const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A page's audition as its frontmatter keeps it; undefined where it keeps none, or nothing of it can be read. */
export function auditionOf(meta: Readonly<Record<string, unknown>>): Audition | undefined {
  const a = meta.audition;
  if (!isMap(a)) return undefined;
  const over = pageOf(a.over);
  const w = isMap(a.with) && typeof a.with.voice === 'string' && a.with.voice ? a.with : undefined;
  const score = w ? pageOf(w.score) : undefined;
  const knobs = isMap(a.knobs) ? Object.entries(a.knobs).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1])) : [];
  const level = typeof a.level === 'number' && Number.isFinite(a.level) ? Math.max(0, Math.min(1, a.level)) : undefined;
  const out: Audition = {
    ...(over ? { over } : {}),
    ...(w ? { with: { voice: w.voice as string, ...(score ? { score } : {}) } } : {}),
    ...(a.along === true ? { along: true as const } : {}),
    ...(knobs.length ? { knobs: Object.fromEntries(knobs) } : {}),
    ...(level !== undefined && level !== 1 ? { level } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

/** An audition as the page's `audition:` key writes it, its pages as links; undefined where it holds nothing. */
export function auditionYaml(a: Audition | undefined): YamlValue | undefined {
  if (!a) return undefined;
  const knobs = Object.entries(a.knobs ?? {})
    .sort(([x], [y]) => x.localeCompare(y))
    .map(([k, v]) => [k, Math.round(v * 1000) / 1000] as const);
  const out: { [key: string]: YamlValue } = {
    ...(a.over ? { over: linkTo(a.over) } : {}),
    ...(a.with ? { with: { voice: a.with.voice, ...(a.with.score ? { score: linkTo(a.with.score) } : {}) } } : {}),
    ...(a.along ? { along: true } : {}),
    ...(knobs.length ? { knobs: Object.fromEntries(knobs) } : {}),
    ...(a.level !== undefined && a.level !== 1 ? { level: Math.round(a.level * 1000) / 1000 } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

/** Whether two auditions keep the same (as written: knobs and level to a thousandth). */
export const sameAudition = (a: Audition | undefined, b: Audition | undefined): boolean => JSON.stringify(auditionYaml(a) ?? null) === JSON.stringify(auditionYaml(b) ?? null);
