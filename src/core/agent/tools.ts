// What an agent is answered (decision 057): the arguments of a tool checked against its schema, and the library read
// out as data an agent can use, by the same queries the app's views run (decision 035). The tools themselves are the
// app's, declared by providers; the bridge (`tools/mcp/bridge.mjs`) carries their calls.
import type { LibraryPage } from '../format/library';
import { fieldOf, parseQuery, runQuery, type Fields } from '../library/query';
import { tagCounts } from '../library/pages';

/** The bridge's port on 127.0.0.1, where the app's tab links to it. */
export const BRIDGE_PORT = 47133;
/** The most rows a query gives an agent; it says how many more there are. */
export const MAX_ROWS = 200;
/** The most of a page's body an agent is given; it says when it is cut. */
export const MAX_BODY = 20_000;

/** A JSON Schema, as much of one as a tool's input needs: an object of named properties. */
export interface Schema {
  readonly type?: 'object' | 'string' | 'number' | 'integer' | 'boolean' | 'array';
  readonly description?: string;
  readonly properties?: { readonly [name: string]: Schema };
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean;
  readonly enum?: readonly (string | number)[];
  readonly items?: Schema;
  readonly minimum?: number;
  readonly maximum?: number;
}

/** A tool as the tab sends it to the bridge, and the bridge lists it to the agent. */
export interface ToolSpec {
  readonly name: string;
  readonly title?: string;
  readonly description: string;
  readonly inputSchema: Schema;
  readonly readOnly?: boolean;
}

/** A call the bridge sends the tab, and the tab's answer. */
export interface ToolCall {
  readonly id: string;
  readonly name: string;
  readonly arguments: { readonly [name: string]: unknown };
}
export interface ToolAnswer {
  readonly id: string;
  readonly text: string;
  readonly error?: boolean;
}

const typeOf = (v: unknown): string => (Array.isArray(v) ? 'array' : v === null ? 'null' : Number.isInteger(v) ? 'integer' : typeof v);

/** What is wrong with a value against its schema, at a path, or nothing. */
function problemWith(s: Schema, v: unknown, at: string): string | undefined {
  if (s.type) {
    const t = typeOf(v);
    const fits = t === s.type || (s.type === 'number' && t === 'integer');
    if (!fits) return `${at} should be ${s.type === 'array' || s.type === 'integer' ? 'an' : 'a'} ${s.type}, not ${t}`;
  }
  if (s.enum && !s.enum.includes(v as string | number)) return `${at} should be one of ${s.enum.join(', ')}`;
  if (typeof v === 'number') {
    if (s.minimum !== undefined && v < s.minimum) return `${at} should be at least ${s.minimum}`;
    if (s.maximum !== undefined && v > s.maximum) return `${at} should be at most ${s.maximum}`;
  }
  if (Array.isArray(v) && s.items)
    for (let i = 0; i < v.length; i++) {
      const p = problemWith(s.items, v[i], `${at}[${i}]`);
      if (p) return p;
    }
  if (s.type === 'object' && v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    for (const r of s.required ?? []) if (o[r] === undefined) return `${at === '' ? '' : `${at}.`}${r} is missing`;
    for (const [k, x] of Object.entries(o)) {
      const inner = s.properties?.[k];
      if (!inner) {
        if (s.additionalProperties === false) return `${at === '' ? '' : `${at}.`}${k} is not an argument of this tool`;
        continue;
      }
      const p = problemWith(inner, x, at === '' ? k : `${at}.${k}`);
      if (p) return p;
    }
  }
  return undefined;
}

/** What is wrong with a call's arguments against its tool's schema, said to the agent; nothing when they fit. */
export const checkArgs = (schema: Schema, args: unknown): string | undefined => problemWith(schema, args ?? {}, '');

/** A value as JSON carries it: a list, a record, a number, text, or nothing. */
function plain(v: unknown): unknown {
  if (v === undefined || v === null) return undefined;
  if (Array.isArray(v)) return v.map(plain);
  if (v instanceof Set) return [...v].map(plain);
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null))
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return String(v);
}

/** A page as a row: its name, title, kind and tags, and each field asked for. */
export function rowOf(page: LibraryPage, select: readonly string[] = [], fields: Fields = {}): Record<string, unknown> {
  const row: Record<string, unknown> = { name: page.name, title: page.title, kind: page.kind, tags: [...page.tags] };
  for (const f of select) if (!(f in row)) row[f] = plain(fieldOf(page, f, fields));
  return row;
}

/** A query run for an agent: its rows to `MAX_ROWS`, and how many pages answered it; or what is wrong with it. */
export function queryAnswer(
  pages: Iterable<LibraryPage>,
  text: string,
  fields: Fields = {},
): { readonly problem: string } | { readonly total: number; readonly rows: readonly Record<string, unknown>[] } {
  const q = parseQuery(text);
  if ('problem' in q) return q;
  const found = runQuery(pages, q, fields);
  return { total: found.length, rows: found.slice(0, MAX_ROWS).map((p) => rowOf(p, q.select ?? [], fields)) };
}

/** The library at a glance: how many pages of each kind, at home and in each repository, its tags, its crates and bundles. */
export function overviewOf(pages: readonly LibraryPage[], placeOf: (p: LibraryPage) => string) {
  const places: Record<string, Record<string, number>> = {};
  for (const p of pages) {
    const at = (places[placeOf(p)] ??= {});
    at[p.kind] = (at[p.kind] ?? 0) + 1;
  }
  const home = pages.filter((p) => placeOf(p) === 'home');
  const named = (kind: string) =>
    home
      .filter((p) => p.kind === kind)
      .map((p) => ({ name: p.name, title: p.title }))
      .slice(0, MAX_ROWS);
  return {
    pages: pages.length,
    places,
    tags: tagCounts(home)
      .slice(0, 60)
      .map(([tag, pages]) => ({ tag, pages })),
    crates: named('crate'),
    bundles: named('bundle'),
  };
}

/** A page for an agent: its frontmatter and its body, the body cut at `MAX_BODY`, said when it is. */
export function pageAnswer(page: LibraryPage, place: string) {
  const cut = page.body.length > MAX_BODY;
  return {
    name: page.name,
    title: page.title,
    kind: page.kind,
    place,
    frontmatter: page.meta,
    body: cut ? page.body.slice(0, MAX_BODY) : page.body,
    ...(cut ? { cut: `The body is ${page.body.length} characters; the first ${MAX_BODY} are given.` } : {}),
  };
}

/** The pages whose names or titles come nearest a name that names none: those that hold each of its words. */
export function nearNames(pages: readonly LibraryPage[], name: string, most = 8): string[] {
  const words = name
    .toLowerCase()
    .split(/[\s/_-]+/)
    .filter((w) => w.length > 1);
  if (!words.length) return [];
  const score = (p: LibraryPage) => words.filter((w) => `${p.name} ${p.title}`.toLowerCase().includes(w)).length;
  return pages
    .map((p) => [p, score(p)] as const)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name))
    .slice(0, most)
    .map(([p]) => p.name);
}

/** An answer's text: a line a person would read, then the data as JSON. */
export const said = (line: string, data?: unknown): string => (data === undefined ? line : `${line}\n\n${JSON.stringify(data, null, 1)}`);
