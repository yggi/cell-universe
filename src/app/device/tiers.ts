// A device's sub-pages by what its driver declares (decision 147): which jacks it has of a signal, whether it keeps
// samples, what of the setup the app runs on touches it. Used by the tiers' blocks (`../contrib/tiers.ts`) and drawn by
// their views here.
import { driverFor, speaksMidi, type DevicePage } from '../../core';

/** The blocks a sampler's Samples sub-page shows, which Edit › Voices leaves to it: its drums' map among them. */
export const SAMPLE_BLOCKS: readonly string[] = ['samples-held', 'sample-routes', 'slots', 'drums'];

/**
 * The blocks of On it and For it that stand in a section of their own, never on Edit › Voices' first: a synth's cards on
 * its driver's patch editor, where a drum score's drums land.
 */
export const ELSEWHERE: readonly string[] = ['ct-synths', 'drums'];

/** What Edit › Voices leaves to its other sections: the samples' blocks where it has Samples, and those standing elsewhere. */
export const voicesSkips = (page: DevicePage): readonly string[] => [...(hasSamplesPage(page) ? SAMPLE_BLOCKS : []), ...ELSEWHERE];

/** Whether its driver keeps samples, so its Edit › Voices has Samples. */
export const hasSamplesPage = (page: DevicePage): boolean => !!driverFor(page)?.samples;

/** Whether it speaks MIDI, by a jack or a port, so it has Edit › Controls. */
export const hasMidiPage = (page: DevicePage): boolean =>
  speaksMidi(driverFor(page)) || (driverFor(page)?.jacks ?? []).some((j) => j.modes.some((m) => m.streams.some((s) => s.signal === 'midi' || s.signal === 'clock')));
