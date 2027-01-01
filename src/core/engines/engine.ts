/**
 * An engine as a package (decisions 007, 149 and 155): a sound model, by id, what it is, which pages of the library are
 * its voices and, where this computer can render them, how. A device's driver has an engine as a capability: the device
 * renders its patches, the driver only translates (the Circuit Tracks' `circuit`). This computer's driver implements an
 * engine: it holds the code that renders its voices here (cells, the browser's synth), so it lists only engines with an
 * `implementation`. Pure.
 */
import type { ItemPage } from '../format/library';
import type { BroughtPage } from '../devices/driver';
import type { Converter } from './converter';

/** What a voice plays: pitches, drums on their keys, or notes passed on to an instrument (a processor). */
export type VoiceRole = 'pitched' | 'drums' | 'passed';

/** How this computer renders an engine's voices: in cells' worker, or by Web Audio in the app. */
export interface Implementation {
  readonly by: 'cells' | 'web-audio';
  readonly via: string;
  /** What writes its patches as voices of an engine that runs here (decision 226); absent: its pages are played as they are. */
  readonly converter?: Converter;
}

export interface EnginePackage {
  readonly id: string;
  readonly label: string;
  /** Whether a page of the library is one of its voices, and as what; absent: no page is. */
  readonly voice?: (page: Pick<ItemPage, 'kind' | 'tags' | 'engine' | 'cells'>) => VoiceRole | undefined;
  /** Its voices that are no page, by id: the browser's synth. */
  readonly builtin?: readonly { readonly id: string; readonly label: string; readonly role: VoiceRole }[];
  /** How this computer renders its voices; absent: only a device that has it does (decision 155). */
  readonly implementation?: Implementation;
  /** Where it comes from: a package at a tag, or the app's own code. */
  readonly via: string;
  /**
   * Pages it brings to a library, as a driver does (#272): its instruments, its processors, its pieces, the recordings
   * it plays; offered to be added on the person's click. A driver that implements it brings them too.
   */
  readonly brings?: readonly BroughtPage[];
}

/** How a driver holds an engine (decision 155): as a capability, its device rendering it, or as an implementation, this computer rendering it. */
export type EngineHold = 'capability' | 'implementation';
