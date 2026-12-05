/**
 * The device framework (decision 012): a **driver** speaks to one device model; the library holds each of the person's
 * devices as a device page naming its driver (an instance); a device found on a MIDI port is matched to a driver by the
 * port's name. A driver reads through a `Link` (a request and its reply, nothing else), so its reads are pure and run
 * against a fake in the tests. Every request a driver sends is one its maker documents or its maker's tool was recorded
 * sending (decision 004): reads too.
 */

import type { Placement } from '../format/library';

/** Decision 004's tiers: reading; writing what a vendor documents; writing what a vendor's tool was recorded doing. */
export type Tier = 'read' | 'spec' | 'replay';
export type Standing = 'done' | 'next' | 'planned' | 'blocked';

export interface Capability {
  readonly what: string;
  readonly tier: Tier;
  readonly standing: Standing;
  /** How: a file, a protocol, a core at a tag. */
  readonly via: string;
  readonly issue?: string;
}

/** A connection to a device, as a driver's reads need it: bytes out, and the first reply that fits, or none in time. */
export interface Link {
  send(bytes: Uint8Array): void;
  request(bytes: Uint8Array, fits: (reply: Uint8Array) => boolean, ms: number): Promise<Uint8Array | null>;
  /** Waits, for a device that needs time between messages. */
  pause(ms: number): Promise<void>;
}

/** A fact a device told about itself: its firmware, its identity. */
export interface Fact {
  readonly label: string;
  readonly value: string;
}

/** Something a device holds that can be kept in the library as it was read: a patch in a synth's working memory. */
export interface Held {
  readonly slot: string;
  readonly name: string;
  /** The library's kind for it. */
  readonly kind: 'instrument' | 'recording' | 'score' | 'data';
  readonly engine?: string;
  /** A patch's category, as its engine numbers it (a Circuit patch's byte 16). */
  readonly category?: number;
  readonly format: string;
  /** The file's extension. */
  readonly ext: string;
  readonly bytes: Uint8Array;
}

/** What a device held when read. */
export interface DeviceState {
  readonly facts: readonly Fact[];
  readonly held: readonly Held[];
  /** Slots read by name only, their contents not pulled. */
  readonly placements: readonly Placement[];
  /** What could not be read, in words. */
  readonly problems: readonly string[];
}

export interface Driver {
  readonly id: string;
  readonly name: string;
  readonly maker: string;
  /** Sound models it hosts, a driver's words (`circuit`, `dx7`, `zoom-ms`, `logue`, `cells`). */
  readonly engines: readonly string[];
  /** Its samples' format, when it takes samples: mono 16-bit at this rate. */
  readonly sampleRate?: number;
  /** The way back if a write goes wrong. */
  readonly recovery: string;
  readonly capabilities: readonly Capability[];
  /** Its MIDI ports' names, most certain first, each with where it was seen. Empty: it is no MIDI device. */
  readonly ports: readonly { readonly pattern: RegExp; readonly seen: string; readonly except?: RegExp }[];
  /** Reads its state over a link; absent when nothing may be asked of it yet. */
  readonly read?: (link: Link) => Promise<DeviceState>;
}

export const emptyState = (): DeviceState => ({ facts: [], held: [], placements: [], problems: [] });
