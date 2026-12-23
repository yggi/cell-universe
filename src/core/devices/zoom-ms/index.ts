// Zoom's original MultiStomp pedals (decision 126, cell-universe#207): the family and its models' identities
// (`driver.ts`), the MS-70CDR's jacks (`jacks.ts`), its inside (`stage.ts`) and the patch it plays (`patch.ts`), its model (`model.ts`), its remote control (`remote.ts`) and face (`face.ts`).
import { driverPackage } from '../sdk';
import { MS_70CDR_DRIVER, ZOOM_MS_FAMILY } from './driver';

export { MS_70CDR_DRIVER, MS_INQUIRY, MS_70CDR_PATCH_READ, MS_70CDR_PROGRAM, readMs70cdr, readMs70cdrPatch, ZOOM_MS_FAMILY, ZOOM_MS_MODELS } from './driver';
export { MS_70CDR_JACKS } from './jacks';
export { MS_EFFECTS, msEffectName, msValues, readMsPatch, type MsPatch, type MsSlot } from './patch';
export { MS_70CDR_SLOTS, MS_70CDR_STAGE, msSlotId } from './stage';
export { MS_70CDR_DUMP, ms70cdrModel } from './model';
export { currentProgramRequest, MS_70CDR_CONTROL, MS_PEDAL } from './remote';
export { ms70cdrFace } from './face';

/** What this folder gives the app (decision 144): the family's one model with a driver so far. */
export const ZOOM_MS_PACKAGE = driverPackage({ id: 'zoom-ms', label: ZOOM_MS_FAMILY.label, drivers: [MS_70CDR_DRIVER] });
