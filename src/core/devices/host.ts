/**
 * What this computer's browser offers a driver (cell-universe#80): the APIs it has, by the names drivers need them by,
 * and the browser and platform, read by `src/web/local/host.ts`. A capability that needs an API this browser lacks is
 * shown with that reason, never tried. Pure: the web reads, core words.
 */
import type { Fact } from './driver';

export const HOST_APIS = ['midi', 'audio-in', 'audio-out-choice', 'folder', 'usb', 'serial', 'hid'] as const;
export type HostApi = (typeof HOST_APIS)[number];

/** Each API in words: what it is, and what it is for here. */
export const HOST_WORDS: Readonly<Record<HostApi, { readonly label: string; readonly for: string }>> = {
  midi: { label: 'Web MIDI', for: 'the devices found on their MIDI ports, read and played' },
  'audio-in': { label: 'Audio inputs', for: 'takes recorded, a setup’s wires listened to' },
  'audio-out-choice': { label: 'An output of its choice', for: 'what the app plays sent to an interface chosen here (setSinkId)' },
  folder: { label: 'A folder of the desktop', for: 'the library mirrored to a folder (File System Access)' },
  usb: { label: 'WebUSB', for: 'a firmware flashed by a route its maker opens (decision 075)' },
  serial: { label: 'Web Serial', for: 'a firmware flashed over a serial port (decision 075)' },
  hid: { label: 'WebHID', for: 'a device that speaks HID' },
};

/** This computer's browser as read: each API present or not, the browser and the platform in words, a touch screen. */
export interface Host {
  readonly apis: Readonly<Record<HostApi, boolean>>;
  readonly browser: string;
  readonly platform: string;
  readonly touch: boolean;
}

/** The computer's facts, as a device's are shown: the browser, the platform, then each API present or missing. */
export function hostFacts(host: Host): Fact[] {
  return [
    { label: 'Browser', value: host.browser },
    { label: 'Platform', value: `${host.platform}${host.touch ? ', touch' : ''}` },
    ...HOST_APIS.map((a) => ({ label: HOST_WORDS[a].label, value: host.apis[a] ? 'yes' : 'no' })),
  ];
}

/** The APIs among `needs` this browser lacks, in words, for the reason a capability can't be used here. */
export function unmet(needs: readonly HostApi[] | undefined, host: Host): string[] {
  return (needs ?? []).filter((a) => !host.apis[a]).map((a) => HOST_WORDS[a].label);
}
