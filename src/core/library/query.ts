// Queries over the library's pages (decision 035), in the shape of SilverBullet's own:
//   recordings where tags has "drums" and length < 1 order by length desc limit 20 select title, length
// SilverBullet groups no table; `group by <field>` here heads each run of pages with their value (decision 043).
// A source (`page` for all, or a kind, singular or plural; a folder or a repository's page, `repositories/cells`, for the
// pages under it; or a kind `from` one: `scores from repositories/cells`), conditions joined by `and` and `or` (`and` binds tighter),
// `not` before one, an order, a limit, and the fields to show. A field is what the caller names (a page's length, its
// folder: the app's columns) or else a key of the page or of its frontmatter. A query is read, never written back:
// it is text in a page's body, in a fenced `query` block, as SilverBullet keeps its own.
import { fencedParts } from './fences';
import { KINDS as PAGE_KINDS, type LibraryPage, wikiTarget } from '../format/library';

export type Value = string | number | boolean | null | readonly Value[];
export type Op = '=' | '!=' | '<' | '<=' | '>' | '>=' | 'has' | '~';

export interface Condition {
  readonly field: string;
  /** Absent: the field is there and not empty, false or zero. */
  readonly op?: Op;
  readonly value?: Value;
  readonly not?: boolean;
}

export interface Query {
  /** The kinds it reads; empty for every page. */
  readonly kinds: readonly string[];
  /** The folder or the repository it reads under (`repositories/cells`), its pages named under it; absent, everywhere. */
  readonly from?: string;
  /** Conditions: any of the groups, each all of its conditions. */
  readonly where: readonly (readonly Condition[])[];
  readonly order: readonly { readonly field: string; readonly desc: boolean }[];
  /** The field its pages are grouped by, a group a heading over its pages (decision 043). */
  readonly group?: string;
  readonly limit?: number;
  readonly select?: readonly string[];
}

/** A field's value for a page, by the caller's own fields first. */
export type Fields = { readonly [name: string]: (page: LibraryPage) => unknown };

/** Every kind a page may be, and prose, the page of no kind. */
const KINDS: readonly string[] = [...PAGE_KINDS, 'prose'];

/** A kind's word in a query, its plural: `recordings`, `repositories`, `data`, `notes` (prose). */
export const kindWord = (kind: string): string => (kind === 'prose' ? 'notes' : kind === 'data' ? 'data' : kind === 'repository' ? 'repositories' : `${kind}s`);

const PLURALS: { readonly [w: string]: string } = { note: 'prose', ...Object.fromEntries(KINDS.map((k) => [kindWord(k), k])) };

type Token = { readonly t: 'word' | 'str' | 'num' | 'op' | 'link' | 'comma'; readonly v: string; readonly at: number };

function tokens(text: string): Token[] | { problem: string } {
  const out: Token[] = [];
  const re = /\s*(?:(\[\[[^\]]+\]\])|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|(-?\d+(?:\.\d+)?)(?![\w/.:-])|(<=|>=|!=|=|<|>|~)|(,)|([\w./-]+))/y;
  let at = 0;
  while (at < text.length) {
    if (/^\s*$/.test(text.slice(at))) break;
    re.lastIndex = at;
    const m = re.exec(text);
    if (!m) return { problem: `I can't read “${text.slice(at).trim().slice(0, 12)}”` };
    const pos = at + m[0].length - m[0].trimStart().length;
    if (m[1]) out.push({ t: 'link', v: m[1].slice(2, -2).trim(), at: pos });
    else if (m[2] !== undefined || m[3] !== undefined) out.push({ t: 'str', v: (m[2] ?? m[3]!).replace(/\\(.)/g, '$1'), at: pos });
    else if (m[4]) out.push({ t: 'num', v: m[4], at: pos });
    else if (m[5]) out.push({ t: 'op', v: m[5], at: pos });
    else if (m[6]) out.push({ t: 'comma', v: ',', at: pos });
    else out.push({ t: 'word', v: m[7]!, at: pos });
    at = re.lastIndex;
  }
  return out;
}

/** A query read from its text, or what is wrong with it. */
export function parseQuery(text: string): Query | { readonly problem: string } {
  const ts = tokens(text);
  if ('problem' in ts) return ts;
  let i = 0;
  const peek = (w?: string) => (w === undefined ? ts[i] : ts[i]?.t === 'word' && ts[i]!.v.toLowerCase() === w ? ts[i] : undefined);
  const word = (w: string) => (peek(w) ? (i++, true) : false);
  const fail = (what: string): { problem: string } => ({ problem: ts[i] ? `${what}, not “${ts[i]!.v}”` : `${what} at the end` });

  // `from repositories/cells …`: every page under it
  if (peek('from') && ts[i + 1]) i++;
  const src = ts[i++];
  if (!src || (src.t !== 'word' && src.t !== 'link')) return { problem: 'A query starts with what it reads: page, or a kind (recordings, crates…)' };
  const s = src.v.toLowerCase();
  const folder = (t: Token | undefined) => (t && (t.t === 'link' || t.t === 'str' || (t.t === 'word' && t.v.includes('/'))) ? t.v.replace(/\/+$/, '') : undefined);
  let from = src.v.includes('/') || src.t === 'link' ? folder(src) : undefined;
  const kinds = from ? [] : s === 'page' || s === 'pages' ? [] : KINDS.includes(s) ? [s] : PLURALS[s] ? [PLURALS[s]!] : null;
  if (!kinds) return { problem: `No kind “${src.v}”: page, or one of ${KINDS.join(', ')}, or a folder (repositories/cells)` };
  if (!from && peek('from')) {
    i++;
    from = folder(ts[i]) ?? (ts[i]?.t === 'word' ? ts[i]!.v : undefined);
    if (!from) return fail('A folder or a repository after from');
    i++;
  }

  const value = (): Value | undefined => {
    const t = ts[i];
    if (!t) return undefined;
    i++;
    if (t.t === 'num') return Number(t.v);
    if (t.t === 'str' || t.t === 'link') return t.v;
    if (t.t === 'word') return t.v === 'true' ? true : t.v === 'false' ? false : t.v === 'null' ? null : t.v;
    i--;
    return undefined;
  };
  const where: Condition[][] = [];
  if (word('where')) {
    let group: Condition[] = [];
    for (;;) {
      const not = word('not');
      const f = ts[i];
      if (!f || f.t !== 'word') return fail('A field to test');
      i++;
      let op: Op | undefined;
      if (ts[i]?.t === 'op') op = ts[i++]!.v as Op;
      else if (word('has')) op = 'has';
      let v: Value | undefined;
      if (op) {
        v = value();
        if (v === undefined) return fail(`A value after ${op}`);
      }
      group.push({ field: f.v, ...(op ? { op, value: v } : {}), ...(not ? { not } : {}) });
      if (word('and')) continue;
      if (word('or')) {
        where.push(group);
        group = [];
        continue;
      }
      break;
    }
    where.push(group);
  }
  const order: { field: string; desc: boolean }[] = [];
  if (word('order')) {
    if (!word('by')) return fail('“order by”');
    do {
      const f = ts[i];
      if (!f || f.t !== 'word') return fail('A field to order by');
      i++;
      const desc = word('desc') ? true : (word('asc'), false);
      order.push({ field: f.v, desc });
    } while (ts[i]?.t === 'comma' && ++i);
  }
  let group: string | undefined;
  if (word('group')) {
    if (!word('by')) return fail('“group by”');
    const f = ts[i];
    if (!f || f.t !== 'word') return fail('A field to group by');
    group = f.v;
    i++;
  }
  let limit: number | undefined;
  if (word('limit')) {
    const n = ts[i];
    if (!n || n.t !== 'num' || !Number.isInteger(Number(n.v)) || Number(n.v) < 0) return fail('A whole number after limit');
    limit = Number(n.v);
    i++;
  }
  let select: string[] | undefined;
  if (word('select')) {
    select = [];
    do {
      const f = ts[i];
      if (!f || f.t !== 'word') return fail('A field to show');
      select.push(f.v);
      i++;
    } while (ts[i]?.t === 'comma' && ++i);
  }
  if (i < ts.length) return fail('where, order by, group by, limit or select');
  return { kinds, ...(from ? { from } : {}), where, order, ...(group ? { group } : {}), ...(limit !== undefined ? { limit } : {}), ...(select ? { select } : {}) };
}

/** A field of a page: the caller's, else the page's own key, else its frontmatter's. */
export function fieldOf(page: LibraryPage, field: string, fields: Fields = {}): unknown {
  const own = fields[field];
  if (own) return own(page);
  const p = page as unknown as Record<string, unknown>;
  return field in p && field !== 'meta' && field !== 'body' ? p[field] : page.meta[field];
}

/** Text compared as a person reads it, numbers by their value (`take 2` before `take 10`); one collator, made once. */
const collate = new Intl.Collator(undefined, { numeric: true }).compare;
const empty = (v: unknown) => v === undefined || v === null || v === false || v === 0 || v === '' || (Array.isArray(v) && v.length === 0);
/** A value as compared: a wiki link as the page it names, text in lower case. */
const norm = (v: unknown): unknown => (typeof v === 'string' ? (/^\[\[(.*)\]\]$/.test(v) ? wikiTarget(v.slice(2, -2)).page : v).toLowerCase() : v);
const cmp = (a: unknown, b: unknown): number => {
  if (a === undefined || a === null) return b === undefined || b === null ? 0 : 1;
  if (b === undefined || b === null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return collate(String(a), String(b));
};

/** Whether a value answers one condition. */
function testValue(c: Condition, v: unknown): boolean {
  let ok: boolean;
  if (!c.op) ok = !empty(v);
  else {
    const want = norm(c.value);
    const list = Array.isArray(v) ? v.map(norm) : null;
    const got = norm(v);
    switch (c.op) {
      case '=':
        ok = list ? list.includes(want) : got === want || (typeof got === 'number' && Number(want) === got);
        break;
      case '!=':
        ok = list ? !list.includes(want) : got !== want;
        break;
      case 'has':
        ok = list ? list.includes(want) : typeof got === 'string' && got.includes(String(want));
        break;
      case '~':
        ok = (list ?? [got]).some((x) => typeof x === 'string' && x.includes(String(want)));
        break;
      default: {
        if (got === undefined || got === null || list) ok = false;
        else {
          const d = cmp(got, want);
          ok = c.op === '<' ? d < 0 : c.op === '<=' ? d <= 0 : c.op === '>' ? d > 0 : d >= 0;
        }
      }
    }
  }
  return c.not ? !ok : ok;
}

/** Whether what a field reads answers a query's `where` (any group, all of its conditions): for things that are not pages (core/find's candidates). */
export const holdsWhere = (where: readonly (readonly Condition[])[], get: (field: string) => unknown): boolean =>
  !where.length || where.some((g) => g.every((c) => testValue(c, get(c.field))));

const test = (c: Condition, page: LibraryPage, fields: Fields): boolean => testValue(c, fieldOf(page, c.field, fields));

/** Whether a page answers a query's `from`, kinds and `where`, its order and limit aside. */
export const answers = (p: LibraryPage, q: Query, fields: Fields = {}): boolean =>
  (!q.from || p.name.startsWith(`${q.from}/`)) && (!q.kinds.length || q.kinds.includes(p.kind)) && (!q.where.length || q.where.some((g) => g.every((c) => test(c, p, fields))));

/** The pages a query reads, in its order, to its limit. */
export function runQuery(pages: Iterable<LibraryPage>, q: Query, fields: Fields = {}): LibraryPage[] {
  const out = [...pages].filter((p) => answers(p, q, fields));
  const order = q.order.length ? q.order : [{ field: 'title', desc: false }];
  out.sort((a, b) => {
    for (const o of order) {
      const d = cmp(fieldOf(a, o.field, fields), fieldOf(b, o.field, fields));
      if (d) return o.desc ? -d : d;
    }
    return 0;
  });
  return q.limit !== undefined ? out.slice(0, q.limit) : out;
}

/** A query's pages in their groups, by the group's field, each in the query's order: the groups by their value as a person reads it, a page with none in a last group of its own, `''`. */
export function groupsOf(pages: readonly LibraryPage[], field: string, fields: Fields = {}): { readonly key: string; readonly pages: LibraryPage[] }[] {
  const by = new Map<string, LibraryPage[]>();
  for (const p of pages) {
    const v = fieldOf(p, field, fields);
    const key = v === undefined || v === null ? '' : Array.isArray(v) ? v.map(String).join(', ') : String(v);
    const list = by.get(key);
    if (list) list.push(p);
    else by.set(key, [p]);
  }
  return [...by].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : collate(a, b))).map(([key, pages]) => ({ key, pages }));
}

/** The `query` blocks of a page's body, as SilverBullet fences them: each its text, in order. */
export function queriesIn(body: string): string[] {
  return fencedParts(body, ['query']).flatMap((p) => ('fence' in p ? [p.text] : []));
}

/** A page's text with its `k`th `query` block's text replaced (decision 044: a view changed in the app), or why not. */
export function withQuery(text: string, k: number, query: string): { readonly text: string } | { readonly problem: string } {
  const q = parseQuery(query);
  if ('problem' in q) return q;
  let i = 0;
  let found = false;
  const out = text.replace(/^(```query(?:[ \t][^\n]*)?\n)([\s\S]*?)(^```[ \t]*$)/gm, (all, open: string, _old: string, close: string) => {
    if (i++ !== k) return all;
    found = true;
    return `${open}${query.trim()}\n${close}`;
  });
  return found ? { text: out } : { problem: `it has no query block ${k + 1}` };
}

/** A body cut at its `query` blocks: prose and queries, in order, the blank prose between them dropped. */
export function bodyParts(body: string): ({ readonly prose: string } | { readonly query: string })[] {
  return fencedParts(body, ['query']).map((p) => ('fence' in p ? { query: p.text } : p));
}
