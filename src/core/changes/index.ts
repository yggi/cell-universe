// Open changes (decision 201): what a page holds now against what it saved, as changes each at a path, picked and
// applied one by one, as git's `add -p` picks hunks. Pure: plain data in, plain data out.

/** A path into a page's data: its keys and indices, in order (`['voicings', 1, 'knobs', 'cutoff']`). */
export type ChangePath = readonly (string | number)[];

/** One change: a page's value at a path, as saved and as it is now (`undefined` where there is none). */
export interface Change {
  readonly page: string;
  readonly path: ChangePath;
  readonly was: unknown;
  readonly now: unknown;
}

const plain = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** A change's id: its page and its path, the same however often it is read. */
export const changeId = (c: Pick<Change, 'page' | 'path'>): string => `${c.page}#${c.path.join('.')}`;

/** What names an item of a list, in the order looked for: an item named anew is another item, changed whole. */
export const ITEM_NAMES = ['id', 'name', 'to', 'page', 'part'] as const;

const renamed = (a: Record<string, unknown>, b: Record<string, unknown>) => ITEM_NAMES.some((k) => k in a && k in b && !same(a[k], b[k]));

/**
 * The changes from `saved` to `now`: a map's keys one by one, a list of the same length its items one by one (an item
 * named anew, by `ITEM_NAMES`, one change whole), anything else (a list grown or shrunk, a value) one change where it
 * differs; `depth` the deepest a change is looked for.
 */
export function diff(page: string, saved: unknown, now: unknown, depth = 6): Change[] {
  const out: Change[] = [];
  const walk = (a: unknown, b: unknown, path: (string | number)[]) => {
    if (same(a, b)) return;
    if (path.length < depth && plain(a) && plain(b)) {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], [...path, k]);
      return;
    }
    if (path.length < depth && Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
      a.forEach((x, i) => {
        const y = b[i];
        if (plain(x) && plain(y) && renamed(x, y)) out.push({ page, path: [...path, i], was: x, now: y });
        else walk(x, y, [...path, i]);
      });
      return;
    }
    out.push({ page, path, was: a, now: b });
  };
  walk(saved, now, []);
  return out;
}

const clone = <T>(x: T): T => (x === undefined ? x : (JSON.parse(JSON.stringify(x)) as T));

function setAt(root: unknown, path: ChangePath, value: unknown): unknown {
  if (!path.length) return clone(value);
  const [k, ...rest] = path;
  const base: unknown = typeof k === 'number' ? (Array.isArray(root) ? [...root] : []) : plain(root) ? { ...root } : {};
  const at = (base as Record<string | number, unknown>)[k!];
  const next = setAt(at, rest, value);
  if (next === undefined && !Array.isArray(base)) delete (base as Record<string, unknown>)[k as string];
  else (base as Record<string | number, unknown>)[k!] = next;
  return base;
}

/** `data` with each change's `now` written at its path: the picked kept, the rest as `data` has them. */
export const apply = <T>(data: T, picked: readonly Change[]): T => picked.reduce<unknown>((d, c) => setAt(d, c.path, c.now), clone(data)) as T;

/** `data` with each change's `was` written back at its path: the picked reverted, the rest as `data` has them. */
export const unapply = <T>(data: T, picked: readonly Change[]): T => picked.reduce<unknown>((d, c) => setAt(d, c.path, c.was), clone(data)) as T;

/** A value as a change shows it: a number to its hundredths, a flag on or off, a word, a list by its length, an item by its name; '—' for none. */
export function valueWords(x: unknown): string {
  if (x === undefined || x === null) return '—';
  if (typeof x === 'number') return String(Math.round(x * 100) / 100);
  if (typeof x === 'boolean') return x ? 'on' : 'off';
  if (typeof x === 'string')
    return x
      .replace(/^\[\[|\]\]$/g, '')
      .split('/')
      .pop()!;
  if (Array.isArray(x)) return `${x.length} item${x.length === 1 ? '' : 's'}`;
  // (an item by what names it)
  const named = plain(x) ? ITEM_NAMES.map((k) => x[k]).find((v) => typeof v === 'string') : undefined;
  return named ? valueWords(named) : '…';
}

/** A path as a layer writes it (decision 201): its keys and indices joined by `.`. */
export const pathText = (path: ChangePath): string => path.join('.');

/** A path as a layer wrote it, its indices numbers again. */
export const pathOfText = (text: string): ChangePath => (text ? text.split('.').map((k) => (/^\d+$/.test(k) ? Number(k) : k)) : []);

/** What a layer says of a page's part (its stage, its mix): its values at their paths over `data`, the rest as `data` has them. */
export const overlaid = <T>(
  data: T,
  changes: readonly { readonly page: string; readonly of: string; readonly path: string; readonly value?: unknown }[],
  page: string,
  of: string,
): T => {
  const mine = changes.filter((c) => c.page === page && c.of === of);
  return mine.length
    ? apply(
        data,
        mine.map((c) => ({ page, path: pathOfText(c.path), was: undefined, now: c.value })),
      )
    : data;
};

/** What `data` holds at a path; absent where any step of it is. */
export const valueAt = (data: unknown, path: ChangePath): unknown =>
  path.reduce<unknown>((d, k) => (d !== null && typeof d === 'object' ? (d as Record<string | number, unknown>)[k] : undefined), data);
