// A layer's page (decision 210): values laid over other pages while it is on, each at an address, the page they are set
// on and where in it. A device preset is one, its values at its device's parameters.
//   kind: layer
//   set:
//     "[[devices/l6max]].level-1": 96
//     "[[devices/l6max]].aux-1-1": 32
import { changesOfSet, linkedPage, linkTo, rewrite, setOfChanges, setupChangesOf, type SetupChange } from './library';
import { readPage, writePage } from './page';
import type { YamlValue } from './yaml';

/** A value a layer sets: on which page, where in it (a device's parameter by its driver's id), and to what. */
export interface SetValue {
  readonly page: string;
  readonly at: string;
  readonly value: YamlValue;
}

/** An address as a page writes it: `[[devices/l6max]].level-1`. */
export const valueAddress = (page: string, at: string): string => `${linkTo(page)}.${at}`;

/** An address read: its page, and the place in it past the first dot, a parameter's own dots kept; undefined where it is none. */
export function valueAddressOf(text: string): { readonly page: string; readonly at: string } | undefined {
  const end = text.indexOf(']].');
  const page = end < 0 ? undefined : linkedPage(text.slice(0, end + 2));
  const at = text.slice(end + 3);
  return page && at ? { page, at } : undefined;
}

const isMap = (v: unknown): v is { readonly [key: string]: YamlValue } => !!v && typeof v === 'object' && !Array.isArray(v);

/** What a page's `set` says, in its order, and the keys in it that are no address. */
export function setOf(v: unknown): { readonly set: readonly SetValue[]; readonly unread: readonly string[] } {
  const set: SetValue[] = [];
  const unread: string[] = [];
  for (const [key, value] of Object.entries(isMap(v) ? v : {})) {
    const to = valueAddressOf(key);
    if (to) set.push({ ...to, value });
    else unread.push(key);
  }
  return { set, unread };
}

/** Values as a page's `set` writes them. */
export const setYaml = (set: readonly SetValue[]): { [key: string]: YamlValue } => Object.fromEntries(set.map((s) => [valueAddress(s.page, s.at), s.value]));

/** Whether two values are set at one address. */
export const sameAddress = (a: Pick<SetupChange, 'page' | 'path'>, b: Pick<SetupChange, 'page' | 'path'>): boolean => a.page === b.page && a.path === b.path;

/** Values laid on those there already: one set again is set to the new, what it was as first set kept. */
export function laidOn(there: readonly SetupChange[], changes: readonly SetupChange[]): SetupChange[] {
  const again = (c: SetupChange) => changes.find((x) => sameAddress(x, c));
  return [
    ...there.map((c) => {
      const to = again(c);
      if (!to) return c;
      const was = c.was ?? to.was;
      return { page: c.page, path: c.path, ...(to.value !== undefined ? { value: to.value } : {}), ...(was !== undefined ? { was } : {}) };
    }),
    ...changes.filter((c) => !there.some((x) => sameAddress(x, c))),
  ];
}

/** A layer's page's `set` and `was`, its values laid over by `change`; each absent where it would be empty. */
export function setKeys(
  meta: Readonly<Record<string, unknown>>,
  change: (there: readonly SetupChange[]) => readonly SetupChange[],
): { readonly set?: YamlValue; readonly was?: YamlValue } {
  const all = change(changesOfSet(meta.set, meta.was));
  return all.length ? setOfChanges(all) : {};
}

/**
 * What a preset's page gives a device's parameters by their ids, in either way it is written: a layer's values (decision
 * 210), else a processor page's `parameters` (until version 16). A layer gives a device it names that device's; it gives
 * another only what a preset (`tagged`) sets on the one page it names, since a preset kept from one is opened on its like.
 */
export function givenBy(meta: Readonly<Record<string, unknown>>, device?: string): Readonly<Record<string, unknown>> {
  if (meta.kind !== 'layer') return isMap(meta.parameters) ? meta.parameters : {};
  const { set } = setOf(meta.set);
  const pages = new Set(set.map((s) => s.page));
  const tagged = Array.isArray(meta.tags) && PRESET_TAGS.some((t) => (meta.tags as unknown[]).includes(t));
  const from = device !== undefined && pages.has(device) ? device : tagged && pages.size === 1 ? [...pages][0] : undefined;
  return Object.fromEntries(set.filter((s) => s.page === from).map((s) => [s.at, s.value]));
}

/** What tags a device's preset (decision 145), and the L6max's mixer's (decision 056). */
export const DEVICE_PRESET_TAG = 'device-preset';
export const MIXER_PRESET_TAG = 'mixer-preset';
const PRESET_TAGS: readonly string[] = [DEVICE_PRESET_TAG, MIXER_PRESET_TAG];

/** A preset's page as a layer: its values set on the device it is kept from. */
export const presetLayer = (o: {
  readonly title: string;
  readonly added: string;
  readonly tags: readonly string[];
  readonly device: string;
  readonly values: Readonly<Record<string, number>>;
}): { [key: string]: YamlValue } => ({
  kind: 'layer',
  title: o.title,
  tags: o.tags,
  added: o.added,
  set: setYaml(Object.entries(o.values).map(([at, value]) => ({ page: o.device, at, value }))),
});

/**
 * A library's preset pages written as layers, a part of version 16 (decision 210): each processor page tagged a preset,
 * its `parameters` set on the device its `source` names, else on the library's one device of its driver; one whose device
 * can't be told stays as it is, read as before. Its driver's id joins its tags. The files to write.
 */
export function presetsAsLayers(texts: Readonly<Record<string, string>>): { path: string; data: string }[] {
  const pages = Object.entries(texts).flatMap(([path, text]) => {
    const page = readPage(text);
    return 'problems' in page ? [] : [{ path, page, fm: page.frontmatter }];
  });
  const devices = pages.filter((p) => p.fm.kind === 'device').map((p) => ({ name: p.path.replace(/\.md$/, ''), driver: p.fm.driver }));
  return pages.flatMap(({ path, page, fm }) => {
    const tags = Array.isArray(fm.tags) ? (fm.tags as readonly YamlValue[]) : [];
    if (fm.kind !== 'processor' || !isMap(fm.parameters) || !PRESET_TAGS.some((t) => tags.includes(t))) return [];
    const source = typeof fm.source === 'string' ? devices.find((d) => d.name === linkedPage(fm.source as string)) : undefined;
    // (a mixer preset's engine is the mixer's name, not its driver's id: decision 056)
    const like = devices.filter((d) => typeof d.driver === 'string' && (d.driver === fm.engine || (tags.includes(MIXER_PRESET_TAG) && d.driver === `zoom-${String(fm.engine)}`)));
    const device = source ?? (like.length === 1 ? like[0] : undefined);
    if (!device) return [];
    const next: { [key: string]: YamlValue } = {};
    for (const [k, v] of Object.entries(fm)) {
      if (k === 'kind') next.kind = 'layer';
      else if (k === 'tags') next.tags = typeof device.driver === 'string' && !tags.includes(device.driver) ? [...tags, device.driver] : tags;
      else if (k === 'parameters') next.set = setYaml(Object.entries(fm.parameters as object).map(([at, value]) => ({ page: device.name, at, value: value as YamlValue })));
      else if (k !== 'engine' && k !== 'stream' && (k !== 'source' || !source)) next[k] = v;
    }
    return [{ path, data: writePage({ ...page, frontmatter: next }) }];
  });
}

/**
 * A library's setups written with their layers, a part of version 16 (decision 210): `base` and `stage` become `layers`,
 * `changes` the values in `set`, each place as `placeOf` says it, and `was`, what each was when kept. The files to write.
 */
export function setupsAsLayers(texts: Readonly<Record<string, string>>, placeOf: (page: string, path: string) => string = (_, path) => path): { path: string; data: string }[] {
  const OLD = ['base', 'stage', 'changes'];
  return Object.entries(texts).flatMap(([path, text]) => {
    const page = readPage(text);
    if ('problems' in page || page.frontmatter.kind !== 'setup' || !OLD.some((k) => page.frontmatter[k] !== undefined)) return [];
    const fm = page.frontmatter;
    const linksIn = (v: YamlValue | undefined) => [v ?? []].flat().filter((l): l is string => typeof l === 'string' && linkedPage(l) !== undefined);
    const layers = [...new Set([...linksIn(fm.base), ...linksIn(fm.stage), ...linksIn(fm.layers)])];
    const old = setOfChanges(setupChangesOf(fm.changes, linkedPage).map((c) => ({ ...c, path: placeOf(c.page, c.path) })));
    const set = { ...old.set, ...(isMap(fm.set) ? fm.set : {}) };
    const was = { ...old.was, ...(isMap(fm.was) ? fm.was : {}) };
    const kept = Object.fromEntries(Object.entries(fm).filter(([k]) => ![...OLD, 'layers', 'set', 'was'].includes(k)));
    const next: { [key: string]: YamlValue } = {
      ...kept,
      ...(layers.length ? { layers } : {}),
      ...(Object.keys(set).length ? { set } : {}),
      ...(Object.keys(was).length ? { was } : {}),
    };
    return [{ path, data: writePage({ ...page, frontmatter: next }) }];
  });
}

/** A library's plays written as layers, a part of version 16 (decision 210): their `kind`, and `parts` where a play has none, since they say which layer is a play. The files to write. */
export function playsAsLayers(texts: Readonly<Record<string, string>>): { path: string; data: string }[] {
  return Object.entries(texts).flatMap(([path, text]) => {
    const page = readPage(text);
    if ('problems' in page || page.frontmatter.kind !== 'play') return [];
    const data = rewrite(text, 'kind', () => 'layer');
    if (page.frontmatter.parts !== undefined && data !== undefined) return [{ path, data }];
    return [{ path, data: writePage({ ...page, frontmatter: { ...page.frontmatter, kind: 'layer', parts: [] } }) }];
  });
}
