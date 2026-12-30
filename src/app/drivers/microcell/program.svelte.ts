// An engine's program on a microcell device, edited live (cell-universe#301): what it holds read (SysEx 12) and known as
// read, so a preset kept from here keeps it and a load's Undo sends it back (decision 004); a factory preset read
// (SysEx 22) and set as values are, asked once with its Undo (decision 153); a kept preset page loaded as a setup's load
// is (decision 145), after what it overwrites was read.
import {
  driverOf,
  manifestOfDriver,
  presetDriver,
  presetFor,
  programControls,
  readDump,
  readValues,
  valuesMessages,
  type DevicePage,
  type LibraryPage,
  type Manifest,
} from '../../../core';
import { assignValues } from '../../assign.svelte';
import { devices } from '../../devices.svelte';
import { session } from '../../session.svelte';
import { setups } from '../../setups.svelte';
import { states } from '../../states.svelte';
import { channelsSet } from '../channels';

/** The manifest of a microcell device's page; none for another driver. */
// its driver's, so a driver learned from what its unit brought gives its own (decision 172)
export const manifestOf = (page: Pick<DevicePage, 'driver'>): Manifest | undefined => manifestOfDriver(driverOf(page.driver));

/** What the device holds read and known as read; the messages that set it (for a panel to take in), or why not. */
export async function readProgram(page: DevicePage): Promise<number[][] | string> {
  const m = manifestOf(page);
  if (!m) return `${page.title} isn’t a microcell device.`;
  const got = await devices.withLink(page, (link) => readValues(link));
  if (typeof got === 'string') return got;
  if (!got) return 'no values in half a second (SysEx 12): its firmware may be older';
  const messages = valuesMessages(m, got, channelsSet(page));
  states.read(page, messages);
  return messages;
}

/** An engine's factory preset read and set on it as values, asked once with its Undo; what happened, in words. */
export async function startFromFactory(page: DevicePage, engine: string, slot: number): Promise<string> {
  const m = manifestOf(page);
  const e = m?.engines.find((x) => x.id === engine);
  if (!m || !e) return `${page.title} has no engine ${engine}.`;
  // what it overwrites read first, so Undo has it
  const before = await readProgram(page);
  if (typeof before === 'string') return `Not set: ${before}.`;
  const dump = await devices.withLink(page, (link) => readDump(link, e.bank, slot));
  if (typeof dump === 'string') return `Not set: ${dump}.`;
  if (!dump) return `Not set: ${e.factory[slot] ?? `preset ${slot + 1}`} wasn’t given in half a second (SysEx 22).`;
  const values = Object.fromEntries(programControls(m, engine).flatMap((c) => (dump.has(c.nrpn!) ? [[c.id, dump.get(c.nrpn!)!] as const] : [])));
  const done = await assignValues(page, values);
  return typeof done === 'string' ? done : done.said;
}

/** The preset pages kept for this device's driver that set any of an engine's controls. */
export function presetsFor(page: DevicePage, engine: string): readonly LibraryPage[] {
  const m = manifestOf(page);
  const parameters = driverOf(page.driver)?.parameters ?? [];
  if (!m) return [];
  const ids = new Set(programControls(m, engine).map((c) => c.id));
  return session.pages.filter(
    (p) => presetDriver(p, (n) => session.library?.pages.get(n)) === page.driver && Object.keys(presetFor(p, parameters, page.name)).some((id) => ids.has(id)),
  );
}

/** A kept preset loaded as a setup's load is, after what it overwrites was read; what happened, in words. */
export async function loadPreset(page: DevicePage, preset: LibraryPage): Promise<string> {
  const before = await readProgram(page);
  if (typeof before === 'string') return `Not loaded: ${before}.`;
  return setups.load({ title: `${preset.title} on ${page.title}`, loads: [{ device: page.name, preset: preset.name }] });
}
