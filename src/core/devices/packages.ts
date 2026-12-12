/**
 * The registry (decision 144): every driver package the app knows, each by its folder's `index.ts`, and the drivers of
 * the framework itself (the soundcard, the generic MIDI device, the planned). The one place a driver's
 * folder is named; a new driver is a line here. Pure.
 */
import { SOUNDCARD_DRIVER } from './audio';
import type { Driver } from './driver';
import { GENERIC_MIDI_DRIVER } from './generic';
import type { DriverPackage } from './package';
import { PLANNED } from './planned';
import { CIRCUIT_TRACKS_PACKAGE } from './circuit-tracks/index';
import { EP_133_PACKAGE } from './ep-133/index';
import { LIVETRAK_PACKAGE } from './livetrak/index';
import { LOCAL_PACKAGE } from './local/index';
import { MICROCELL_PACKAGE } from './microcell/index';
import { NTS_1_PACKAGE } from './nts-1/index';
import { ZOOM_MS_PACKAGE } from './zoom-ms/index';

export const DRIVER_PACKAGES: readonly DriverPackage[] = [
  CIRCUIT_TRACKS_PACKAGE,
  EP_133_PACKAGE,
  LIVETRAK_PACKAGE,
  MICROCELL_PACKAGE,
  NTS_1_PACKAGE,
  ZOOM_MS_PACKAGE,
  LOCAL_PACKAGE,
];

/** Every driver: the packages', in their order, then the framework's, the generic and the planned last. */
export const DRIVERS: readonly Driver[] = [...DRIVER_PACKAGES.flatMap((p) => p.drivers), SOUNDCARD_DRIVER, GENERIC_MIDI_DRIVER, ...PLANNED];
