// The MIDI channels a device's remote control was set to, part by part, kept in this browser by the device page's name:
// one place for the remote control that sets them, the log that names what it hears and a driver's store that plays on them.
import { channelsOf, type DevicePage, type RemoteControl } from '../../core';
import { keepJson, keptRecord } from '../kept';

const name = (page: Pick<DevicePage, 'name'>): string => `remote-control.${page.name}`;

/** The channels set for a device's parts, each its part's own where none was set or the one kept is out of range. */
export const channelsSet = (page: Pick<DevicePage, 'name'>, control: RemoteControl): Record<string, number> => channelsOf(control, keptRecord(name(page)));

/** The channels set for a device's parts, kept. */
export const keepChannels = (page: Pick<DevicePage, 'name'>, channels: Readonly<Record<string, number>>): void => keepJson(name(page), channels);
