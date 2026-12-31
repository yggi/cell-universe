// An instrument's or a processor's page heard on its ministage, kept on the page (decision 190 step 4, format 11): what
// it is heard over, what accompanies it, its knobs as turned, its level; read back as the page opens.
//   audition:
//     over: "[[scores/seed/bassline]]"
//     with: { voice: "cells:instruments/seed/drum-kit", score: "[[scores/seed/drums-breakbeat]]" }
//     along: true
//     knobs: { cutoff: 0.6 }
//     level: 0.8
// From version 16 a page of its own below it, a layer (decision 210): `instruments/saw-bass/audition`, its knobs values set
// at the instrument's addresses.
//   kind: layer
//   over: "[[scores/seed/bassline]]"
//   level: 0.8
//   set:
//     "[[instruments/saw-bass]].cutoff": 0.6
import { valueAddress, valueAddressOf } from './layer';
import { linkedPage, linkTo, type LayerPage, type LibraryPage } from './library';
import { readPage, writePage } from './page';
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

/** The last part of an audition's page's name, below the page it auditions. */
const BELOW = '/audition';

/** The page an instrument's or a processor's audition is kept on, below it (version 16). */
export const auditionName = (subject: string): string => `${subject}${BELOW}`;

/** Whether a page is an audition's, and of which page: a layer that stands below it as `audition`. */
export const auditionedBy = (page: LibraryPage): string | undefined => (page.kind === 'layer' && page.name.endsWith(BELOW) ? page.name.slice(0, -BELOW.length) : undefined);

type PageOf = (name: string) => LibraryPage | undefined;

/** The audition's page below a page, where it has one. */
export function auditionPageOf(subject: string, pageOf: PageOf): LayerPage | undefined {
  const p = pageOf(auditionName(subject));
  return p?.kind === 'layer' ? p : undefined;
}

/** What a page keeps as its audition, in either way it is written: its page's below it, else its own `audition:` key. */
export function auditionFor(page: LibraryPage, pageOf: PageOf): Audition | undefined {
  const kept = auditionPageOf(page.name, pageOf);
  if (!kept) return auditionOf(page.meta);
  const knobs = Object.fromEntries(kept.set.filter((s) => s.page === page.name).map((s) => [s.at, s.value]));
  return auditionOf({ audition: { ...kept.meta, knobs } });
}

/**
 * An audition as its page's text: its keys over what the page (`was`) says besides, as its title, its words, and the
 * values it sets on other pages; undefined where nothing but its title would be left.
 */
export function auditionText(subject: { readonly name: string; readonly title: string }, a: Audition | undefined, was?: string): string | undefined {
  const read = was === undefined ? undefined : readPage(was);
  const page = read && !('problems' in read) ? read : undefined;
  const { knobs, ...own } = (auditionYaml(a) ?? {}) as { [key: string]: YamlValue };
  const { over: _o, with: _w, along: _a, level: _l, set: old, kind: _k, title, ...rest } = page?.frontmatter ?? {};
  const others = Object.entries((old ?? {}) as { [key: string]: YamlValue }).filter(([key]) => valueAddressOf(key)?.page !== subject.name);
  const set = {
    ...Object.fromEntries(others),
    ...Object.fromEntries(Object.entries((knobs ?? {}) as { [key: string]: YamlValue }).map(([k, v]) => [valueAddress(subject.name, k), v])),
  };
  if (!Object.keys(own).length && !Object.keys(set).length && !Object.keys(rest).length && !page?.body.trim()) return undefined;
  const frontmatter = { kind: 'layer', title: title ?? `Audition of ${subject.title}`, ...rest, ...own, ...(Object.keys(set).length ? { set } : {}) };
  return writePage({ frontmatter, body: page?.body ?? '', fenced: true });
}

/**
 * A library's auditions written as pages of their own, a part of version 16 (decision 210): each `audition:` key taken
 * off its page and written below it. A page that stands there already is what is heard, and stays; one that is no layer
 * keeps its place, and the key its own. The files to write.
 */
export function auditionsAsPages(texts: Readonly<Record<string, string>>): { path: string; data: string }[] {
  return Object.entries(texts).flatMap(([path, text]) => {
    const page = readPage(text);
    if ('problems' in page || page.frontmatter.audition === undefined) return [];
    const { audition: _, ...frontmatter } = page.frontmatter;
    const name = path.replace(/\.md$/, '');
    const there = `${auditionName(name)}.md`;
    const own = { path, data: writePage({ ...page, frontmatter }) };
    if (texts[there] !== undefined) {
      const at = readPage(texts[there]);
      return !('problems' in at) && at.frontmatter.kind === 'layer' ? [own] : [];
    }
    const title = typeof frontmatter.title === 'string' ? frontmatter.title : name.slice(name.lastIndexOf('/') + 1);
    const data = auditionText({ name, title }, auditionOf(page.frontmatter));
    return data === undefined ? [own] : [own, { path: there, data }];
  });
}
