/**
 * A device described by hand (decision 213): its page made without a port seen, and the four lists its page says it in
 * (`said.ts`), changed an entry at a time. An entry is changed where it stands in its list: every other, one no reader
 * takes among them, stays as it was written. Pure: a page's text comes in, its next text goes out.
 */
import type { DevicePage } from '../format/library';
import { freeName, slug, type LibraryFile } from '../format/names';
import { readPage, writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { withKey } from '../library/pages';
import { learnedControls, nameId } from '../midi/controls';
import { saidOf } from './said';

export const SAID_KEYS = ['jacks', 'parts', 'programs', 'controls'] as const;
export type SaidKey = (typeof SAID_KEYS)[number];
export type SaidEntry = { readonly [key: string]: YamlValue | undefined };
type Meta = { readonly [key: string]: YamlValue };
type Edited = { readonly text: string } | { readonly problem: string };

/** An entry of a list as the page writes it: where it stands, whether it is read, and why it isn't. */
export interface SaidRow {
  readonly at: number;
  readonly entry: SaidEntry;
  readonly read: boolean;
}

const listOf = (meta: Meta, key: SaidKey): readonly YamlValue[] => (Array.isArray(meta[key]) ? (meta[key] as readonly YamlValue[]) : []);
const isMap = (v: YamlValue | undefined): v is Meta => typeof v === 'object' && v !== null && !Array.isArray(v);
const calledBy = (key: SaidKey) => (key === 'jacks' ? 'label' : 'name');
const count = (key: SaidKey, list: readonly YamlValue[]): number => saidOf({ [key]: list })[key].length;
/** An entry with nothing left unsaid in it. */
const whole = (e: SaidEntry): Meta => Object.fromEntries(Object.entries(e).filter((x): x is [string, YamlValue] => x[1] !== undefined));
/** The id an entry goes by: its own, else its name's. */
const idOf = (key: SaidKey, e: SaidEntry): string => (typeof e.id === 'string' && e.id ? e.id : nameId(String(e[calledBy(key)] ?? '')));

/** A list's entries, in the page's order; of `controls`, one named in the MIDI log by its channel alone is left to the log's. */
export function saidRows(meta: Meta, key: SaidKey): SaidRow[] {
  const list = listOf(meta, key);
  return list.flatMap((v, at): SaidRow[] => {
    if (!isMap(v)) return [];
    // (of two alike the first stands, so the second is not read)
    const read = count(key, [v]) === 1 && count(key, list.slice(0, at + 1)) > count(key, list.slice(0, at));
    return !read && key === 'controls' && learnedControls({ ...meta, controls: [v] }).length ? [] : [{ at, entry: v, read }];
  });
}

/** Why an entry can't stand in its list, in words, or null where it can: `at` the one it takes the place of. */
export function entryProblem(meta: Meta, key: SaidKey, entry: SaidEntry, at?: number): string | null {
  const e = whole(entry);
  const name = e[calledBy(key)];
  if (typeof name !== 'string' || !name.trim()) return 'Give it a name';
  if ((key === 'jacks' || key === 'parts') && !idOf(key, e)) return 'A name has a letter or a digit in it';
  const in_ = (n: 'channel' | 'program' | 'bank' | 'cc' | 'min' | 'max', lo: number, hi: number, called: string, needed = false) => {
    const v = e[n];
    if (v === undefined) return needed ? `Say its ${called}, ${lo} to ${hi}` : null;
    return typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? null : `A ${called} is ${lo} to ${hi}`;
  };
  const values = Array.isArray(e.values) ? e.values.filter(isMap) : [];
  const problem =
    in_('channel', 1, 16, 'channel') ??
    (key === 'programs' ? (in_('program', 1, 128, 'program', true) ?? in_('bank', 0, 127, 'bank')) : null) ??
    (key === 'controls' && e.nrpn === undefined ? in_('cc', 0, 127, 'CC', true) : null) ??
    in_('min', 0, 127, 'lowest value') ??
    in_('max', 0, 127, 'highest value') ??
    (typeof e.min === 'number' && typeof e.max === 'number' && e.min >= e.max ? 'Its lowest value is under its highest' : null) ??
    (isMap(e.reads) && e.reads.from === e.reads.to ? 'What its ends read as differ' : null) ??
    valuesProblem(values);
  if (problem) return problem;
  if (count(key, [e]) !== 1) return key === 'jacks' ? 'Say what it carries, in or out' : 'It can’t be read as it stands';
  const others = listOf(meta, key).filter((_, i) => i !== at);
  if (count(key, [...others, e]) !== count(key, others) + 1)
    return key === 'programs' ? 'That program has a name already' : key === 'controls' ? 'That control has a name already, for the same program' : 'One goes by that name already';
  return null;
}

function valuesProblem(values: readonly Meta[]): string | null {
  const spans = values.map((v) => ({ name: v.name, from: v.from as number, to: (v.to ?? v.from) as number })).sort((a, b) => a.from - b.from);
  for (const [i, s] of spans.entries()) {
    if (typeof s.name !== 'string' || !s.name.trim()) return 'Name each of its values';
    if (![s.from, s.to].every((n) => Number.isInteger(n) && n >= 0 && n <= 127)) return `${s.name} is between 0 and 127`;
    if (s.to < s.from) return `${s.name} ends before it begins`;
    if (i && s.from <= spans[i - 1]!.to) return `${s.name} begins inside ${String(spans[i - 1]!.name)}`;
  }
  return null;
}

/** What an entry was as it was looked at, so one changed under the person's hands meanwhile is not written over. */
const same = (a: YamlValue | undefined, b: SaidEntry): boolean => JSON.stringify(a) === JSON.stringify(b);

function edited(text: string, key: SaidKey, change: (list: readonly YamlValue[], meta: Meta) => readonly YamlValue[] | { readonly problem: string }): Edited {
  const page = readPage(text);
  if ('problems' in page) return { problem: `its frontmatter can't be read: ${page.problems[0]!.message}` };
  const next = change(listOf(page.frontmatter, key), page.frontmatter);
  return 'problem' in next ? (next as { readonly problem: string }) : withKey(text, key, next.length ? (next as YamlValue) : undefined);
}

/**
 * A page with an entry added to a list, or in the place of the one that `was` there. One renamed keeps the id it went by,
 * so what is said of it elsewhere (a cable at its jack, a program on its channel) stays its.
 */
export function withEntry(text: string, key: SaidKey, entry: SaidEntry, was?: SaidRow): Edited {
  return edited(text, key, (list, meta) => {
    if (was && !same(list[was.at], was.entry)) return { problem: 'it changed meanwhile: look again' };
    const renamed = was?.read && (key === 'jacks' || key === 'parts') && idOf(key, was.entry) !== idOf(key, entry);
    const next = whole(renamed ? { id: idOf(key, was.entry), ...entry } : entry);
    const problem = entryProblem(meta, key, next, was?.at);
    if (problem) return { problem: problem.replace(/^./, (c) => c.toLowerCase()) };
    return was ? list.map((v, i) => (i === was.at ? next : v)) : [...list, next];
  });
}

/** What goes with a channel taken out: the programs and the controls named on it, by how many. */
export const goesWith = (meta: Meta, part: SaidRow): { readonly programs: number; readonly controls: number } => {
  const on = (key: 'programs' | 'controls') => listOf(meta, key).filter((v) => isMap(v) && v.part === idOf('parts', part.entry)).length;
  return { programs: on('programs'), controls: on('controls') };
};

/** A page with an entry taken out of a list; a channel the page adds, with what is named on it (`goesWith`). */
export function withoutEntry(text: string, key: SaidKey, was: SaidRow, withIt = false): Edited {
  const out = edited(text, key, (list) => (same(list[was.at], was.entry) ? list.filter((_, i) => i !== was.at) : { problem: 'it changed meanwhile: look again' }));
  if ('problem' in out || key !== 'parts' || !withIt) return out;
  const id = idOf('parts', was.entry);
  return (['programs', 'controls'] as const).reduce<Edited>((t, k) => ('problem' in t ? t : edited(t.text, k, (list) => list.filter((v) => !(isMap(v) && v.part === id)))), out);
}

/** What the person says of a device as they add it by hand. */
export interface HandDevice {
  readonly title: string;
  /** The MIDI port here it is reached by, where it is. */
  readonly port?: string;
  readonly jacks: readonly SaidEntry[];
  readonly parts: readonly SaidEntry[];
  /** What another device's page it starts from names: its programs and its controls, as written there. */
  readonly more?: { readonly [key: string]: YamlValue };
}

/** A page for a device added by hand: plain MIDI under the names given. */
export function describedPage(d: HandDevice, taken: (name: string) => boolean, added: string): LibraryFile {
  const name = freeName(`devices/${slug(d.title, 'device')}`, taken);
  return {
    path: `${name}.md`,
    data: writePage({
      frontmatter: {
        kind: 'device',
        title: d.title.trim(),
        tags: ['midi-device'],
        added,
        driver: 'midi-device',
        ...(d.port ? { port: d.port } : {}),
        ...(d.jacks.length ? { jacks: d.jacks.map(whole) } : {}),
        ...(d.parts.length ? { parts: d.parts.map(whole) } : {}),
        ...(d.more?.programs ? { programs: d.more.programs } : {}),
        ...(d.more?.controls ? { controls: d.more.controls } : {}),
      },
      body: 'A MIDI device described by hand.\n',
    }),
  };
}

/** What a page's lists hold together, for a line that says so. */
export const saysHow = (page: Pick<DevicePage, 'meta'>): Record<SaidKey, number> => {
  const s = saidOf(page.meta);
  return { jacks: s.jacks.length, parts: s.parts.length, programs: s.programs.length, controls: s.controls.length };
};
