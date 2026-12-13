// Devices running yggi/microcell firmware (decision 157): the family, ChromaField, ChipCell and SoundPal Color its models
// (`driver.ts`), their manifests as kept here (`manifest.ts`), the parameters read from them (`parameters.ts`), the
// inputs and routes of a model with input modules (`routes.ts`, decision 159), the control protocol (`protocol.ts`) and
// their models (`model.ts`); their releases on microcell's Pages (`feed.ts`) and an update sent over SysEx (`update.ts`,
// decision 161).
import { driverPackage } from '../sdk';
import { CHIPCELL_DRIVER, CHROMAFIELD_DRIVER, MICROCELL_FAMILY_HW, SOUNDPAL_DRIVER } from './driver';
import { CHIPCELL_MANIFEST, CHROMAFIELD_MANIFEST, SOUNDPAL_MANIFEST, type Manifest } from './manifest';

export {
  CHIPCELL_DRIVER,
  CHIPCELL_LINE,
  CHROMAFIELD_DRIVER,
  CHROMAFIELD_LINE,
  MICROCELL_FAMILY_HW,
  readChipcell,
  readChromafield,
  readSoundpal,
  SOUNDPAL_DRIVER,
  SOUNDPAL_LINE,
} from './driver';
export {
  CHIPCELL_MANIFEST,
  CHIPCELL_MANIFEST_TEXT,
  CHROMAFIELD_MANIFEST,
  CHROMAFIELD_MANIFEST_TEXT,
  MICROCELL_COMMIT,
  SOUNDPAL_MANIFEST,
  SOUNDPAL_MANIFEST_TEXT,
  type Manifest,
  type ManifestControl,
  type ManifestEngine,
  type ManifestInput,
  type ManifestRoute,
  type RouteTarget,
} from './manifest';
export { microcellControl, MICROCELL_DRUMS, MUSIC_PORT, programControls, programPanel } from './remote';
export { chromaParameters, chromaParts, fromWire, toWire, WIRE_MAX } from './parameters';
export { joinUrl, MICROCELL_FLASHER, MICROCELL_KEYS, MICROCELL_RELEASES, microcellOffers, offersOf, readIndex, readRelease, type PagesIndex, type PagesRelease } from './feed';
export { appDescription, CHUNK, confirmUpdate, pack7, parseReply, sendUpdate, unpack7, updateStatus, UPDATE, UPDATE_REASONS, WINDOW } from './update';
export { CMD, fnv1a, readChunk, readHello, readManifestText, request } from './protocol';
export { chipcellModel, chromafieldModel, soundpalModel } from './model';
export { readDump, readDumpPart, readValues, readValuesPart, valuesMessages } from './values';
export { FRAME_DOC, readFrame, readFramePart, type LightFrame } from './frame';
export { decodeRoute, encodeRoute, NOTE_FROM_SIGNAL, readRoutes, readRoutesPart, routeLine, ROUTE_TARGETS } from './routes';

/** What this folder gives the app (decision 144). */
export const MICROCELL_PACKAGE = driverPackage({ id: 'microcell', label: MICROCELL_FAMILY_HW.label, drivers: [CHROMAFIELD_DRIVER, CHIPCELL_DRIVER, SOUNDPAL_DRIVER] });

/** A microcell model's manifest by its driver's id (the program editor's, cell-universe#301); none for another driver. */
export function microcellManifestOf(driver: string): Manifest | undefined {
  return driver === CHROMAFIELD_DRIVER.id
    ? CHROMAFIELD_MANIFEST
    : driver === CHIPCELL_DRIVER.id
      ? CHIPCELL_MANIFEST
      : driver === SOUNDPAL_DRIVER.id
        ? SOUNDPAL_MANIFEST
        : undefined;
}
