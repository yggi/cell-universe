// The NTS-1 digital kit mkII's driver (cell-universe#206): its jacks and clock, its parameters and remote control, its
// firmware releases.
import { driverPackage } from '../sdk';
import { NTS_1_MK2_DRIVER } from './driver';

export * from './driver';
export * from './parameters';
export * from './remote';
export { readNtsProgram, userUnits, type NtsProgram } from './program';
export { NTS_1_STAGE } from './stage';

/** What this folder gives the app (decision 144). */
export const NTS_1_PACKAGE = driverPackage({ id: 'nts-1', label: 'Korg NTS-1 digital kit mkII', drivers: [NTS_1_MK2_DRIVER] });
