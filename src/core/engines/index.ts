/**
 * The engines the app knows, as packages (decisions 007, 149 and 155): those this computer implements (cells, the
 * browser's synth, the Circuit's through cells) and those only a device has (the NTS-1's `logue`, the planned drivers'
 * `dx7` and `bl00mbox`). Every engine a driver names is one of these (`engines.test.ts`). Pure.
 */
import { BROWSER_SYNTH_ENGINE } from './browser-synth';
import { CELLS_ENGINE } from './cells';
import { CIRCUIT_ENGINE_PACKAGE } from './circuit';
import { SAMPLES_ENGINE } from './samples';
import type { ItemPage } from '../format/library';
import type { Converter } from './converter';
import type { EnginePackage } from './engine';

export * from './engine';
export * from './converter';
export { CELLS_ENGINE } from './cells';
export { BROWSER_SYNTH_ENGINE } from './browser-synth';
export { SAMPLES_ENGINE } from './samples';
export { CIRCUIT_ENGINE, CIRCUIT_ENGINE_PACKAGE } from './circuit';

/** Korg's logue SDK oscillators and effects, as the NTS-1 runs them. */
const LOGUE_ENGINE: EnginePackage = { id: 'logue', label: 'logue', via: "Korg's logue SDK, as the NTS-1 runs it" };
/** Yamaha's DX7 FM, as the planned FM-1 takes its patches. */
const DX7_ENGINE: EnginePackage = { id: 'dx7', label: 'DX7 FM', via: 'DX7 SysEx, planned with the FM-1 (docs/devices.md)' };
/** The flow3r badge's bl00mbox. */
const BL00MBOX_ENGINE: EnginePackage = { id: 'bl00mbox', label: 'bl00mbox', via: 'the flow3r badge, planned (docs/devices.md)' };

/** ChromaField's two light engines (decision 157): the melodic foreground and the percussive background, as its firmware renders them. */
const CHROMA_MELODY_ENGINE: EnginePackage = { id: 'chroma_melody', label: 'Chroma melody', via: 'yggi/microcell devices/chromafield, its melodic foreground' };
const CHROMA_RHYTHM_ENGINE: EnginePackage = { id: 'chroma_rhythm', label: 'Chroma rhythm', via: 'yggi/microcell devices/chromafield, its percussive background' };

/** ChipCell's two sound engines (decision 157), SoundPal's too: a four-voice chip's notes and its one-shot drums and effects, as its firmware plays them. */
const CHIP_MELODY_ENGINE: EnginePackage = { id: 'chip_melody', label: 'Chip melody', via: 'yggi/microcell devices/chipcell, its melodic voices' };
const CHIP_RHYTHM_ENGINE: EnginePackage = { id: 'chip_rhythm', label: 'Chip rhythm', via: 'yggi/microcell devices/chipcell, its drums and sound effects' };

export const ENGINES: readonly EnginePackage[] = [
  CELLS_ENGINE,
  BROWSER_SYNTH_ENGINE,
  SAMPLES_ENGINE,
  CIRCUIT_ENGINE_PACKAGE,
  LOGUE_ENGINE,
  DX7_ENGINE,
  BL00MBOX_ENGINE,
  CHROMA_MELODY_ENGINE,
  CHROMA_RHYTHM_ENGINE,
  CHIP_MELODY_ENGINE,
  CHIP_RHYTHM_ENGINE,
];

/** What writes an item's file as a voice this computer plays (decision 226): its engine's converter, where its file is in the format that reads. */
export const converterOf = (p: Pick<ItemPage, 'kind' | 'engine' | 'format' | 'attachment'>): Converter | undefined => {
  const c = p.kind === 'instrument' && p.attachment ? engineOf(p.engine)?.implementation?.converter : undefined;
  return c?.format === p.format ? c : undefined;
};

export const engineOf = (id: string | undefined): EnginePackage | undefined => ENGINES.find((e) => e.id === id);
