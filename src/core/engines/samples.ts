/**
 * Recordings played as they are, as an engine (decision 148's sampler, #272): this computer plays a recording of the
 * library by Web Audio; it brings the seed's recordings, which the seed's kit of cells plays too.
 */
import type { EnginePackage } from './engine';
import { SEED_RECORDING_PAGES } from '../seed';

export const SAMPLES_ENGINE: EnginePackage = {
  id: 'samples',
  label: 'Samples',
  implementation: { by: 'web-audio', via: 'Web Audio, the app’s own: a recording played as it is (src/app/player.ts)' },
  via: 'the app’s own',
  brings: SEED_RECORDING_PAGES,
};
