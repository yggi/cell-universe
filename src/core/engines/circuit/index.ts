/**
 * Novation's Circuit synth as an engine (decisions 007 and 155): the Circuit Tracks has it, and renders its patches;
 * nothing here renders one yet, so this computer can't list it. Its codec is `patch.ts` (a patch's 340 bytes); its
 * fields are still the Circuit Tracks driver's (`circuit-tracks/editor.ts`), read from that device's MIDI tables.
 */
import type { EnginePackage } from '../engine';

export * from './patch';

/** The engine a Circuit patch's page names. */
export const CIRCUIT_ENGINE = 'circuit';

export const CIRCUIT_ENGINE_PACKAGE: EnginePackage = {
  id: CIRCUIT_ENGINE,
  label: 'Circuit',
  voice: (p) => (p.kind === 'instrument' && p.engine === CIRCUIT_ENGINE ? 'pitched' : undefined),
  via: "Novation's Circuit Tracks Programmer's Reference Guide v3, pp. 13–15: a patch's 340 bytes",
};
