// A page's draft (decision 211): what was changed on it and not saved, a layer below it, `plays/night/draft`, each value
// at its address on the page and `was` beside it, what it was as it was changed. Opened with its page, and gone once
// nothing is open. Pure.
//   kind: layer
//   title: Draft of Night
//   set:
//     "[[plays/night]].parts.bass.knobs.cutoff": 0.6
//   was:
//     "[[plays/night]].parts.bass.knobs.cutoff": 0.4
import { apply, pathOfText, pathText, valueAt, type Change, type ChangePath } from '../changes';
import { tierPagesOf } from '../devices/tier-text';
import { auditionPageOf } from './audition';
import { setOf, setYaml, valueAddressOf } from './layer';
import { changesOfSet, setOfChanges, type LayerPage, type Library, type LibraryPage, type SetupChange } from './library';
import { readPage, writePage } from './page';
import type { YamlValue } from './yaml';

/** What of a page a draft keeps, by the word its changes are listed under, and where on the page that stands. */
const UNDER = {
  'its stage': '',
  'its mix': 'mix',
  'its audition': 'audition',
  'its recipe': 'recipe',
  'its controls': 'controls',
} as const;
export type DraftKind = keyof typeof UNDER;
export const isDraftKind = (kind: string): kind is DraftKind => Object.hasOwn(UNDER, kind);

/**
 * The place of the file a recipe's edit was made on: its page's `hash`, said in `was` alone. An edit is frames of that
 * file, so over another (the page bounced since) it is no edit.
 */
const FILE = 'hash';
/** The file a draft's changes were made on, where they say it. */
export const draftFile = (changes: readonly SetupChange[]): unknown => changes.find((c) => c.path === FILE)?.was;
/** A draft's changes without the file they were made on: what it sets. */
export const draftSet = (changes: readonly SetupChange[]): SetupChange[] => changes.filter((c) => c.path !== FILE);

/** What an address's place is of: a bundle's mix has `tracks` and a `gain`, a play's stage a `mix` with neither. */
export const draftKindOf = (place: string): DraftKind =>
  place === FILE
    ? 'its recipe'
    : /^mix\.(tracks|gain)(\.|$)/.test(place)
      ? 'its mix'
      : (/^(audition|recipe|controls)(\.|$)/.exec(place)?.[1] && (`its ${place.split('.')[0]}` as DraftKind)) || 'its stage';

/** A path of what changed as its place on the page. */
export const draftPlace = (kind: DraftKind, path: string): string => [UNDER[kind], path].filter(Boolean).join('.');

/** A place on the page as the path of what changed. */
export const draftPath = (kind: DraftKind, place: string): ChangePath => pathOfText(UNDER[kind] ? place.slice(UNDER[kind].length + 1) : place);

const BELOW = '/draft';

/** The page a page's draft is kept on, below it. */
export const draftName = (page: string): string => `${page}${BELOW}`;

/** Whether a page is a draft, and of which page: a layer that stands below it as `draft`. */
export const draftedBy = (page: LibraryPage): string | undefined => (page.kind === 'layer' && page.name.endsWith(BELOW) ? page.name.slice(0, -BELOW.length) : undefined);

/** Pages and those that belong to them, their auditions, their drafts and a device's pages kept as text (decisions 210, 211 and 221), which go where their pages go. */
export function withBelow(library: Library | null | undefined, pages: readonly LibraryPage[]): LibraryPage[] {
  const pageOf = (n: string) => library?.pages.get(n);
  const draftOf = (n: string) => [pageOf(draftName(n))].filter((p): p is LayerPage => p?.kind === 'layer');
  return [...new Set(pages.flatMap((p) => [p, ...[auditionPageOf(p.name, pageOf)].filter((x) => x !== undefined), ...draftOf(p.name), ...tierPagesOf(library, p.name)]))];
}

/** What a draft's page holds of the page it stands below, by what of it changed. */
export function draftOf(draft: LibraryPage, page: string): ReadonlyMap<DraftKind, readonly SetupChange[]> {
  const out = new Map<DraftKind, SetupChange[]>();
  for (const c of changesOfSet(draft.meta.set, draft.meta.was)) if (c.page === page) out.set(draftKindOf(c.path), [...(out.get(draftKindOf(c.path)) ?? []), c]);
  const file = setOf(draft.meta.was).set.find((s) => s.page === page && s.at === FILE);
  const recipe = out.get('its recipe');
  if (file && recipe) recipe.push({ page, path: FILE, was: file.value });
  return out;
}

const plain = (x: unknown): YamlValue | undefined => (x === undefined ? undefined : (JSON.parse(JSON.stringify(x)) as YamlValue));

/**
 * Open changes as a draft keeps them, each at its place. A change an address can't say, at a key with a dot in it, or
 * set to nothing where nothing is a value, is kept as the whole that holds it.
 */
export function draftChanges(
  kind: DraftKind,
  saved: unknown,
  now: unknown,
  changes: readonly Change[],
  placeOf: (path: string) => string = (p) => p,
  file?: string,
): SetupChange[] {
  const out = new Map<string, SetupChange>();
  for (const c of changes) {
    let path = c.path;
    const said = (p: ChangePath) => {
      const back = pathOfText(pathText(p));
      return back.length === p.length && back.every((k, i) => k === p[i]);
    };
    while (path.length && (!said(path) || valueAt(now, path) === null)) path = path.slice(0, -1);
    const place = draftPlace(kind, placeOf(pathText(path)));
    if (!place) continue;
    const [value, was] = [plain(valueAt(now, path)), plain(valueAt(saved, path))];
    out.set(place, { page: c.page, path: place, ...(value !== undefined ? { value } : {}), ...(was !== undefined && was !== null ? { was } : {}) });
  }
  // (a whole kept says what was changed inside it)
  const said = [...out.values()].filter((c) => ![...out.keys()].some((k) => c.path.startsWith(`${k}.`)));
  return said.length && file !== undefined ? [...said, { page: said[0]!.page, path: FILE, was: file }] : said;
}

/** A draft's changes laid over what the page saved; one whose place the page no longer has is passed by. */
export function overDraft<T>(kind: DraftKind, saved: T, changes: readonly SetupChange[], pathOf: (place: string) => ChangePath | undefined = (p) => draftPath(kind, p)): T {
  const picked = draftSet(changes).flatMap((c) => {
    const path = pathOf(c.path);
    if (!path) return [];
    const holder = valueAt(saved, path.slice(0, -1));
    const last = path.at(-1);
    const there = !path.length || (Array.isArray(holder) ? typeof last === 'number' && last < holder.length : typeof holder === 'object' && holder !== null);
    return there ? [{ page: c.page, path, was: c.was, now: c.value }] : [];
  });
  return apply(saved, picked);
}

/**
 * A draft's page with some of what it keeps written anew, each kind its changes (none: let go of), over what the page
 * (`was`) says besides; undefined where nothing would be left on it.
 */
export function draftText(of: { readonly name: string; readonly title: string }, kinds: ReadonlyMap<DraftKind, readonly SetupChange[]>, was?: string): string | undefined {
  const read = was === undefined ? undefined : readPage(was);
  const page = read && !('problems' in read) ? read : undefined;
  const { kind: _k, title, set: oldSet, was: oldWas, ...rest } = page?.frontmatter ?? {};
  // (another kind's values, and those it sets on other pages, stay)
  const others = (v: YamlValue | undefined) =>
    Object.fromEntries(
      Object.entries((v ?? {}) as { [key: string]: YamlValue }).filter(([key]) => {
        const to = valueAddressOf(key);
        return !to || to.page !== of.name || !kinds.has(draftKindOf(to.at));
      }),
    );
  const all = [...kinds.values()].flat();
  const mine = setOfChanges(draftSet(all));
  const files = setYaml(all.filter((c) => c.path === FILE).map((c) => ({ page: c.page, at: c.path, value: c.was as YamlValue })));
  const set = { ...others(oldSet), ...mine.set };
  const before = { ...others(oldWas), ...(mine.was ?? {}), ...files };
  if (!Object.keys(set).length && !Object.keys(rest).length && !page?.body.trim()) return undefined;
  const frontmatter = {
    kind: 'layer',
    title: title ?? `Draft of ${of.title}`,
    ...rest,
    ...(Object.keys(set).length ? { set } : {}),
    ...(Object.keys(before).length ? { was: before } : {}),
  };
  return writePage({ frontmatter, body: page?.body ?? '', fenced: true });
}
