/** Drivers with nothing to read yet: what is known of them and what each will do (docs/devices.md). */

import type { Driver } from './driver';

export const PLANNED: readonly Driver[] = [
  {
    id: 'zoom-ms',
    name: 'MultiStomp (MS, MS+)',
    maker: 'Zoom',
    engines: ['zoom-ms'],
    recovery: 'to be found before any write',
    ports: [],
    capabilities: [{ what: 'Patch banks read and written', tier: 'replay', standing: 'planned', via: "what g200kg's zoom-ms-utility does" }],
  },
  {
    id: 'nts-1-mk2',
    name: 'NTS-1 digital kit mkII',
    maker: 'Korg',
    engines: ['logue'],
    recovery: 'to be found before any write',
    ports: [],
    capabilities: [{ what: 'A MIDI reference and a control surface', tier: 'read', standing: 'planned', via: "Korg's MIDI implementation, webmidi's panels" }],
  },
  {
    id: 'fm-1',
    name: 'FM-1',
    maker: 'M-VAVE',
    engines: ['dx7'],
    recovery: 'to be found before any write',
    ports: [],
    capabilities: [{ what: 'Patch banks read and written', tier: 'replay', standing: 'planned', via: 'what its browser librarian does, if it takes DX7 SysEx' }],
  },
  {
    id: 'cells',
    name: 'Cells instruments',
    maker: 'yggi/cells',
    engines: ['cells'],
    recovery: 'none needed: a virtual device, its pages the library itself',
    ports: [],
    capabilities: [
      { what: 'Fragments and pieces kept as pages', tier: 'read', standing: 'done', via: 'the library format (decision 008)' },
      { what: 'Searched and heard', tier: 'read', standing: 'planned', via: '@yggi/cells at a tag (decision 003)' },
      { what: 'Rendered into sounds', tier: 'read', standing: 'planned', via: "cells' renderer" },
    ],
  },
  {
    id: 'flow3r',
    name: 'flow3r badge',
    maker: 'flow3r collective',
    engines: ['bl00mbox'],
    recovery: 'open firmware, a recovery mode and a USB disk mode (to be checked)',
    ports: [],
    capabilities: [{ what: 'Patches written', tier: 'spec', standing: 'planned', via: "flow3r-aeiou's JSON, by handshake" }],
  },
];
