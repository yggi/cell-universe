/** The browser's own synth as an engine: a triangle for pitches, noise for General MIDI's drums. */
import type { EnginePackage } from './engine';

export const BROWSER_SYNTH_ENGINE: EnginePackage = {
  id: 'browser-synth',
  label: 'The browser’s synth',
  builtin: [{ id: 'browser', label: 'Synth', role: 'pitched' }],
  implementation: { by: 'web-audio', via: 'Web Audio, the app’s own (src/app/player.ts)' },
  via: 'the app’s own',
};
