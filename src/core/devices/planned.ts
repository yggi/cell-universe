/** Drivers with nothing to read yet: what is known of them and what each will do (docs/devices.md). */

import type { Driver } from './driver';

export const PLANNED: readonly Driver[] = [
  {
    id: 'fm-1',
    name: 'FM-1',
    maker: 'M-VAVE',
    engines: ['dx7'],
    recovery: 'to be found before any write',
    ports: [],
    capabilities: [{ what: 'Patch banks read and written', tier: 'replay', standing: 'planned', needs: ['midi'], via: 'what its browser librarian does, if it takes DX7 SysEx' }],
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
