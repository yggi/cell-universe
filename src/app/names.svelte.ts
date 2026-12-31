// What a device is called by, one place for every view (decision 212): its controls by its driver's names, the person's and
// its templates', its channels by its parts, read from its page as it is now on the channels set here; and what a message
// says in those names (`heardAs`), by the state the device is known to be in.
import {
  addressOf,
  channelWords,
  controlsOn,
  driverFor,
  heardAs,
  indexControls,
  learnedControls,
  midiPartsOf,
  templatesNamed,
  type Address,
  type ControlIndex,
  type DevicePage,
  type Driver,
  type HeardAs,
  type NamedControl,
} from '../core';
import { channelsSet } from './drivers/channels';
import { session } from './session.svelte';
import { parametersOf, states } from './states.svelte';
import { templates } from './templates.svelte';

export interface Named {
  readonly all: readonly NamedControl[];
  readonly index: ControlIndex;
}

/** A device page's controls: its driver's on the channels its parts were set to, the ones learned on it, and what its templates' controls send, named by template and control where nothing else names them. */
function read(page: DevicePage, driver: Driver | undefined, channels: Readonly<Record<string, number>>): Named {
  const held = templates.of(page);
  const all = [
    ...(driver ? controlsOn(driver, channels) : []),
    ...learnedControls(page.meta, channels),
    ...(held ? templatesNamed(held.templates, templates.trackChannels(page), driver?.templates?.label) : []),
  ];
  const parts = driver ? midiPartsOf(driver).map((p) => ({ part: p.label, channel: channels[p.id] ?? p.channel })) : [];
  return { all, index: indexControls(all, parts) };
}

/** Kept by the page as read, and read again where its driver, its channels or its templates are others: a knob turned asks a hundred times a second. */
const kept = new WeakMap<object, { readonly driver: Driver | undefined; readonly key: string; readonly named: Named }>();

/** A device page's controls and parts by name. */
export function namesOf(page: DevicePage): Named {
  const driver = driverFor(page);
  const channels = channelsSet(page);
  const held = templates.of(page);
  const key = `${JSON.stringify(channels)}|${held ? `${held.live}:${held.at ?? ''}:${held.templates.length}` : ''}`;
  const was = kept.get(page.meta);
  if (was && was.driver === driver && was.key === key) return was.named;
  const named = read(page, driver, channels);
  kept.set(page.meta, { driver, key, named });
  return named;
}

/** What a device names a control at an address (decision 027): its driver's, a learned one, a template's. */
export const controlNamed = (page: DevicePage, address: Address): NamedControl | undefined => namesOf(page).index.controls.get(addressOf(address));

const deviceNamed = (name: string): DevicePage | undefined => {
  const page = session.library?.pages.get(name);
  return page?.kind === 'device' ? (page as DevicePage) : undefined;
};

/** The part of a device a channel is, by the page's name; none for this computer or a channel it names nothing on. */
export function partOn(device: string, channel: number): string | undefined {
  const page = deviceNamed(device);
  return page && namesOf(page).index.parts.get(channel);
}

/** A channel of a device in words, `drums · ch 10`, or the several a crossing names. */
export const channelOf = (device: string, channel: number | readonly number[]): string => channelWords(channel, (n) => partOn(device, n));

/** A control change of a device by the name it has there, none where it has none. */
export function ccNamed(device: string, c: { readonly channel: number; readonly cc: number }): string | undefined {
  const page = deviceNamed(device);
  return page && controlNamed(page, { kind: 'cc', channel: c.channel, number: c.cc })?.name;
}

/** What a message to or from a device sets, by name and value, in the state it is known to be in. */
export const messageNamed = (page: DevicePage, data: ArrayLike<number>): HeardAs | undefined => heardAs(states.of(page), parametersOf(page), data, channelsSet(page));
