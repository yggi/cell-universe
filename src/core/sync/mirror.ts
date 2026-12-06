/**
 * The library mirrored between its home and a remote (decisions 005 and 015): each side lists its files with a change
 * token (its etag), the state remembers both sides' tokens at the last sync, and a plan copies what one side changed to
 * the other. A page changed on both sides is merged key by key; any other file changed on both is a conflict, left as
 * it is on both sides until a person settles it. Pure: a side is an interface, so a folder, OPFS or SilverBullet's API
 * are adapters.
 */

import { readPage, writePage, type Page } from '../format/page';
import type { YamlValue } from '../format/yaml';

/** A file on one side: its path from the library's root, and a token that changes when its bytes do. */
export interface Entry {
  readonly path: string;
  readonly token: string;
}

/** One side of a mirror. Paths under a folder that starts with a dot (`.sync/`, `.renditions/`) are never listed. */
export interface Side {
  readonly label: string;
  list(): Promise<readonly Entry[]>;
  get(path: string): Promise<Uint8Array>;
  /** Writes a file, its folders made as needed, and gives its new token. */
  put(path: string, data: Uint8Array): Promise<string>;
  remove(path: string): Promise<void>;
}

/** What both sides held of a path at the last sync: their tokens, and a page's text, the base of a later merge. */
export interface Synced {
  readonly home: string;
  readonly mirror: string;
  readonly text?: string;
}

export interface SyncState {
  readonly version: 1;
  readonly entries: { readonly [path: string]: Synced };
}

export const NEVER_SYNCED: SyncState = { version: 1, entries: {} };

/**
 * A home token for a file the mirror holds and the home doesn't yet (decision 060): an attachment of a library kept in
 * SilverBullet, fetched when it is wanted. It is the mirror's token behind this prefix, so the home reads as unchanged.
 */
export const LAZY = 'lazy:';

/** The files a state holds lazily, by path, with the mirror's token for each: where they are and which version. */
export const lazyFiles = (state: SyncState): ReadonlyMap<string, string> =>
  new Map(
    Object.entries(state.entries)
      .filter(([, s]) => s.home.startsWith(LAZY))
      .map(([path, s]) => [path, s.mirror]),
  );

/** How a sync treats attachments a home leaves on the mirror until wanted. */
export interface Laziness {
  /** Whether a file new or changed on the mirror is left there, the home holding its place (an attachment). */
  readonly lazy: (path: string) => boolean;
  /** Whether the home still wants a lazy file (a page names it); one it doesn't is deleted from the mirror. */
  readonly held: (path: string) => boolean;
}

export type Where = 'home' | 'mirror';

/** A step of a plan: a copy, a deletion, a path changed on both sides to settle by its bytes, or a path gone from both. */
export type Step =
  | { readonly do: 'copy'; readonly path: string; readonly from: Where }
  | { readonly do: 'delete'; readonly path: string; readonly on: Where }
  | { readonly do: 'reconcile'; readonly path: string }
  | { readonly do: 'forget'; readonly path: string };

const other = (w: Where): Where => (w === 'home' ? 'mirror' : 'home');

/**
 * What to do to bring both sides level, path by path. A change wins over a deletion; a deletion is carried over only
 * where the other side is as it was at the last sync. A side that lists nothing while the state remembers files is
 * refused: an unplugged drive or a wrong folder must never empty the other side.
 */
export function planSync(home: readonly Entry[], mirror: readonly Entry[], state: SyncState): { readonly steps: readonly Step[] } | { readonly problem: string } {
  const remembered = Object.keys(state.entries).length;
  if (remembered > 0 && (home.length === 0 || mirror.length === 0))
    return {
      problem: `the ${home.length === 0 ? 'home' : 'mirror'} lists no file, while ${remembered} were there at the last sync: nothing is done, so as not to delete them from the other side`,
    };
  const h = new Map(home.map((e) => [e.path, e.token]));
  const m = new Map(mirror.map((e) => [e.path, e.token]));
  const paths = [...new Set([...h.keys(), ...m.keys(), ...Object.keys(state.entries)])].sort();
  const steps: Step[] = [];
  for (const path of paths) {
    const ht = h.get(path),
      mt = m.get(path),
      s = state.entries[path];
    if (ht !== undefined && mt !== undefined) {
      if (!s) steps.push({ do: 'reconcile', path });
      else {
        const hc = ht !== s.home,
          mc = mt !== s.mirror;
        if (hc && mc) steps.push({ do: 'reconcile', path });
        else if (hc) steps.push({ do: 'copy', path, from: 'home' });
        else if (mc) steps.push({ do: 'copy', path, from: 'mirror' });
      }
    } else if (ht !== undefined || mt !== undefined) {
      const here: Where = ht !== undefined ? 'home' : 'mirror';
      const token = (ht ?? mt)!;
      if (!s) steps.push({ do: 'copy', path, from: here });
      else if (token !== s[here]) steps.push({ do: 'copy', path, from: here });
      else steps.push({ do: 'delete', path, on: here });
    } else steps.push({ do: 'forget', path });
  }
  return { steps };
}

const same = (a: YamlValue | undefined, b: YamlValue | undefined): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * A page changed on both sides, merged against what both held at the last sync (none for a page new on both): each
 * frontmatter key, and the prose as a whole, taken from the side that changed it; a key or the prose changed on both
 * sides to different values is a conflict, named.
 */
export function mergePage(base: string | undefined, home: string, mirror: string): { readonly text: string } | { readonly conflicts: readonly string[] } {
  if (home === mirror) return { text: home };
  const b: Page | { readonly problems: unknown } = base === undefined ? { frontmatter: {}, fenced: false, body: '', bodyLine: 1, lines: {} } : readPage(base);
  const hp = readPage(home),
    mp = readPage(mirror);
  if ('problems' in hp || 'problems' in mp || 'problems' in b) return { conflicts: ['the frontmatter, which does not read on one side'] };
  const keys = [...new Set([...Object.keys(hp.frontmatter), ...Object.keys(mp.frontmatter)])];
  const out: { [key: string]: YamlValue } = {};
  const conflicts: string[] = [];
  const pick = <T>(bv: T, hv: T, mv: T, eq: (x: T, y: T) => boolean, name: string): T | undefined => {
    if (eq(hv, mv) || eq(mv, bv)) return hv;
    if (eq(hv, bv)) return mv;
    conflicts.push(name);
    return hv;
  };
  for (const k of keys) {
    const v = pick(b.frontmatter[k], hp.frontmatter[k], mp.frontmatter[k], same, `\`${k}\``);
    if (v !== undefined) out[k] = v;
  }
  const body = pick(b.body, hp.body, mp.body, (x, y) => x === y, 'the prose')!;
  if (conflicts.length) return { conflicts };
  return { text: writePage({ frontmatter: out, body, fenced: hp.fenced || mp.fenced }) };
}

/** What a sync did. */
export interface SyncReport {
  readonly toMirror: readonly string[];
  readonly toHome: readonly string[];
  readonly deleted: readonly { readonly path: string; readonly on: Where }[];
  readonly merged: readonly string[];
  /** Paths left as they are on both sides, with why. */
  readonly conflicts: readonly { readonly path: string; readonly why: string }[];
}

const isPage = (path: string) => path.endsWith('.md');
const equalBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Both sides brought level by the plan, and the state to keep for the next sync. `confirm` sees the plan first and may
 * refuse it (a person asked before deletions); a refused plan does nothing.
 */
export async function syncSides(
  home: Side,
  mirror: Side,
  state: SyncState,
  confirm: (steps: readonly Step[]) => boolean | Promise<boolean> = () => true,
  laziness?: Laziness,
): Promise<{ readonly state: SyncState; readonly report: SyncReport } | { readonly problem: string }> {
  const [listed, ml] = await Promise.all([home.list(), mirror.list()]);
  // a lazy file stands at home as it was synced while a page holds it; let go, it reads as deleted at home
  const real = new Set(listed.map((e) => e.path));
  const lazy = new Set<string>();
  for (const [path, s] of Object.entries(state.entries)) if (s.home.startsWith(LAZY) && !real.has(path) && (laziness?.held(path) ?? true)) lazy.add(path);
  const hl = [...listed, ...[...lazy].map((path) => ({ path, token: state.entries[path]!.home }))];
  const planned = planSync(hl, ml, state);
  if ('problem' in planned) return planned;
  if (!(await confirm(planned.steps))) return { problem: 'the plan was not confirmed: nothing is done' };
  const side = { home, mirror };
  const tokens = { home: new Map(hl.map((e) => [e.path, e.token])), mirror: new Map(ml.map((e) => [e.path, e.token])) };
  const entries: { [path: string]: Synced } = { ...state.entries };
  const report = {
    toMirror: [] as string[],
    toHome: [] as string[],
    deleted: [] as { path: string; on: Where }[],
    merged: [] as string[],
    conflicts: [] as { path: string; why: string }[],
  };
  const text = (path: string, data: Uint8Array) => (isPage(path) ? { text: new TextDecoder().decode(data) } : {});
  // a path neither side changed keeps its state; each step below replaces or drops its path's, and a conflict keeps the
  // old one, so the next sync finds it again
  for (const step of planned.steps) {
    const { path } = step;
    if (step.do === 'copy' && step.from === 'mirror' && laziness?.lazy(path)) {
      // left on the mirror: its place held at home by the mirror's token
      const token = tokens.mirror.get(path)!;
      entries[path] = { home: LAZY + token, mirror: token };
      report.toHome.push(path);
    } else if (step.do === 'copy') {
      const data = await side[step.from].get(path);
      const to = other(step.from);
      const written = await side[to].put(path, data);
      const from = tokens[step.from].get(path)!;
      entries[path] = { home: step.from === 'home' ? from : written, mirror: step.from === 'mirror' ? from : written, ...text(path, data) };
      (to === 'mirror' ? report.toMirror : report.toHome).push(path);
    } else if (step.do === 'delete') {
      if (!(step.on === 'home' && lazy.has(path))) await side[step.on].remove(path);
      delete entries[path];
      report.deleted.push({ path, on: step.on });
    } else if (step.do === 'forget') delete entries[path];
    else {
      const [hd, md] = await Promise.all([home.get(path), mirror.get(path)]);
      if (equalBytes(hd, md)) {
        entries[path] = { home: tokens.home.get(path)!, mirror: tokens.mirror.get(path)!, ...text(path, hd) };
        continue;
      }
      if (!isPage(path)) {
        report.conflicts.push({ path, why: 'a file changed on both sides; a recording or an attachment is replaced, never merged' });
        continue;
      }
      const merged = mergePage(state.entries[path]?.text, new TextDecoder().decode(hd), new TextDecoder().decode(md));
      if ('conflicts' in merged) {
        report.conflicts.push({ path, why: `changed on both sides: ${merged.conflicts.join(', ')}` });
        continue;
      }
      const bytes = new TextEncoder().encode(merged.text);
      const [ht, mt] = await Promise.all([home.put(path, bytes), mirror.put(path, bytes)]);
      entries[path] = { home: ht, mirror: mt, text: merged.text };
      report.merged.push(path);
    }
  }
  return { state: { version: 1, entries }, report };
}
