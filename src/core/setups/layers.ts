/**
 * A setup in layers (decisions 168 and 210): a setup page names what lies under it, `layers`, bottom first, and is
 * everything those say, then its own over them, as a driver is its layers over its hardware (decision 149). Each key folds by one rule (`SETUP_FOLD`);
 * each row remembers the layer it came from, so a page says which layer gave it and a change lands on this page. A
 * layer adds and replaces, never takes away: what must not be there is said with `absent`. Pure.
 */

import { isHost, type LibraryPage, type Route, type SetupAbsence, type SetupPage } from '../format/library';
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
  changes: (c) => `${c.page}#${c.path}`,
};

/** An absence's key: its device's name, or its route's ends and signal. */
export const absenceKey = (a: SetupAbsence): string => ('device' in a ? a.device : routeKey(a.route));

/** A setup folded: what it says with its layers, where each row came from, its layers bottom first, and what is wrong. */
export interface FoldedSetup {
  readonly setup: SetupPage;
  /** The layer each row came from, by the key it is under and its key there (`SETUP_KEYS`); `clock` under its own name. */
  readonly from: { readonly [K in FoldedKey]?: ReadonlyMap<string, string> };
  /** The setups and layer pages folded, by name, bottom first: those under it, then itself. */
  readonly layers: readonly string[];
  /** The plays among its layers and theirs, armed as it is loaded, in their order. */
  readonly armed: readonly string[];
  readonly problems: readonly string[];
}

/** What a layer page gives a setup: the values it sets. */
type Folds = Pick<SetupPage, 'name'> & Partial<Pick<SetupPage, FoldedKey>>;

/**
 * What stands under a setup, bottom first, ending with it (decisions 168 and 210): each of its `layers` in order, a setup
 * with all that stands under it, a layer page its values, a play armed; a page under it twice stands where it is lowest.
 * What stops it: a layer that is missing or can't be one, a loop, setups too deep.
 */
function layersUnder(page: SetupPage, pageOf: (name: string) => LibraryPage | undefined): { readonly chain: Folds[]; readonly armed: string[]; readonly problems: string[] } {
  const chain: Folds[] = [];
  const armed = new Set<string>();
  const problems: string[] = [];
  const open: string[] = [];
  const lay = (p: SetupPage) => {
    open.push(p.name);
    for (const name of p.layers ?? []) {
      const l = pageOf(name);
      if (open.includes(name)) problems.push(`${page.title}: its layers go round, back to ${name}`);
      else if (!l) problems.push(`${p.title}: its layer ${name} isn’t in the library`);
      else if (l.kind === 'setup') {
        if (open.length > BASE_DEPTH) problems.push(`${page.title}: more than ${BASE_DEPTH} setups stand under it`);
        else if (!chain.some((c) => c.name === name)) lay(l);
      } else if (l.kind === 'layer' || (l.kind === 'play' && l.set)) {
        // (a play that sets values besides, armed and laid)
        if (l.kind === 'play') armed.add(name);
        if (!chain.some((c) => c.name === name))
          chain.push({ name, changes: (l.set ?? []).map((s) => ({ page: s.page, path: s.at, ...(s.value !== null ? { value: s.value } : {}) })) });
      } else if (l.kind === 'device' || l.kind === 'repository') problems.push(`${p.title}: ${l.title} is a ${l.kind}, not a layer`);
      else armed.add(name);
    }
    open.pop();
    chain.push(p);
  };
  lay(page);
  return { chain, armed: [...armed], problems };
}

/**
 * A setup page with its layers folded under it (decisions 168 and 210), key by key (`SETUP_FOLD`), the page's name, title
 * and text its own. A page with no layers is itself, every row its own.
 */
export function foldSetup(page: SetupPage, pageOf: (name: string) => LibraryPage | undefined): FoldedSetup {
  const { chain, armed, problems } = layersUnder(page, pageOf);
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
  // (a route's ends among the devices of the layer that names it, so a lower one's device a page's route reaches is its too)
  const devices = (lists.devices as string[]).filter((d) => !isHost(d));
  const setup: SetupPage = { ...page, ...lists, devices, routes: lists.routes as Route[], ...(clock.value ? { clock: clock.value } : {}) } as SetupPage;
  return { setup, from, layers: chain.map((p) => p.name), armed, problems };
}

/** The layer a row of a folded setup came from, where it is a base's and not the page's own; undefined where it is its own. */
export function inheritedFrom<K extends FoldedKey>(folded: FoldedSetup, key: K, rowKey: string): string | undefined {
  const at = folded.from[key]?.get(rowKey);
  return at !== undefined && at !== folded.layers.at(-1) ? at : undefined;
}
