// This computer's driver (decisions 078 and 149): the computer the app runs on, its hardware and its layers, and what
// it says of its output (`driver.ts`).
export { COMPUTER_JACKS, LOCAL_DRIVER, LOCAL_LAYERS, isOwnInterface, outputRouting, playsFromUsb, type OutputRouting } from './driver';
import { driverPackage } from '../sdk';
import { LOCAL_DRIVER as DRIVER } from './driver';

/** What this folder gives the app (decision 144). */
export const LOCAL_PACKAGE = driverPackage({ id: 'local', label: 'This computer', drivers: [DRIVER] });
