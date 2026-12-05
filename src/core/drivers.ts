/**
 * The drivers cell-universe knows, as data: each device model, the engines it hosts, its sample format, its way back, and
 * each capability with its write tier (decision 004) and where it stands. Facts are docs/devices.md's, which names their
 * sources; a capability's `issue` is cell-universe's unless it names another repository.
 */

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
}

export const DRIVERS: readonly Driver[] = [
  {
    id: 'circuit-tracks',
    name: 'Circuit Tracks',
    maker: 'Novation',
    engines: ['circuit'],
    sampleRate: 48000,
    recovery: 'the previous pack kept as a backup by Components; a bootloader at power-on with Scales + Preset + Note',
    capabilities: [
      { what: 'Packs read into the library', tier: 'read', standing: 'done', via: '.circuittrackspack files', issue: '#2' },
      { what: 'Packs composed and built', tier: 'read', standing: 'done', via: 'a file, sent with Novation Components (decision 009)', issue: '#4' },
      { what: 'A patch sent to synth 1 or 2 (RAM)', tier: 'spec', standing: 'next', via: "the Programmer's Reference Guide, webmidi", issue: '#5' },
      { what: 'Packs sent', tier: 'replay', standing: 'planned', via: "Components' traffic recorded and replayed", issue: '#5' },
    ],
  },
  {
    id: 'ep-133',
    name: 'EP-133 K.O. II',
    maker: 'Teenage Engineering',
    engines: [],
    sampleRate: 46875,
    recovery: "TE's web firmware updater (to be checked)",
    capabilities: [
      { what: 'Samples read into the library', tier: 'read', standing: 'blocked', via: 'ep133-sysex at a tag', issue: '#3' },
      { what: 'A backup of samples and projects', tier: 'read', standing: 'planned', via: 'ep133-sysex at a tag', issue: '#3' },
      { what: 'Samples sent', tier: 'replay', standing: 'planned', via: "TE's Sample Tool's traffic, ep133-sysex's write tier" },
    ],
  },
  {
    id: 'zoom-ms',
    name: 'MultiStomp (MS, MS+)',
    maker: 'Zoom',
    engines: ['zoom-ms'],
    recovery: 'to be found before any write',
    capabilities: [{ what: 'Patch banks read and written', tier: 'replay', standing: 'planned', via: "what g200kg's zoom-ms-utility does" }],
  },
  {
    id: 'nts-1-mk2',
    name: 'NTS-1 digital kit mkII',
    maker: 'Korg',
    engines: ['logue'],
    recovery: 'to be found before any write',
    capabilities: [{ what: 'A MIDI reference and a control surface', tier: 'read', standing: 'planned', via: "Korg's MIDI implementation, webmidi's panels" }],
  },
  {
    id: 'fm-1',
    name: 'FM-1',
    maker: 'M-VAVE',
    engines: ['dx7'],
    recovery: 'to be found before any write',
    capabilities: [{ what: 'Patch banks read and written', tier: 'replay', standing: 'planned', via: 'what its browser librarian does, if it takes DX7 SysEx' }],
  },
  {
    id: 'cells',
    name: 'Cells instruments',
    maker: 'yggi/cells',
    engines: ['cells'],
    recovery: 'none needed: a virtual device, its pages the library itself',
    capabilities: [
      { what: 'Fragments and pieces kept as pages', tier: 'read', standing: 'done', via: 'the library format (decision 008)' },
      { what: 'Searched and heard', tier: 'read', standing: 'planned', via: '@yggi/cells at a tag (decision 003)' },
      { what: 'Rendered into samples', tier: 'read', standing: 'planned', via: "cells' renderer" },
    ],
  },
  {
    id: 'flow3r',
    name: 'flow3r badge',
    maker: 'flow3r collective',
    engines: ['bl00mbox'],
    recovery: 'open firmware, a recovery mode and a USB disk mode (to be checked)',
    capabilities: [{ what: 'Patches written', tier: 'spec', standing: 'planned', via: "flow3r-aeiou's JSON, by handshake" }],
  },
];

export const driverOf = (id: string): Driver | undefined => DRIVERS.find((d) => d.id === id);
