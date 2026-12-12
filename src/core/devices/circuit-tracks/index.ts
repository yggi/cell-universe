// The Circuit Tracks' driver (decisions 009, 013, 020, 021 and 045): its reads and its loads (`sysex.ts`), its face
// (`face.ts`) and remote control (`remote.ts`), its parameters (`parameters.ts`), its patch editor (`editor.ts`).
export { CIRCUIT_TRACKS_DRIVER, heldPatch, heldTemplates, readCircuitTracks } from './driver';
export * from './templates';
export { CIRCUIT_TRACKS_SAMPLES, circuitSlot, readCircuitSamples, sampleName } from './samples';
export * as circuitFiles from './files';
export * from './editor';
export * from './face';
export { CIRCUIT_TRACKS_CONTROL } from './remote';
export { currentPatch, currentPatches, dumpRequest, loadCurrentPatch, readNotice, TRACK_ORDER, type Loaded, type Notice, type TrackId } from './sysex';
export { patchMessages } from './parameters';
export * from './jacks';
export * from './sound';
export { circuitTracksModel } from './model';
import { driverPackage } from '../sdk';
import { CIRCUIT_TRACKS_DRIVER as DRIVER } from './driver';

/** What this folder gives the app (decision 144). */
export const CIRCUIT_TRACKS_PACKAGE = driverPackage({ id: 'circuit-tracks', label: 'Novation Circuit Tracks', drivers: [DRIVER] });
