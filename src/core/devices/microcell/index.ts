// Devices running yggi/microcell firmware (decision 157): the family, ChromaField and ChipCell its models (`driver.ts`),
// their manifests as kept here (`manifest.ts`), the parameters read from them (`parameters.ts`), the control protocol
// (`protocol.ts`) and their models (`model.ts`).
import { driverPackage } from '../sdk';
import { CHIPCELL_DRIVER, CHROMAFIELD_DRIVER, MICROCELL_FAMILY_HW } from './driver';

export { CHIPCELL_DRIVER, CHIPCELL_LINE, CHROMAFIELD_DRIVER, CHROMAFIELD_LINE, MICROCELL_FAMILY_HW, readChipcell, readChromafield } from './driver';
export {
  CHIPCELL_MANIFEST,
  CHIPCELL_MANIFEST_TEXT,
  CHROMAFIELD_MANIFEST,
  CHROMAFIELD_MANIFEST_TEXT,
  MICROCELL_COMMIT,
  type Manifest,
  type ManifestControl,
  type ManifestEngine,
} from './manifest';
export { chromaParameters, chromaParts, fromWire, toWire, WIRE_MAX } from './parameters';
export { CMD, fnv1a, readChunk, readHello, readManifestText, request } from './protocol';
export { chipcellModel, chromafieldModel } from './model';

/** What this folder gives the app (decision 144). */
export const MICROCELL_PACKAGE = driverPackage({ id: 'microcell', label: MICROCELL_FAMILY_HW.label, drivers: [CHROMAFIELD_DRIVER, CHIPCELL_DRIVER] });
