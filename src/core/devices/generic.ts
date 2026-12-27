/**
 * The generic driver (decision 081): any MIDI device no driver knows yet, found by its port, added as a page and offered
 * what MIDI 1.0 itself allows, before a driver of its own is written. Its layers are the root firmware line, `midi@1.0`
 * (decision 077): every vendor's stock line is based on it, so a device's own driver starts as its hardware on this
 * line and grows by deltas. Nothing here is kept by a device: notes played, what it sends heard, and on Read alone the
 * MIDI 1.0 Universal Device Inquiry, which asks and changes nothing. Pure.
 */
import type { Panel } from '@yggi/webmidi/panels';
import type { DeviceState, Driver, Link, Probing } from './driver';
import { foldFirmware, type Firmware, type Hardware } from './firmware';
import type { Layer } from './layers';
import { identityFacts, INQUIRY, isIdentityReply, readIdentity, type Identity } from './identity';
import { channelsOf, type RemoteControl } from './remote-control';
import { MIDI_PROGRAM } from './programs';

/**
 * Manufacturers by their SysEx id, as upper-case hex (`42`, `00 20 29`): the MIDI Association's assignments for the makers whose
 * devices are in this family, to name a reply; one not here is said by its bytes.
 */
export const MANUFACTURERS: Readonly<Record<string, string>> = {
  '01': 'Sequential',
  '40': 'Kawai',
  '41': 'Roland',
  '42': 'Korg',
  '43': 'Yamaha',
  '44': 'Casio',
  '47': 'Akai',
  '52': 'Zoom',
  '00 20 29': 'Focusrite / Novation',
  '00 20 32': 'Behringer',
  '00 20 76': 'Teenage Engineering',
};

const hex = (bytes: readonly number[]) => bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');

/** A manufacturer's name by its id, else its bytes. */
export const manufacturerOf = (id: readonly number[]): string => MANUFACTURERS[hex(id)] ?? `id ${hex(id)}`;

/**
 * Products by the family and model their identity replies give (each two bytes, LSB first, read as 7-bit pairs), each as
 * its maker documents it.
 */
const PRODUCTS: readonly { readonly maker: string; readonly family: number; readonly model: number; readonly name: string; readonly seen: string }[] = [
  // `F0 7E 0g 06 02 42 73 01 01 00 vv vv vv vv F7` [Korg's NTS-1 digital kit mkII MIDI Implementation 1.00, 2024.03.18, read 2026-12-07]
  { maker: '42', family: 0x73 | (0x01 << 7), model: 0x01, name: 'NTS-1 digital kit mkII', seen: "Korg's MIDI implementation 1.00" },
];

/** What a device's identity reply says, named: its maker, the product where its maker documents its family and model, the bytes, as facts. */
export function namedIdentity(id: Identity): { label: string; value: string }[] {
  const product = PRODUCTS.find((p) => p.maker === hex(id.manufacturer) && p.family === id.family && p.model === id.model);
  return [{ label: 'Maker', value: manufacturerOf(id.manufacturer) }, ...(product ? [{ label: 'Product', value: product.name }] : []), ...identityFacts(id)];
}

/** The Universal Device Inquiry, on Read: who it says it is, or that it said nothing in a second. */
async function askIdentity(link: Link): Promise<DeviceState> {
  const reply = await link.request(INQUIRY, isIdentityReply, 1000);
  const id = reply ? readIdentity(reply) : null;
  if (!id)
    return {
      facts: [{ label: 'Identity', value: 'no reply to the Universal Device Inquiry in a second' }],
      held: [],
      placements: [],
      problems: [],
    };
  return { facts: namedIdentity(id), held: [], placements: [], problems: [], identity: id };
}

/** The device probe as MIDI 1.0's line offers it: a default operation, since nothing documents the device. */
const PROBED_BY_DEFAULT: Probing = { byDefault: true, why: 'nothing documents it: probing is how it is learned' };

/**
 * The device probe on demand (decision 158): what a driver of its own puts in place of MIDI 1.0's `probed`, in its stock
 * line's `replaces`, so the probe stays a tool under Manage, never a default operation, Evaluate all included.
 */
export const PROBED_ON_DEMAND: Layer = {
  id: 'probed',
  capability: {
    what: 'Probed on demand: a tool under Manage, not a default check',
    tier: 'read',
    standing: 'done',
    needs: ['midi', 'audio-in'],
    via: 'the device probe (decisions 101 and 158); its driver documents what a probe would find',
  },
  gives: { probing: { byDefault: false, why: 'its driver documents it: a probe is a tool on demand' } },
};

/** Its one part: the channel it listens on, 1 until set on its page, since MIDI 1.0 leaves a device's channel its own. */
const PART = { id: 'midi', label: 'MIDI', channel: 1, channels: [1, 16] as const, seen: 'MIDI 1.0: a device listens on a channel of its own; 1 assumed until set on its page' };

/** Keys on its channel, and its voice: notes only, which a device keeps nothing of (decision 020). */
export const GENERIC_CONTROL: RemoteControl = {
  parts: [PART],
  panel: (given): Panel => ({
    id: 'midi-device',
    name: 'Keys',
    channel: channelsOf(GENERIC_CONTROL, given).midi!,
    children: [{ type: 'keyboard', id: 'keys', label: 'Keys', low: 36, high: 84 }],
  }),
  voices: (ch) => [
    {
      id: 'midi',
      label: `Channel ${ch.midi}`,
      part: 'midi',
      channel: ch.midi!,
      role: 'pitched',
      about: 'notes on the channel set on its page; what sounds is whatever the device makes of them',
      seen: 'MIDI 1.0: Note On and Note Off',
    },
  ],
  leftOut: [{ what: 'Its controls, what its programs hold and SysEx', why: 'nothing documents them here yet: learned on its page (decision 027), or its own driver' }],
  sources: ['MIDI 1.0 Detailed Specification (the MIDI Association)'],
};

const MIDI_LAYERS: readonly Layer[] = [
  {
    id: 'identity',
    capability: {
      what: 'Asked who it is on Read',
      tier: 'read',
      standing: 'done',
      needs: ['midi'],
      via: 'the Universal Device Inquiry (F0 7E 7F 06 01 F7), sent only when the person reads it',
    },
    gives: { read: (link) => askIdentity(link) },
  },
  {
    id: 'notes',
    capability: {
      what: 'Played by notes on a channel set on its page, a voice for scores and auditions',
      tier: 'spec',
      standing: 'done',
      needs: ['midi'],
      via: 'Note On and Note Off (decisions 020 and 068)',
    },
    // and its programs, MIDI 1.0's program change on its channel (decision 153), which a driver of its own says instead
    gives: { remoteControl: GENERIC_CONTROL, parameters: [MIDI_PROGRAM] },
  },
  {
    id: 'probed',
    capability: {
      what: 'Probed by default: asked who it is, played, its programs switched and its CCs swept, heard on the inputs it reaches',
      tier: 'read',
      standing: 'done',
      needs: ['midi', 'audio-in'],
      via: 'the device probe (decisions 101 and 158); a driver of its own makes it a tool on demand',
    },
    gives: { probing: PROBED_BY_DEFAULT },
  },
  {
    id: 'listened',
    capability: {
      what: 'What it sends heard in the MIDI log, its controls learned on its page',
      tier: 'read',
      standing: 'done',
      needs: ['midi'],
      via: 'the MIDI log and learned controls (decision 027)',
    },
    gives: {},
  },
];

/** The root line: what MIDI 1.0 lets any device be asked and played, every stock line's base (decision 077). */
export const MIDI_1_0: Firmware = { id: 'midi@1.0', line: 'midi', version: '1.0', seen: 'MIDI 1.0 Detailed Specification', adds: MIDI_LAYERS };

/** Any MIDI port no driver claims; Linux's own loopback is none. */
export const GENERIC_HARDWARE: Hardware = {
  id: 'midi-device',
  name: 'MIDI device',
  maker: 'any maker',
  recovery: 'none needed: it is played notes and asked who it is, nothing it keeps',
  ports: [{ pattern: /./, except: /^Midi Through\b/i, seen: 'any MIDI port no other driver claims (decision 081)' }],
  generic: true,
};

export const GENERIC_MIDI_DRIVER = foldFirmware(GENERIC_HARDWARE, MIDI_1_0);

/** Whether the device probe is a default operation for a device of this driver (decision 158): yes where no driver of its own says otherwise. */
export const probedByDefault = (driver: Pick<Driver, 'probing'> | undefined): boolean => driver?.probing?.byDefault ?? true;

/**
 * Whether a device of a driver is found on a port, by its MIDI port's name, its audio's or its identity's reply, so a
 * probe can reach it: this computer is found by none, always here (decision 167).
 */
export const foundByPorts = (driver: Pick<Driver, 'ports' | 'audio' | 'identity'> | undefined): boolean =>
  !driver || driver.ports.length > 0 || !!driver.audio?.length || !!driver.identity;
