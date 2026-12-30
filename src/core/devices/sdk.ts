/**
 * What a driver may use of the app (decision 144): the one door between a driver's folder and the framework, so a
 * driver can be lifted to a repository of its own and import this as a package. A driver's folder imports from here and
 * from itself, nothing else (`tools/drivers.test.ts` holds it); what a driver needs that is not here is added here, named.
 * The framework never imports a driver but through its `index.ts`, and the registry lists them (`packages.ts`). Pure.
 */

// a driver, its reads, its ports and its package
export * from './driver';
export * from './package';
// what it declares: jacks and what passes them, its flows, its clock, its look, its documents and releases
export * from './jacks';
export * from './flows';
// its inside as a graph, and the signals its rows carry (decision 207)
export { channelRouter, effectNode, SOUND, type DeviceGraph } from './graph';
export { audio, channel, clock, controls, midi, notes, transport, type Column, type Graph, type GraphNode, type Row, type Wire } from '../graph';
export * from './clock';
export * from './look';
export * from './tools';
export type { PadGrid } from './pads';
export * from './documents';
export * from './releases';
// its firmware lines and the root they start from, MIDI 1.0 (decisions 077, 081 and 126)
export * from './firmware';
export * from './layers';
export * from '../engines';
// the app's audition scores, which this computer's driver brings (#272)
export { SEED_SCORE_PAGES } from '../seed';
// this computer's browser, as core words it (decision 078)
export { HOST_APIS, HOST_WORDS, hostFacts, unmet, type Host, type HostApi } from './host';
export { MIDI_1_0, namedIdentity, PROBED_ON_DEMAND } from './generic';
export * from './identity';
// what it plays and sets: its parameters, its remote control and face, its voices, drums, samples and mixer
export * from './state';
export * from './programs';
export * from './remote-control';
export { bindingOf, messagesOf, parameterPanel, sectionGroup, type Parameter, type Section } from './parameter-panel';
export * from './device-face';
export * from './voices';
export * from './drums';
export * from './samples';
export * from './templates';
export * from './mixer';
export * from './impacts';
// its model, what its tests and runs speak to (decision 112)
export * from './model';

// the library's format, as far as a driver writes or reads pages of it
export { FORMAT, isSnapshot, linkTo, readEntry, readLibrary, type DevicePage, type ItemPage, type LibraryPage, type Placement } from '../format/library';
export { writePage } from '../format/page';
export { pageHash, slug, type LibraryFile, type Sha256 } from '../format/names';
export type { YamlValue } from '../format/yaml';
export type { NamedControl } from '../midi/controls';
export type { TrackSpec } from '../audio/tracks';
export { decodeWav, readWavInfo } from '../wav';
// a piece of cells' bytecode read, by a model that keeps some (decision 192)
export { coreHeader, decodeCore, encodeCore } from '@yggi/cells';
