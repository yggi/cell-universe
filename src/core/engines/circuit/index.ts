/**
 * Novation's Circuit synth as an engine (decisions 007 and 155): the Circuit Tracks has it, and renders its patches;
 * this computer plays them by writing each as an instrument of cells, an approximation (`cells.ts`, its curves
 * `curves.ts`, decision 226). Its codec is `patch.ts` (a patch's 340 bytes), its
 * fields `fields.ts` (where each stands, its range and the names of its values); how a field reaches a playing synth
 * is a device's binding (the Circuit Tracks', `circuit-tracks/editor.ts`). What each field does and how it sounds,
 * with sources: docs/circuit-engine.md.
 */
import type { EnginePackage } from '../engine';
import { CIRCUIT_CELLS } from './cells';

export * from './patch';
export * from './fields';
export { CIRCUIT_CELLS, CIRCUIT_CELLS_VERSION, circuitCells } from './cells';

/** The engine a Circuit patch's page names. */
export const CIRCUIT_ENGINE = 'circuit';

export const CIRCUIT_ENGINE_PACKAGE: EnginePackage = {
  id: CIRCUIT_ENGINE,
  label: 'Circuit',
  voice: (p) => (p.kind === 'instrument' && p.engine === CIRCUIT_ENGINE ? 'pitched' : undefined),
  implementation: { by: 'cells', via: 'each patch written as an instrument of cells, an approximation not yet compared with the device (decision 226)', converter: CIRCUIT_CELLS },
  via: "Novation's Circuit Tracks Programmer's Reference Guide v3, pp. 13–15: a patch's 340 bytes",
};
