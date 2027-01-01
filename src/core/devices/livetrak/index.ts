export * from './jacks';
export * from './driver';
export * from './mixer';
export * from './parameters';
export * from './settings';
export * from './dump';
export * from './model';
export * from './graph';
import { driverPackage } from '../sdk';
import { LIVETRAK_FAMILY, LIVETRAK_L6MAX_DRIVER, LIVETRAK_L6_DRIVER } from './driver';

/** What this folder gives the app (decision 144): the LiveTrak family's two models. */
export const LIVETRAK_PACKAGE = driverPackage({ id: 'livetrak', label: LIVETRAK_FAMILY.label, drivers: [LIVETRAK_L6MAX_DRIVER, LIVETRAK_L6_DRIVER] });
