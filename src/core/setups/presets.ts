/**
 * A device's knobs kept as a preset (decision 145): what its state knows of its driver's parameters (decision 074), heard,
 * sent, read or said and never assumed, of the parts chosen, kept as a page a setup loads (decision 074's `preset`). Its
 * page is a processor of its driver's engine, as the L6max's mixer preset is (decision 056): `engine` the driver's id,
 * `parameters` its values by id, `stream: audio` (the sound it shapes), `source` the device it was kept from, tagged
 * `device-preset`. The program its part
 * recalls (the parameter that `recalls`) is left out: a setup's `slot` recalls it before the preset, so a preset kept
 * on a program is loaded with that program's slot, and one kept on a patch beside that patch. Pure.
 */
import { linkTo, type LibraryPage } from '../format/library';
import type { YamlValue } from '../format/yaml';
import { partOfParameter, valueWords, type DeviceParameter, type ParameterState } from '../devices/state';

export const DEVICE_PRESET_TAG = 'device-preset';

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

/** A device preset's page: a processor of its driver's engine, its values by parameter id, linked to its device. */
export function devicePresetFrontmatter(o: {
  readonly title: string;
  readonly added: string;
  readonly driver: string;
  readonly device: string;
  readonly values: Readonly<Record<string, number>>;
  readonly tags?: readonly string[];
}): { [key: string]: YamlValue } {
  return {
    kind: 'processor',
    title: o.title,
    tags: [DEVICE_PRESET_TAG, ...(o.tags ?? []).filter((t) => t !== DEVICE_PRESET_TAG)],
    added: o.added,
    engine: o.driver,
    // what it shapes: the sound the device makes, as the L6max's mixer preset's is
    stream: 'audio',
    source: linkTo(o.device),
    parameters: { ...o.values },
  };
}

/** Whether a page is a device preset of a driver: a processor of its engine, tagged so. */
export const isDevicePreset = (page: LibraryPage, driver?: string): boolean =>
  page.kind === 'processor' && page.tags.includes(DEVICE_PRESET_TAG) && (driver === undefined || (page as { engine?: string }).engine === driver);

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
