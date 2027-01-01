/**
 * A device's knobs kept as a preset (decision 145): what its state knows of its driver's parameters (decision 074), heard,
 * sent, read or said and never assumed, of the parts chosen, kept as a page a setup loads (decision 074's `preset`). Its
 * page is a processor of its driver's engine, as the L6max's mixer preset is (decision 056): `engine` the driver's id,
 * `parameters` its values by id, `stream: audio` (the sound it shapes), `source` the device it was kept from, tagged
 * `device-preset`; from version 16 on a layer (decision 210), read in either form. The program its part
 * recalls (the parameter that `recalls`) is left out: a setup's `slot` recalls it before the preset, so a preset kept
 * on a program is loaded with that program's slot, and one kept on a patch beside that patch. Pure.
 */
import { DEVICE_PRESET_TAG, MIXER_PRESET_TAG, presetLayer } from '../format/layer';
import { linkTo, type LibraryPage } from '../format/library';
import type { YamlValue } from '../format/yaml';
import { driverOf, L6MAX_MIX, mixerNamed, type LiveTrakMixer } from '../devices';
import { partOfParameter, valueWords, type DeviceParameter, type ParameterState } from '../devices/state';

/** What a preset kept now holds: each known value of the parts chosen (every part where none are), recalls left out. */
export function presetOfState(state: ParameterState, parameters: readonly DeviceParameter[], parts?: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of parameters) {
    const k = state.values[p.id];
    if (!k || k.how === 'assumed' || p.recalls || p.address.kind === 'menu') continue;
    if (parts && !parts.includes(partOfParameter(p) ?? '')) continue;
    out[p.id] = k.value;
  }
  return out;
}

/** What each part's recall was known at when the preset was kept: its words, for the page's prose. */
export function recalledWords(state: ParameterState, parameters: readonly DeviceParameter[], parts?: readonly string[]): string[] {
  return parameters.flatMap((p) => {
    const k = state.values[p.id];
    if (!p.recalls || !k || (parts && !parts.includes(partOfParameter(p) ?? ''))) return [];
    return [`${p.name} ${valueWords(p, k.value)}`];
  });
}

/** A device preset's page: a layer over its device (decision 210); in a library before version 16 a processor of its driver's engine, its values by parameter id. */
export function devicePresetFrontmatter(o: {
  readonly title: string;
  readonly added: string;
  readonly driver: string;
  readonly device: string;
  readonly values: Readonly<Record<string, number>>;
  readonly tags?: readonly string[];
  readonly layered?: boolean;
}): { [key: string]: YamlValue } {
  const tags = [DEVICE_PRESET_TAG, ...(o.tags ?? []).filter((t) => t !== DEVICE_PRESET_TAG)];
  if (o.layered) return presetLayer({ ...o, tags: [...new Set([...tags, o.driver])] });
  return {
    kind: 'processor',
    title: o.title,
    tags,
    added: o.added,
    engine: o.driver,
    // what it shapes: the sound the device makes, as the L6max's mixer preset's is
    stream: 'audio',
    source: linkTo(o.device),
    parameters: { ...o.values },
  };
}

/** The device a preset's page was kept from: the one page a layer sets, a processor page's `source`. */
export function presetDevice(page: LibraryPage): string | undefined {
  if (page.kind !== 'layer') return page.source && 'page' in page.source ? page.source.page : undefined;
  const pages = new Set(page.set.map((s) => s.page));
  return pages.size === 1 ? [...pages][0] : undefined;
}

/** The driver a preset's page is for: a processor page's engine; a layer's device's, else, where that page is gone, the one its tags name. */
export function presetDriver(page: LibraryPage, pageOf: (name: string) => LibraryPage | undefined): string | undefined {
  if (page.kind === 'processor') return page.engine;
  if (page.kind !== 'layer') return undefined;
  const device = pageOf(presetDevice(page) ?? '');
  return device?.kind === 'device' ? device.driver : page.tags.find((t) => driverOf(t));
}

/** Whether a page is a device preset (of a driver, where one is asked for): tagged so, a processor of its engine or a layer over its device. */
export const isDevicePreset = (page: LibraryPage, driver?: string, pageOf: (name: string) => LibraryPage | undefined = () => undefined): boolean =>
  (page.kind === 'processor' || page.kind === 'layer') && page.tags.includes(DEVICE_PRESET_TAG) && (driver === undefined || presetDriver(page, pageOf) === driver);

/** Whether a page is a preset of a LiveTrak's mixer (decision 056): a processor of its engine, or a layer tagged so. */
export const isMixerPreset = (page: LibraryPage): boolean =>
  (page.kind === 'processor' && !!mixerNamed(page.engine)) || (page.kind === 'layer' && page.tags.includes(MIXER_PRESET_TAG));

/** The mixer a mixer preset is for, by its engine or its device; the L6max's where neither says, the one there was before decision 227. */
export const mixerOfPreset = (page: LibraryPage, pageOf: (name: string) => LibraryPage | undefined): LiveTrakMixer => mixerNamed(presetDriver(page, pageOf)) ?? L6MAX_MIX;

/**
 * A title no page in a folder has (`Bass`, then `Bass 2`, `Bass 3`): two pages of one folder never share a title, so a
 * list, a picker or a link by title names one page.
 */
export function freeTitle(title: string, folder: string, pages: Iterable<Pick<LibraryPage, 'name' | 'title'>>): string {
  const taken = new Set<string>();
  for (const p of pages) if (p.name.startsWith(folder) && !p.name.slice(folder.length).includes('/')) taken.add(p.title.trim().toLowerCase());
  const base = title.trim();
  let t = base;
  for (let i = 2; taken.has(t.toLowerCase()); i++) t = `${base} ${i}`;
  return t;
}
