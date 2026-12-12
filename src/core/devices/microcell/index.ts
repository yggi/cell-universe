// Devices running yggi/microcell firmware (decision 157): the family, ChromaField its first model (`driver.ts`), its
// manifest as kept here (`manifest.ts`), the parameters read from it (`parameters.ts`), the control protocol
// (`protocol.ts`) and its model (`model.ts`).
import { driverPackage } from '../sdk';
import { CHROMAFIELD_DRIVER, MICROCELL_FAMILY_HW } from './driver';

export { CHROMAFIELD_DRIVER, CHROMAFIELD_LINE, CHROMAFIELD_STOCK, MICROCELL_FAMILY_HW, readChromafield } from './driver';
export { CHROMAFIELD_MANIFEST, CHROMAFIELD_MANIFEST_TEXT, MICROCELL_COMMIT, type Manifest, type ManifestControl, type ManifestEngine } from './manifest';
export { chromaParameters, chromaParts, fromWire, toWire, WIRE_MAX } from './parameters';
export { CMD, fnv1a, readChunk, readHello, readManifestText, request } from './protocol';
export { chromafieldModel } from './model';

/** What this folder gives the app (decision 144). */
export const MICROCELL_PACKAGE = driverPackage({ id: 'microcell', label: MICROCELL_FAMILY_HW.label, drivers: [CHROMAFIELD_DRIVER] });
