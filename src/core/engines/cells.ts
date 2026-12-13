/** Cells (decision 003) as an engine: an instrument or a kit written in cells a voice, a processor written in it passing notes on. */
import type { EnginePackage } from './engine';
import { SEED_INSTRUMENT_PAGES, SEED_PIECE_PAGES, SEED_PROCESSOR_PAGES } from '../seed';

export const CELLS_ENGINE: EnginePackage = {
  id: 'cells',
  label: 'Cells',
  voice: (p) =>
    p.kind === 'instrument' && p.cells ? (p.tags.includes('drums') ? 'drums' : 'pitched') : p.kind === 'processor' && p.engine === 'cells' && p.cells ? 'passed' : undefined,
  implementation: { by: 'cells', via: '@yggi/cells at its tag, in its worker (decisions 003 and 114)' },
  via: '@yggi/cells at its tag',
  // (its instruments, its processors and its pieces, as the seed wrote them, #272)
  brings: [...SEED_PROCESSOR_PAGES, ...SEED_INSTRUMENT_PAGES, ...SEED_PIECE_PAGES],
};
