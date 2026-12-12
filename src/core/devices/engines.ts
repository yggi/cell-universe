/**
 * An engine as a package (decisions 007 and 149): a sound model a device hosts, by id, what it is, how its voices are
 * heard, and which pages of the library are its voices. This computer hosts cells and the browser's synth, each
 * rendered here; a device's engine (the Circuit Tracks' `circuit`) is heard from the device. Pure.
 */
import type { ItemPage } from '../format/library';

/** What a voice plays: pitches, drums on their keys, or notes passed on to an instrument (a processor). */
export type VoiceRole = 'pitched' | 'drums' | 'passed';

export interface EnginePackage {
  readonly id: string;
  readonly label: string;
  /** How its voices are heard: rendered on this computer, through the app's one output, or sent to the device hosting it. */
  readonly heard: 'rendered' | 'device';
  /** Whether a page of the library is one of its voices, and as what; absent: no page is. */
  readonly voice?: (page: Pick<ItemPage, 'kind' | 'tags' | 'engine' | 'cells'>) => VoiceRole | undefined;
  /** Its voices that are no page, by id: the browser's synth. */
  readonly builtin?: readonly { readonly id: string; readonly label: string; readonly role: VoiceRole }[];
  /** Where it comes from: a package at a tag, or the app's own code. */
  readonly via: string;
}

/** Cells (decision 003): an instrument or a kit written in cells a voice, a processor written in it passing notes on. */
export const CELLS_ENGINE: EnginePackage = {
  id: 'cells',
  label: 'Cells',
  heard: 'rendered',
  voice: (p) =>
    p.kind === 'instrument' && p.cells ? (p.tags.includes('drums') ? 'drums' : 'pitched') : p.kind === 'processor' && p.engine === 'cells' && p.cells ? 'passed' : undefined,
  via: '@yggi/cells at its tag, in its worker (decisions 003 and 114)',
};

/** The browser's own synth: a triangle for pitches, noise for General MIDI's drums. */
export const BROWSER_SYNTH_ENGINE: EnginePackage = {
  id: 'browser-synth',
  label: 'The browser’s synth',
  heard: 'rendered',
  builtin: [{ id: 'browser', label: 'Synth', role: 'pitched' }],
  via: 'Web Audio, the app’s own',
};

/** The engines the app knows as packages. */
export const ENGINES: readonly EnginePackage[] = [CELLS_ENGINE, BROWSER_SYNTH_ENGINE];

export const engineOf = (id: string | undefined): EnginePackage | undefined => ENGINES.find((e) => e.id === id);
