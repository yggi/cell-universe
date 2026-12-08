/**
 * The Korg NTS-1 digital kit mkII (decision 081): its hardware, found by its port's name, on Korg's stock line read so
 * far as nothing but its base, MIDI 1.0 (decision 077): played by notes on a channel and asked who it is on Read, its
 * own MIDI implementation (its CCs, its SysEx, its logue engines) still to be read from Korg's documents before anything
 * else is sent. Its port's name was seen on the owner's unit on Chrome for Android (cell-universe#60).
 */
import { foldFirmware, type Firmware, type Hardware } from '../firmware';
import { MIDI_1_0 } from '../generic';

export const NTS_1_MK2_HARDWARE: Hardware = {
  id: 'nts-1-mk2',
  name: 'NTS-1 digital kit mkII',
  maker: 'Korg',
  // its downloads by Korg, seen 2026-12-07
  support: 'https://www.korg.com/us/support/download/product/0/933/',
  documents: [
    {
      id: 'owners-manual',
      title: "NTS-1 digital kit mkII Owner's Manual",
      kind: 'manual',
      url: 'https://cdn.korg.com/us/support/download/files/cdd95767f8eb5b8d86620fd8295efb86.pdf',
      listed: 'https://www.korg.com/us/support/download/manual/0/933/5214/',
      format: 'pdf',
      version: 'E2',
      language: 'en',
      midi: 'MIDI settings in its global parameters (MIDI Route, channel, clock)',
      fetchable: false,
      seen: "Korg's support page, 2026-12-07: no CORS header on the CDN",
    },
    {
      id: 'midi-implementation',
      title: 'NTS-1 digital kit mkII MIDI Implementation',
      kind: 'midi',
      url: 'https://cdn.korg.com/us/support/download/files/6b53e7d8bdd72501633c0b78749e04bb.txt',
      listed: 'https://www.korg.com/us/support/download/manual/0/933/5210/',
      format: 'txt',
      version: '1.00, 2024.03.18',
      language: 'en',
      fetchable: false,
      seen: "Korg's support page, 2026-12-07: no CORS header on the CDN",
    },
  ],
  recovery: 'to be found before any write',
  ports: [
    // two ports of its name on Android: its own keys' notes arrive on the second (the owner's unit, 2026-12-07), so it speaks by that one
    {
      pattern: /^NTS-1 digital\s+kit mkII$/i,
      system: 'android',
      nth: 1,
      alike: 2,
      seen: "the owner's unit on Chrome for Android, 2026-12-07: two ports named \"NTS-1 digital kit mkII\", its keys' notes arriving on the second (cell-universe#60); what the first is for not yet seen, and not documented: Korg's MIDI implementation 1.00 and Owner's Manual E2 name no second port (read 2026-12-07)",
    },
    {
      pattern: /^NTS-1 digital\s+kit mkII\b/i,
      seen: 'the owner\'s unit on Chrome for Android, 2026-12-07: "NTS-1 digital kit mkII" (cell-universe#60); other systems not yet seen',
    },
  ],
  look: {
    aspect: 2.2,
    body: '#202124',
    ink: '#8c9098',
    parts: [
      { kind: 'screen', x: 5, y: 6, w: 18, h: 12 },
      { kind: 'knobs', x: 27, y: 4, w: 44, h: 16, count: 3, fill: '#c8ccd2' },
      { kind: 'buttons', x: 74, y: 6, w: 22, h: 12, cols: 4, rows: 1 },
      { kind: 'keys', x: 5, y: 24, w: 90, h: 17, count: 9 },
    ],
    seen: "drawn after Korg's pictures: its screen, its knobs, its buttons and its keys' strip",
  },
};

/** Korg's stock line, so far its base alone: what it adds is read from Korg's MIDI implementation first. */
export const NTS_1_MK2_STOCK: Firmware = {
  id: 'korg-nts-1-mk2@unread',
  line: 'korg-nts-1-mk2',
  version: 'unread',
  seen: "nothing yet: Korg's MIDI implementation for the NTS-1 mkII to be read",
  base: MIDI_1_0,
  adds: [
    {
      id: 'control-surface',
      capability: {
        what: 'Its knobs and engines named and set, a control surface',
        tier: 'spec',
        standing: 'planned',
        needs: ['midi'],
        via: "Korg's MIDI implementation, webmidi's panels",
      },
      gives: { engines: ['logue'] },
    },
  ],
};

export const NTS_1_MK2_DRIVER = foldFirmware(NTS_1_MK2_HARDWARE, NTS_1_MK2_STOCK);
