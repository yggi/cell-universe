/** Cells (decision 003) as an engine: an instrument or a kit written in cells a voice, a processor written in it passing notes on. */
import type { EnginePackage } from './engine';

export const CELLS_ENGINE: EnginePackage = {
  id: 'cells',
  label: 'Cells',
  voice: (p) =>
    p.kind === 'instrument' && p.cells ? (p.tags.includes('drums') ? 'drums' : 'pitched') : p.kind === 'processor' && p.engine === 'cells' && p.cells ? 'passed' : undefined,
  implementation: { by: 'cells', via: '@yggi/cells at its tag, in its worker (decisions 003 and 114)' },
  via: '@yggi/cells at its tag',
};
