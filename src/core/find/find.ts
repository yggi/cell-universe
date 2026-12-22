// Finding what to pick (decision 191): words and a query typed in one field, over every candidate, in a scope. Words
// narrow as the palette's do (each must be found); a query in the library's own syntax (decision 035) after them
// (`bass where tags has "warm" order by title`) becomes chips, read by the library's one parser and tested by its one
// evaluator. What is found is counted by facet, ranked by how well it fits the scope (its role's words, tags shared with
// the part, recent use) and grouped: suggested first, then by kind. The index is built once per change of the
// candidates, never per keystroke: a keystroke over 5,000 candidates stays within the palette's 8 ms (cell-ui's decision 013).
import { type Condition, fieldOf, holdsWhere, parseQuery, type Query } from '../library/query';
import { CANDIDATE_KINDS, type Candidate, type CandidateKind, candidateKey } from './candidates';
import type { Use } from './recent';
import { placeKind, type Scope, type ScopeSlot } from './scope';

interface Entry {
  readonly c: Candidate;
  readonly key: string;
  readonly title: string;
  /** Its title, group, about, tags and kind's words, in lower case, one string. */
  readonly text: string;
  readonly tags: readonly string[];
  /** Its place among every title as a person reads them: ties broken by a number, not a collator, at each keystroke. */
  readonly order: number;
}

/** Candidates made ready to be found. */
export interface FindIndex {
  readonly entries: readonly Entry[];
}

const lower = (s: string) => s.toLocaleLowerCase();
/** Titles compared as a person reads them, numbers by value; one collator, made once (as query.ts's). */
const collate = new Intl.Collator(undefined, { numeric: true }).compare;
const KIND_WORDS = new Map(CANDIDATE_KINDS.map((k) => [k.kind, `${k.one} ${k.many}`]));

/** The candidates indexed, once for each change of them. */
export function indexOf(candidates: readonly Candidate[]): FindIndex {
  const order = new Map(
    candidates
      .map((c, i) => ({ t: c.title, i }))
      .sort((a, b) => collate(a.t, b.t))
      .map((x, k) => [x.i, k]),
  );
  return {
    entries: candidates.map((c, i) => {
      const tags = c.tags.map(lower);
      return {
        c,
        key: candidateKey(c),
        title: lower(c.title),
        text: lower([c.title, c.group ?? '', c.about ?? '', ...c.tags, KIND_WORDS.get(c.kind) ?? ''].join(' ')),
        tags,
        order: order.get(i)!,
      };
    }),
  };
}

export type FacetName = 'kind' | 'fits' | 'source' | 'tag';

/** What is asked: the field's text, and the facets ticked (each a chip, any of its values). */
export interface Ask {
  readonly text: string;
  readonly facets?: Partial<Readonly<Record<FacetName, readonly string[]>>>;
}

/** A chip the field shows: a query's condition, its kind, or a facet ticked. */
export interface Chip {
  readonly text: string;
  readonly facet?: FacetName;
  readonly value?: string;
  readonly condition?: Condition;
}

export interface FoundRow {
  readonly c: Candidate;
  readonly key: string;
  /** How well it answers the words and fits: higher first. */
  readonly score: number;
  /** How well it fits its best place, by words, tags and use: 0 none said. */
  readonly fit: number;
  /** Where it may go, its best first. */
  readonly places: readonly ScopeSlot[];
}

export interface FacetCount {
  readonly value: string;
  readonly label: string;
  readonly count: number;
}

export interface Group {
  /** `suggested`, or a kind. */
  readonly id: 'suggested' | CandidateKind;
  readonly label: string;
  readonly rows: readonly FoundRow[];
  /** Rows beyond those shown. */
  readonly more: number;
}

export interface FindResult {
  readonly words: readonly string[];
  readonly chips: readonly Chip[];
  /** What is wrong with the query typed; its words still found. */
  readonly problem?: string;
  /** Everything found, best first. */
  readonly rows: readonly FoundRow[];
  /** Counted over what the words and query find, before facets narrow it: a facet with nothing shows 0, greyed. */
  readonly facets: Readonly<Record<FacetName, readonly FacetCount[]>>;
  readonly groups: readonly Group[];
}

const KIND_OF_WORD = new Map<string, CandidateKind>(
  CANDIDATE_KINDS.flatMap((k) => [
    [k.many, k.kind],
    [k.one, k.kind],
    ...k.many
      .split(' ')
      .slice(-1)
      .map((w) => [w, k.kind] as [string, CandidateKind]),
  ]),
);
// (`instruments` for voices, as the app says them too)
KIND_OF_WORD.set('instruments', 'voice').set('instrument', 'voice').set('processors', 'events');

/** The field's text read: its words, and a query after them (`where`, `order by`, `limit`), a kind word just before it a kind chip. */
export function readAsk(text: string): { readonly words: string[]; readonly query?: Query; readonly kind?: CandidateKind; readonly problem?: string } {
  const at = text.search(/(^|\s)(where|order\s+by|limit)(\s|$)/i);
  const head = (at < 0 ? text : text.slice(0, at)).trim();
  const words = head ? lower(head).split(/\s+/) : [];
  if (at < 0) return { words };
  const last = words.length ? KIND_OF_WORD.get(words[words.length - 1]!) : undefined;
  const two = words.length > 1 ? KIND_OF_WORD.get(words.slice(-2).join(' ')) : undefined;
  const kind = two ?? last;
  if (kind) words.splice(two ? -2 : -1);
  const q = parseQuery(`page ${text.slice(at).trim()}`);
  if ('problem' in q) return { words, ...(kind ? { kind } : {}), problem: q.problem };
  return { words, query: q, ...(kind ? { kind } : {}) };
}

/** A condition as its chip says it. */
const chipText = (c: Condition): string => `${c.not ? 'not ' : ''}${c.field}${c.op ? ` ${c.op} ${JSON.stringify(c.value)}` : ''}`;

/** A field of a candidate for a query: its own, its facts, else its page's (fieldOf). */
const fieldOfCandidate = (c: Candidate, field: string): unknown => {
  if (field === 'kind') return c.kind;
  if (field === 'title' || field === 'tags' || field === 'source' || field === 'group' || field === 'about' || field === 'drums') return c[field];
  if (c.facts && field in c.facts) return c.facts[field];
  return c.page ? fieldOf(c.page, field) : undefined;
};

/** How well a text answers one word: its title's start most, a word of its title, its title, a tag, anywhere; 0 not at all. */
function wordScore(e: Entry, w: string): number {
  if (e.title.startsWith(w)) return 8;
  const i = e.title.indexOf(w);
  if (i > 0) return /[\s\-_/(]/.test(e.title[i - 1]!) ? 6 : 4;
  if (e.tags.includes(w)) return 5;
  if (e.tags.some((t) => t.startsWith(w))) return 3;
  return e.text.includes(w) ? 1 : 0;
}

/** Recent use by key and kind of place: how often, and how new its newest (0 the newest of all). */
export type UseCounts = ReadonlyMap<string, { readonly n: number; readonly newest: number }>;

/** Recent uses counted once for a find, not once a candidate. */
export function useCounts(uses: readonly Use[]): UseCounts {
  const by = new Map<string, { n: number; newest: number }>();
  uses.forEach((u, i) => {
    const id = `${u.place}\u0000${u.key}`;
    const was = by.get(id);
    if (was) was.n++;
    else by.set(id, { n: 1, newest: i });
  });
  return by;
}

/** How well a candidate fits a slot: tags shared with the part, its role's or name's words in its title or tags, drums for drums, recent use there. */
export function fitOf(e: Pick<Entry, 'c' | 'title' | 'tags' | 'key'>, slot: ScopeSlot, uses: UseCounts = new Map()): number {
  let fit = 0;
  const shared = (slot.tags ?? []).filter((t) => e.tags.includes(lower(t))).length;
  fit += 3 * Math.min(shared, 2);
  const named = (slot.words ?? []).filter((w) => e.tags.includes(w) || e.title.includes(w)).length;
  fit += 2 * Math.min(named, 2);
  if (slot.drums !== undefined && e.c.drums !== undefined) fit += slot.drums === e.c.drums ? (slot.drums ? 3 : 1) : -3;
  const use = uses.get(`${placeKind(slot.id)}\u0000${e.key}`);
  if (use) fit += 2 + (use.newest < 10 ? 2 : 0);
  return fit;
}

/** Rows shown in a group at most; the rest said as `more`. */
export const GROUP_MOST = 50;
/** Suggested at most. */
export const SUGGESTED_MOST = 5;

const SOURCE_WORDS: Readonly<Record<string, string>> = { seed: 'The seed', mine: 'My pages', device: 'A device', computer: 'This computer', repository: 'A repository' };

/** Where each candidate may go in a scope and how well it fits, by key: the same for every keystroke, so worked out once for an index, a scope and its uses. */
type Placed = ReadonlyMap<string, { readonly places: readonly ScopeSlot[]; readonly fit: number }>;
const placedCache = new WeakMap<FindIndex, WeakMap<Scope, WeakMap<readonly Use[], Placed>>>();
const NO_USES: readonly Use[] = [];

function placedOf(index: FindIndex, scope: Scope, uses: readonly Use[]): Placed {
  let byScope = placedCache.get(index);
  if (!byScope) placedCache.set(index, (byScope = new WeakMap()));
  let byUses = byScope.get(scope);
  if (!byUses) byScope.set(scope, (byUses = new WeakMap()));
  const kept = byUses.get(uses);
  if (kept) return kept;
  const counts = useCounts(uses);
  const slotsOf = new Map(CANDIDATE_KINDS.map((k) => [k.kind, scope.slots.filter((s) => s.kinds.includes(k.kind))]));
  const out = new Map<string, { places: readonly ScopeSlot[]; fit: number }>();
  for (const e of index.entries) {
    const places = slotsOf.get(e.c.kind)!.filter((s) => !s.has?.includes(e.c.as ?? e.c.id) && (!s.only || s.only.includes(e.c.id)));
    if (!places.length) continue;
    const fits = places.map((s) => ({ s, fit: fitOf(e, s, counts) })).sort((a, b) => Number(!!b.s.lead) - Number(!!a.s.lead) || b.fit - a.fit);
    out.set(e.key, { places: fits.map((x) => x.s), fit: fits[0]!.fit });
  }
  byUses.set(uses, out);
  return out;
}

/** What a scope finds for what is asked: its rows best first, counted by facet, grouped. */
export function find(index: FindIndex, ask: Ask, scope: Scope, uses: readonly Use[] = NO_USES): FindResult {
  const read = readAsk(ask.text);
  const chips: Chip[] = [];
  if (read.kind) chips.push({ text: CANDIDATE_KINDS.find((k) => k.kind === read.kind)!.many, facet: 'kind', value: read.kind });
  for (const g of read.query?.where ?? []) for (const c of g) chips.push({ text: chipText(c), condition: c });
  const facets = ask.facets ?? {};
  for (const name of ['kind', 'fits', 'source', 'tag'] as const) for (const v of facets[name] ?? []) chips.push({ text: v, facet: name, value: v });

  // the words and the query first: what the facets count
  const placed = placedOf(index, scope, uses);
  const found: FoundRow[] = [];
  /** Each row's tags in lower case, as its entry keeps them. */
  const tagsOf = new Map<string, readonly string[]>();
  /** Each row's place among the titles. */
  const orderOf = new Map<string, number>();
  for (const e of index.entries) {
    if (read.kind && e.c.kind !== read.kind) continue;
    let score = 0;
    let all = true;
    for (const w of read.words) {
      const s = wordScore(e, w);
      if (!s) {
        all = false;
        break;
      }
      score += s;
    }
    if (!all) continue;
    if (read.query && !holdsWhere(read.query.where, (f) => fieldOfCandidate(e.c, f))) continue;
    const at = placed.get(e.key);
    if (!at) continue;
    found.push({ c: e.c, key: e.key, score: score + at.fit, fit: at.fit, places: at.places });
    tagsOf.set(e.key, e.tags);
    orderOf.set(e.key, e.order);
  }

  const count = (name: FacetName, valuesOf: (r: FoundRow) => readonly string[], label: (v: string) => string, all: readonly string[] = []): FacetCount[] => {
    const by = new Map<string, number>(all.map((v) => [v, 0]));
    for (const r of found) {
      const vs = valuesOf(r);
      for (let i = 0; i < vs.length; i++) if (vs.indexOf(vs[i]!) === i) by.set(vs[i]!, (by.get(vs[i]!) ?? 0) + 1);
    }
    const list = [...by].map(([value, count]) => ({ value, label: label(value), count }));
    return name === 'tag' ? list.sort((a, b) => b.count - a.count || collate(a.label, b.label)).slice(0, 12) : list;
  };
  const kindsHere = CANDIDATE_KINDS.filter((k) => scope.slots.some((s) => s.kinds.includes(k.kind)));
  const counted: Record<FacetName, FacetCount[]> = {
    kind: count(
      'kind',
      (r) => [r.c.kind],
      (v) => CANDIDATE_KINDS.find((k) => k.kind === v)?.many ?? v,
      kindsHere.map((k) => k.kind),
    ),
    fits: count(
      'fits',
      (r) => r.places.map((s) => s.id),
      (v) => scope.slots.find((s) => s.id === v)?.label ?? v,
      scope.slots.length > 1 ? scope.slots.map((s) => s.id) : [],
    ),
    source: count(
      'source',
      (r) => [r.c.source],
      (v) => SOURCE_WORDS[v] ?? v,
    ),
    tag: count(
      'tag',
      (r) => tagsOf.get(r.key)!,
      (v) => v,
    ),
  };

  // then the facets ticked narrow it, the place a fits facet names put first
  const want = (name: FacetName) => (facets[name]?.length ? new Set(facets[name]) : undefined);
  const kinds = want('kind');
  const slots = want('fits');
  const sources = want('source');
  const tags = want('tag');
  const rows = found
    .filter(
      (r) =>
        (!kinds || kinds.has(r.c.kind)) &&
        (!sources || sources.has(r.c.source)) &&
        (!tags || tagsOf.get(r.key)!.some((t) => tags.has(t))) &&
        (!slots || r.places.some((s) => slots.has(s.id))),
    )
    .map((r) => (slots ? { ...r, places: [...r.places.filter((s) => slots.has(s.id)), ...r.places.filter((s) => !slots.has(s.id))] } : r));
  const order = read.query?.order ?? [];
  rows.sort((a, b) => {
    for (const o of order) {
      const x = fieldOfCandidate(a.c, o.field);
      const y = fieldOfCandidate(b.c, o.field);
      const d = x === y ? 0 : x === undefined ? 1 : y === undefined ? -1 : typeof x === 'number' && typeof y === 'number' ? x - y : collate(String(x), String(y));
      if (d) return o.desc ? -d : d;
    }
    return b.score - a.score || orderOf.get(a.key)! - orderOf.get(b.key)!;
  });
  const limited = read.query?.limit !== undefined ? rows.slice(0, read.query.limit) : rows;

  const suggested = order.length ? [] : limited.filter((r) => r.fit > 0).slice(0, SUGGESTED_MOST);
  const shown = new Set(suggested.map((r) => r.key));
  const groups: Group[] = suggested.length ? [{ id: 'suggested', label: 'Suggested', rows: suggested, more: 0 }] : [];
  for (const k of CANDIDATE_KINDS) {
    const of = limited.filter((r) => r.c.kind === k.kind && !shown.has(r.key));
    if (of.length) groups.push({ id: k.kind, label: k.many[0]!.toUpperCase() + k.many.slice(1), rows: of.slice(0, GROUP_MOST), more: Math.max(0, of.length - GROUP_MOST) });
  }
  return { words: read.words, chips, ...(read.problem ? { problem: read.problem } : {}), rows: limited, facets: counted, groups };
}
