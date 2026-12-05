/**
 * Teenage Engineering EP-133 K.O. II. Facts: docs/devices.md. Its one read here is the Universal Device Inquiry, which TE's
 * own tool sends and the device answers `F0 7E 33 06 02 00 20 76 20 00 01 00 00 00 00 00 F7` (yggi/ep133-sysex
 * `src/testing/fixtures.ts` @ ca8d819, a first-party trace on OS 2.5.1). Its sample library is read through ep133-sysex
 * once that is consumed at a tag (cell-universe#3). Its ports' names lifted from yggi/KO-Multitool
 * `src/lib/transport/midi.ts` @ 8b4b49e (`guessPort`).
 */

import type { Driver, DeviceState, Link } from './driver';
import { identityFacts, INQUIRY, isIdentityReply, readIdentity } from './identity';

/** TE's manufacturer id. */
const TE = [0x00, 0x20, 0x76];

export async function readEp133(link: Link): Promise<DeviceState> {
  const reply = await link.request(INQUIRY, isIdentityReply, 1000);
  const id = reply ? readIdentity(reply) : null;
  if (!id) return { facts: [], held: [], placements: [], problems: ['no answer to the device inquiry within a second'] };
  const te = id.manufacturer.length === 3 && id.manufacturer.every((b, i) => b === TE[i]);
  return {
    facts: identityFacts(id),
    held: [],
    placements: [],
    problems: te ? [] : ['the device that answered is not Teenage Engineering'],
  };
}

export const EP_133_DRIVER: Driver = {
  id: 'ep-133',
  name: 'EP-133 K.O. II',
  maker: 'Teenage Engineering',
  engines: [],
  sampleRate: 46875,
  recovery: "TE's web firmware updater (to be checked)",
  ports: [
    { pattern: /ep[-\s]?133/i, seen: '"EP-133 KO II MIDI 1" on desktop, KO-Multitool @ 8b4b49e' },
    { pattern: /k\.?o\.?\s*(ii|2)/i, seen: 'KO-Multitool @ 8b4b49e' },
    { pattern: /teenage/i, seen: "the port's manufacturer, KO-Multitool @ 8b4b49e" },
  ],
  read: readEp133,
  capabilities: [
    { what: 'Found and identified', tier: 'read', standing: 'done', via: 'the Universal Device Inquiry, as TE’s tool sends it' },
    { what: 'Samples read into the library', tier: 'read', standing: 'blocked', via: 'ep133-sysex at a tag', issue: '#3' },
    { what: 'A backup of samples and projects', tier: 'read', standing: 'planned', via: 'ep133-sysex at a tag', issue: '#3' },
    { what: 'Samples sent', tier: 'replay', standing: 'planned', via: "TE's Sample Tool's traffic, ep133-sysex's write tier" },
  ],
};
