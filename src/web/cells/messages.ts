// What the page and the cells worker say to each other (decision 039): the library's cells pages in, cells' catalogue,
// a fragment's neighbours and a render out.
import type { MixedVoice } from '../../core/cells/hands';
import type { MidiFile } from '../../core/midi/smf';
import type { CellsPerformance, Knob } from '../../core/cells/perform';
import type { Piece } from '../../core/devices/microcell';
import type { Take } from '../../core/cells/take';

/** A fragment as the page lists it: what cells' catalogue says of it, its place, and the presets it is nearest. */
export interface EntryView {
  readonly id: string;
  /** Where in cells' seed (`bass/01-root-bass`), or null for the person's own. */
  readonly path: string | null;
  /** The library page it is read from, for the person's own. */
  readonly page?: string;
  readonly source: string | null;
  readonly facets: readonly string[];
  readonly text: string;
  /** Its signature as cells reads it: heads, the main parameter, the optional ones; null for a collection. */
  readonly signature: { readonly heads: readonly string[]; readonly main: string | null; readonly optional: readonly string[] } | null;
  readonly takes: readonly string[];
  readonly point: Readonly<Record<string, number>>;
  readonly styles: readonly { readonly name: string; readonly distance: number }[];
}

/** A page of a remote repository, as the worker read it (decision 040). */
export type { RemotePage } from '../../core/cells/cells';
import type { CellsDiagnostic, RemotePage } from '../../core/cells/cells';
export type { CellsDiagnostic };

export type ToCells =
  | { readonly type: 'layer'; readonly id: number; readonly pages: readonly { readonly name: string; readonly text: string }[] }
  | { readonly type: 'near'; readonly id: number; readonly entry: string; readonly k: number }
  | { readonly type: 'file'; readonly id: number; readonly name: string; readonly text: string }
  | {
      readonly type: 'render';
      readonly id: number;
      readonly role: 'fragment' | 'piece';
      readonly text: string;
      readonly seconds?: number;
      /** The library's recordings its `s=sound(…)` voices name, WAV files by what is inside the parentheses (decision 071). */
      readonly sounds?: Readonly<Record<string, Uint8Array>>;
      /** Its rate (Hz) and what rings after it (s), where not cells' own (decision 075). */
      readonly rate?: number;
      readonly tail?: number;
    }
  /** A cells repository's pages under `root`: the pinned tag's own files, or another tag's, fetched and handed in. */
  | { readonly type: 'remote'; readonly id: number; readonly root: string; readonly files?: readonly { readonly path: string; readonly text: string }[] }
  | { readonly type: 'check'; readonly id: number; readonly text: string }
  /** A MIDI file heard through the instrument of cells' library a cells page takes, its drums on cells' kit (decision 052): a render's answer. */
  | {
      readonly type: 'through';
      readonly id: number;
      readonly midi: Uint8Array;
      readonly page: string;
      readonly seconds?: number;
      readonly sounds?: Readonly<Record<string, Uint8Array>>;
    }
  | { readonly type: 'events'; readonly id: number; readonly midi: Uint8Array; readonly page: string; readonly title: string }
  /** A performance's voices on instruments of cells as one piece (decision 105), the instruments' pages filed with it: a render's answer. */
  | {
      readonly type: 'perform';
      readonly id: number;
      readonly performance: CellsPerformance;
      readonly pages: readonly { readonly name: string; readonly text: string }[];
      readonly seconds?: number;
      readonly sounds?: Readonly<Record<string, Uint8Array>>;
      readonly tail?: number;
    }
  /** A take played live, its moves made again headless on cells' own player (decision 116): a render's answer. */
  | {
      readonly type: 'replay';
      readonly id: number;
      readonly take: Take;
      readonly frames: number;
      readonly pages: readonly { readonly name: string; readonly text: string }[];
      readonly sounds?: Readonly<Record<string, Uint8Array>>;
    }
  /** An instrument's page as a device takes it (decision 192): cored and written as cells' bytecode, its knobs resting at `knobs` where given. */
  | {
      readonly type: 'encode';
      readonly id: number;
      readonly name: string;
      readonly page: string;
      readonly title: string;
      readonly knobs?: Readonly<Record<string, number>>;
    }
  /** Where a score's text says its sections begin (decision 222). */
  | { readonly type: 'sections'; readonly id: number; readonly text: string }
  /** A score's first seconds as a MIDI file, or as much as cells' MIDI out takes, by its text (decision 223); `pages`, the person's fragments it takes, in place of the layer's. */
  | {
      readonly type: 'midi';
      readonly id: number;
      readonly text: string;
      readonly title: string;
      readonly seconds?: number;
      readonly pages?: readonly { readonly name: string; readonly text: string }[];
    }
  /** An instrument page's panel (decision 105): its knobs, or a kit's members. */
  | { readonly type: 'panel'; readonly id: number; readonly name: string; readonly page: string };

export type FromCells =
  | {
      readonly type: 'layer';
      readonly id: number;
      readonly entries: readonly EntryView[];
      readonly left: readonly string[];
      readonly folders: readonly (readonly [string, string])[];
    }
  | { readonly type: 'file'; readonly id: number; readonly text: string; readonly role: 'fragment' | 'piece' }
  | { readonly type: 'near'; readonly id: number; readonly near: readonly { readonly id: string; readonly distance: number }[] }
  | { readonly type: 'render'; readonly id: number; readonly wav: Uint8Array; readonly seconds: number; readonly peakDb: number; readonly diagnostics: readonly string[] }
  | { readonly type: 'remote'; readonly id: number; readonly pages: readonly RemotePage[]; readonly problems: readonly string[] }
  | { readonly type: 'check'; readonly id: number; readonly diagnostics: readonly CellsDiagnostic[] }
  | { readonly type: 'events'; readonly id: number; readonly file: MidiFile }
  | {
      readonly type: 'panel';
      readonly id: number;
      readonly knobs: readonly Knob[];
      readonly members: readonly string[] | null;
      /** Its heads, bare: several for an instrument of several voices (`headsOf`). */
      readonly heads: readonly string[];
      /** Where it sounds good, its head's `range=`, as MIDI notes; null where it says nothing (decision 128). */
      readonly range: { readonly lo: number; readonly hi: number } | null;
      /** The voices its head mixes, each pressed by a key played by hand (`mixedVoices`); none where it is one. */
      readonly voices: readonly MixedVoice[];
    }
  | { readonly type: 'encode'; readonly id: number; readonly piece: Piece }
  | { readonly type: 'sections'; readonly id: number; readonly sections: readonly { readonly at: number; readonly label: string }[] }
  | { readonly type: 'midi'; readonly id: number; readonly bytes: Uint8Array }
  | { readonly type: 'problem'; readonly id: number; readonly problem: string };
