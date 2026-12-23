// The EP-133's driver (decisions 013, 020, 021 and 047): its reads and pulls (`driver.ts`), its face (`face.ts`) and its
// remote control (`remote.ts`).
export { EP_133_DRIVER, ep133Slot, readEp133, readSounds } from './driver';
export { EP133_CCS, EP133_GROUP_NOTES, EP133_GROUPS, EP133_PAD_LABELS, EP133_PAD_OFFSETS, ep133Face, ep133Panel, groupPads, type Ep133Group } from './face';
export { EP_133_CONTROL } from './remote';
export * from './jacks';
export { EP133_PARAMETERS } from './parameters';
export { EP_133_STAGE } from './stage';
export { ep133Model, type Ep133Pads, type Ep133Sound } from './model';
import { driverPackage } from '../sdk';
import { EP_133_DRIVER as DRIVER } from './driver';

/** What this folder gives the app (decision 144). */
export const EP_133_PACKAGE = driverPackage({ id: 'ep-133', label: 'Teenage Engineering EP-133 K.O. II', drivers: [DRIVER] });
