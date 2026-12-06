// The MIDI channels a device's parts were set to, kept in this browser by the device page's name: one place for the
// remote control and the L6max's mixer that set them, the log that names what it hears and a driver's store that plays
// on them. Kept before as `remote-control.<page>` (a remote control's parts) and `channel.<page>` (the mixer's one).
import { channelsFor, driverOf, midiPartsOf, type DevicePage, type Driver } from '../../core';
import { keepJson, keptJson, keptRecord } from '../kept';

const name = (page: Pick<DevicePage, 'name'>): string => `channels.${page.name}`;

/** What was kept for a page, under its key now or either before. */
function kept(page: Pick<DevicePage, 'name'>, driver: Driver): Record<string, unknown> {
  const now = keptJson(name(page));
  if (now && typeof now === 'object' && !Array.isArray(now)) return now as Record<string, unknown>;
  const remote = keptRecord(`remote-control.${page.name}`);
  if (Object.keys(remote).length) return remote;
  const one = keptRecord(`channel.${page.name}`).channel;
  const first = midiPartsOf(driver)[0];
  return one !== undefined && first ? { [first.id]: one } : {};
}

/** The channels set for a device's parts, each its part's own where none was set or the one kept is out of range. */
export function channelsSet(page: Pick<DevicePage, 'name' | 'driver'>): Record<string, number> {
  const driver = driverOf(page.driver);
  return driver ? channelsFor(driver, kept(page, driver)) : {};
}

/** The channels set for a device's parts, kept. */
export const keepChannels = (page: Pick<DevicePage, 'name'>, channels: Readonly<Record<string, number>>): void => keepJson(name(page), channels);
