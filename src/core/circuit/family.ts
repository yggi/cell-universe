/**
 * The Circuits as one hardware family (decision 225): what Novation's three grooveboxes share and where they part, as
 * data. Shared by all: the maker, the enclosure's 32 pads and eight knobs, Novation's SysEx header with a product byte of
 * its own. Shared by the Tracks and the Rhythm: packs on a microSD card, a folder each, and the file protocol over USB
 * (`files.ts`), the same but for the product byte. Shared by the Tracks and the original: the synths' 340-byte patch and
 * its SysEx. Nothing is run on a Rhythm or an original Circuit here, and no driver is listed for them: what is written of
 * them is what a driver for one would start from.
 */

/** What one of the Circuits is, as far as its files go. */
export interface CircuitModel {
  /** Its driver's id, or the one it would have. */
  readonly id: string;
  readonly label: string;
  /** The byte after `F0 00 20 29 01` that is its own. */
  readonly product: number;
  /** Its packs' folder on the card, and the file protocol spoken over USB; absent where neither was seen. */
  readonly card?: { readonly folder: string };
  readonly project: { readonly ext: string; readonly bytes: number; readonly heads: readonly string[] };
  readonly slots: { readonly projects: number; readonly samples: number; readonly patches: number };
  /** Its synths play the Circuit engine's 340-byte patches. */
  readonly patches: boolean;
  readonly seen: string;
}

const HACKS = 'Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982 (MIT), read';

export const CIRCUIT_TRACKS_MODEL: CircuitModel = {
  id: 'circuit-tracks',
  label: 'Circuit Tracks',
  product: 0x64,
  card: { folder: 'Tracks' },
  project: { ext: 'ncs', bytes: 160780, heads: ['USER'] },
  slots: { projects: 64, samples: 64, patches: 128 },
  patches: true,
  seen: HACKS,
};

export const CIRCUIT_RHYTHM_MODEL: CircuitModel = {
  id: 'circuit-rhythm',
  label: 'Circuit Rhythm',
  product: 0x63,
  card: { folder: 'Rhythm' },
  project: { ext: 'ncs', bytes: 169092, heads: ['RUSE', 'RDEM'] },
  slots: { projects: 64, samples: 128, patches: 0 },
  patches: false,
  seen: 'Ghillermo/CIRCUIT-REMIX @ adaa41b, its page for both devices, read: the same file protocol with 0x63 for 0x64',
};

export const CIRCUIT_ORIGINAL_MODEL: CircuitModel = {
  id: 'circuit',
  label: 'Circuit',
  product: 0x60,
  project: { ext: 'ncs', bytes: 53248, heads: [] },
  slots: { projects: 32, samples: 64, patches: 64 },
  patches: true,
  seen: 'spiffomatic64/circuit-tracks-to-og src/circuitpack_convert @ 14290fa (MIT), read: its .circuitpack; no card, no file protocol seen',
};

export const CIRCUIT_MODELS = [CIRCUIT_TRACKS_MODEL, CIRCUIT_RHYTHM_MODEL, CIRCUIT_ORIGINAL_MODEL] as const;
