// A device's sub-pages by what its driver declares (decision 147): which jacks it has of a signal, whether it keeps
// samples, what of the setup the app runs on touches it. Used by the tiers' blocks (`../contrib/tiers.ts`) and drawn by
// their views here.
import { driverOf, speaksMidi, type DevicePage, type Jack, type Route, type SetupPage } from '../../core';
import { devices } from '../devices.svelte';

/** The blocks a sampler's Samples sub-page shows, which Edit › General leaves to it: its drums' map among them. */
export const SAMPLE_BLOCKS: readonly string[] = ['samples-held', 'sample-routes', 'slots', 'drums'];

/**
 * The blocks of On it and For it that stand on a sub-page of their own, never on Edit › General: a synth's cards on its
 * driver's patch editor (the history is Manage › History's alone). General keeps what is short (its setups, its checks, its
 * documents, the pages made for it), so it never grows with what the device holds.
 */
export const ELSEWHERE: readonly string[] = ['ct-synths'];

/** What Edit › General leaves to the sub-pages: the samples' blocks where it has Samples, and those standing elsewhere. */
export const generalSkips = (page: DevicePage): readonly string[] => [...(hasSamplesPage(page) ? SAMPLE_BLOCKS : []), ...ELSEWHERE];

/** Whether its driver keeps samples, so it has Edit › Samples. */
export const hasSamplesPage = (page: DevicePage): boolean => !!driverOf(page.driver)?.samples;

/** Its jacks that carry a signal (MIDI takes its clock with it). */
export function jacksFor(page: DevicePage, signal: 'midi' | 'audio'): readonly Jack[] {
  return (driverOf(page.driver)?.jacks ?? []).filter((j) => j.modes.some((m) => m.streams.some((s) => s.signal === signal || (signal === 'midi' && s.signal === 'clock'))));
}

/** Whether it has Edit › MIDI: it speaks MIDI, by a jack or a port. */
export const hasMidiPage = (page: DevicePage): boolean => jacksFor(page, 'midi').length > 0 || speaksMidi(driverOf(page.driver));

/** Whether it has Edit › Audio: an audio jack, or audio heard from it on this computer. */
export const hasAudioPage = (page: DevicePage): boolean => jacksFor(page, 'audio').length > 0 || !!driverOf(page.driver)?.audio || !!devices.audioFor(page);

/** A setup's routes that touch the device, of a signal (MIDI takes its clock's sync routes with it). */
export function routesOf(setup: Pick<SetupPage, 'routes'>, device: string, signal: 'midi' | 'audio'): readonly Route[] {
  return setup.routes.filter((r) => (r.from === device || r.to === device) && (r.signal === signal || (signal === 'midi' && r.signal === 'clock')));
}

/** A route's end's jack, by the anchor's key (`usb.midi.out`): its first segment. */
export const jackOf = (anchor: string | undefined): string | undefined => anchor?.split('.')[0];
