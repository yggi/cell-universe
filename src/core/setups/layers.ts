/**
 * A setup in layers (decision 168): a setup page names another as its `base`, and is everything that one says, then its
 * own over it, as a driver is its layers over its hardware (decision 149). Each key folds by one rule (`SETUP_FOLD`);
 * each row remembers the layer it came from, so a page says which layer gave it and a change lands on this page. A
 * layer adds and replaces, never takes away: what must not be there is said with `absent`. Pure.
 */

import { isHost, type Route, type SetupAbsence, type SetupPage } from '../format/library';
import { foldList, foldOne, type FoldRule } from '../layers';

/** At most this many setups stand under a page; a deeper chain is named a problem, as a loop is. */
export const BASE_DEPTH = 8;

/** The keys of a setup that fold, each with its rule. */
export const SETUP_FOLD = {
  devices: 'by-key',
  routes: 'by-key',
  places: 'by-key',
  modes: 'by-key',
  loads: 'by-key',
  clock: 'one',
  patch: 'by-key',
  controls: 'by-key',
  absent: 'by-key',
  ranges: 'by-key',
  changes: 'by-key',
  stage: 'by-key',
} as const satisfies Readonly<Record<string, FoldRule>>;

export type FoldedKey = keyof typeof SETUP_FOLD;

const routeKey = (r: Pick<Route, 'from' | 'to' | 'signal'> & { readonly out?: string; readonly in?: string }) => `${r.signal}:${r.from}>${r.to}:${r.out ?? ''}>${r.in ?? ''}`;

/** The key a row of a setup is known by across its layers, by the setup's key it is under. */
export const SETUP_KEYS: { readonly [K in Exclude<FoldedKey, 'clock'>]: (x: NonNullable<SetupPage[K]>[number]) => string } = {
  devices: (d) => d,
  routes: routeKey,
  places: (p) => p.node,
  modes: (m) => `${m.device}:${m.jack}`,
  loads: (l) => `${l.device}:${l.part ?? ''}`,
  patch: (r) => `${r.from}>${r.to}`,
  controls: (c) => `${c.from}:${c.channel}:${c.cc}`,
  absent: (a) => absenceKey(a),
  ranges: (r) => `${r.device}:${r.between ? 'between' : r.parameter}`,
  changes: (c) => `${c.page}#${c.of}#${c.path}`,
  stage: (s) => s,
};

/** An absence's key: its device's name, or its route's ends and signal. */
export const absenceKey = (a: SetupAbsence): string => ('device' in a ? a.device : routeKey(a.route));

/** A setup folded: what it says with its bases, where each row came from, its layers bottom first, and what is wrong. */
export interface FoldedSetup {
  readonly setup: SetupPage;
  /** The layer each row came from, by the key it is under and its key there (`SETUP_KEYS`); `clock` under its own name. */
  readonly from: { readonly [K in FoldedKey]?: ReadonlyMap<string, string> };
  /** The setups folded, by name, bottom first: its bases, then itself. */
  readonly layers: readonly string[];
  readonly problems: readonly string[];
}

/** The chain of setups under a page, bottom first, ending with it, and what stops it: a base that isn't a setup, a loop, a chain too deep. */
export function baseChain(page: SetupPage, pageOf: (name: string) => SetupPage | undefined): { readonly chain: SetupPage[]; readonly problems: string[] } {
  const chain: SetupPage[] = [page];
  const problems: string[] = [];
  let at = page;
  while (at.base) {
    if (chain.some((p) => p.name === at.base)) {
      problems.push(`${page.title}: its bases go round, back to ${at.base}`);
      break;
    }
    if (chain.length > BASE_DEPTH) {
      problems.push(`${page.title}: more than ${BASE_DEPTH} setups stand under it`);
      break;
    }
    const base = pageOf(at.base);
    if (!base) {
      problems.push(`${at.title}: its base ${at.base} is no setup of the library`);
      break;
    }
    chain.unshift(base);
    at = base;
  }
  return { chain, problems };
}

/**
 * A setup page with its bases folded under it (decision 168), key by key (`SETUP_FOLD`), the page's name, title and
 * text its own. A page with no base is itself, every row its own.
 */
export function foldSetup(page: SetupPage, pageOf: (name: string) => SetupPage | undefined): FoldedSetup {
  const { chain, problems } = baseChain(page, pageOf);
  const from: { [K in FoldedKey]?: ReadonlyMap<string, string> } = {};
  const lists: Record<string, unknown> = {};
  for (const k of Object.keys(SETUP_KEYS) as (keyof typeof SETUP_KEYS)[]) {
    const f = foldList(
      chain.map((p) => ({ layer: p.name, items: p[k] as readonly unknown[] | undefined })),
      SETUP_KEYS[k] as (x: unknown) => string,
    );
    from[k] = f.from;
    if (f.items.length || k === 'devices' || k === 'routes') lists[k] = f.items;
  }
  const clock = foldOne(chain.map((p) => ({ layer: p.name, value: p.clock })));
  if (clock.from) from.clock = new Map([['clock', clock.from]]);
  // (a route's ends among the devices of the layer that names it, so a base's device a page's route reaches is its too)
  const devices = (lists.devices as string[]).filter((d) => !isHost(d));
  const { base: _, ...own } = page;
  const setup: SetupPage = {
    ...own,
    ...(page.base ? { base: page.base } : {}),
    ...lists,
    devices,
    routes: lists.routes as Route[],
    ...(clock.value ? { clock: clock.value } : {}),
  } as SetupPage;
  if (!clock.value) delete (setup as { clock?: unknown }).clock;
  return { setup, from, layers: chain.map((p) => p.name), problems };
}

/** The layer a row of a folded setup came from, where it is a base's and not the page's own; undefined where it is its own. */
export function inheritedFrom<K extends FoldedKey>(folded: FoldedSetup, key: K, rowKey: string): string | undefined {
  const at = folded.from[key]?.get(rowKey);
  return at !== undefined && at !== folded.layers.at(-1) ? at : undefined;
}
