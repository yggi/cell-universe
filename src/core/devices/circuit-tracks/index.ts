// The Circuit Tracks' driver (decisions 009, 013, 020, 021 and 045): its reads and its loads (`sysex.ts`), its face
// (`face.ts`) and remote control (`remote.ts`), its parameters (`parameters.ts`), its patch editor (`editor.ts`), its packs over
// USB and Circuit Hacks' line on its stock one (`files.ts`, `hacks.ts`, decision 225).
export { CIRCUIT_HACKS, CIRCUIT_TRACKS_DRIVER, heldPatch, heldTemplates, readCircuitTracks } from './driver';
export * from './templates';
export { CIRCUIT_TRACKS_SAMPLES, circuitSlot, readCircuitSamples, sampleName } from './samples';
export { TRACKS_FILES } from './files';
export { HACKS_LINE, OWN_PATCHES, ownPatches, putOwnPatch, readHacks, readOwnPatch, summedProject, type OwnPatch } from './hacks';
export * from './editor';
export * from './face';
export { CIRCUIT_TRACKS_CONTROL } from './remote';
export { currentPatch, currentPatches, dumpRequest, loadCurrentPatch, readNotice, TRACK_ORDER, type Loaded, type Notice, type TrackId } from './sysex';
export { patchMessages } from './parameters';
export * from './jacks';
export * from './sound';
export { circuitTracksModel, fileModel, type FileSessionLog, type ModelPack } from './model';
import { driverPackage } from '../sdk';
import { CIRCUIT_TRACKS_DRIVER as DRIVER } from './driver';

/** What this folder gives the app (decision 144). */
export const CIRCUIT_TRACKS_PACKAGE = driverPackage({ id: 'circuit-tracks', label: 'Novation Circuit Tracks', drivers: [DRIVER] });
