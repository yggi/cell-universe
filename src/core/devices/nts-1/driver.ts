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
  recovery: 'to be found before any write',
  ports: [
    {
      pattern: /^NTS-1 digital\s+kit mkII\b/i,
      seen: 'the owner\'s unit on Chrome for Android, 2026-12-07: "NTS-1 digital kit mkII" (cell-universe#60); other systems not yet seen',
    },
  ],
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
      capability: { what: 'Its knobs and engines named and set, a control surface', tier: 'spec', standing: 'planned', via: "Korg's MIDI implementation, webmidi's panels" },
      gives: { engines: ['logue'] },
    },
  ],
};

export const NTS_1_MK2_DRIVER = foldFirmware(NTS_1_MK2_HARDWARE, NTS_1_MK2_STOCK);
