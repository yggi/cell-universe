/**
 * Devices running yggi/microcell firmware (decision 157), a family of our own making: what they say of themselves is
 * their vendor's document, their manifest, kept here at a commit of microcell and compared on Read with the hash a unit
 * says. ChromaField is the first: an ESP32 LED field that renders MIDI as light, its controls and programs read from
 * its manifest and set over its configuration port by the microcell control protocol. Read, not run (cell-universe#60).
 */
import {
  foldFirmware,
  hardwareOf,
  INQUIRY,
  isIdentityReply,
  MIDI_1_0,
  namedIdentity,
  readIdentity,
  type DeviceState,
  type Driver,
  type Firmware,
  type HardwareFamily,
  type Link,
} from '../sdk';
import { CHROMAFIELD_JACKS, CHROMAFIELD_SOURCE } from './jacks';
import { CHROMAFIELD_MANIFEST, CHROMAFIELD_MANIFEST_TEXT, MICROCELL_COMMIT } from './manifest';
import { chromafieldModel } from './model';
import { chromaParameters, chromaParts } from './parameters';
import { CMD, fnv1a, isReply, MANUFACTURER, MICROCELL_DOC, MICROCELL_FAMILY, MICROCELL_MODELS, readHello, request } from './protocol';

export const MICROCELL_FAMILY_HW: HardwareFamily = {
  id: 'microcell',
  label: 'microcell',
  maker: 'microcell',
  recovery: `its firmware flashed again over USB or Wi-Fi from yggi/microcell (pio run -t upload, or its web UI's Firmware Update); its settings in its flash, its snapshots stored only by the person's word (${MICROCELL_DOC})`,
  ports: [],
};

export const CHROMAFIELD_LINE = 'microcell-chromafield';

export const CHROMAFIELD_HARDWARE = hardwareOf(MICROCELL_FAMILY_HW, {
  id: 'microcell-chromafield',
  name: 'ChromaField',
  title: 'ChromaField',
  identity: {
    manufacturer: [MANUFACTURER],
    family: MICROCELL_FAMILY,
    model: MICROCELL_MODELS.chromafield,
    seen: `${MICROCELL_DOC}: F0 7E 7F 06 02 7D 01 00 01 00 <major minor patch 0> F7`,
  },
  ports: [
    {
      pattern: /^ChromaField Config$/i,
      seen: `${CHROMAFIELD_SOURCE}, board_chromafield.h: the second USB cable's jack named "ChromaField Config"; as Linux and macOS name it, read, not yet seen; Windows names a second cable its own way`,
    },
  ],
  siblings: [
    {
      role: 'music',
      label: 'its music port, every channel content unless a management channel is set',
      ports: [{ pattern: /^ChromaField$/i, seen: `${CHROMAFIELD_SOURCE}, board_chromafield.h: USB product and first cable "ChromaField"` }],
    },
  ],
  jacks: CHROMAFIELD_JACKS,
  // a square field of light in a dark frame: the LEDs, and the strip of its USB and MIDI IN below
  look: {
    aspect: 1,
    body: '#15161a',
    ink: '#3a3d44',
    parts: [
      { kind: 'screen', x: 8, y: 8, w: 84, h: 72 },
      { kind: 'buttons', x: 30, y: 86, w: 40, h: 8, cols: 2, rows: 1 },
    ],
    seen: `drawn after what it is (${CHROMAFIELD_SOURCE}, README.md): a matrix of LEDs, any size; not a picture of a unit`,
  },
  documents: [
    {
      id: 'control-protocol',
      title: 'The microcell control protocol',
      kind: 'midi',
      url: 'https://github.com/yggi/microcell/blob/main/docs/control-protocol.md',
      format: 'html',
      language: 'en',
      fetchable: false,
      seen: `yggi/microcell @ ${MICROCELL_COMMIT}`,
    },
  ],
  support: 'https://github.com/yggi/microcell/tree/main/devices/chromafield',
});

const expectedHash = fnv1a(CHROMAFIELD_MANIFEST_TEXT);
const hex = (n: number) => n.toString(16).padStart(8, '0');

/** Its read: who it is (the inquiry), then its hello: its firmware, its management channel, and whether it runs the controls this driver knows. */
export async function readChromafield(link: Link): Promise<DeviceState> {
  const problems: string[] = [];
  const reply = await link.request(INQUIRY, isIdentityReply, 1000);
  const id = reply ? readIdentity(reply) : null;
  if (!id) problems.push('no reply to the Universal Device Inquiry in a second');
  const h = await link.request(request(CMD.hello), isReply(CMD.helloReply), 1000);
  const hello = h ? readHello(h) : null;
  if (!hello) problems.push('no hello in a second: its firmware may be older than the control protocol');
  if (hello && hello.hash !== expectedHash)
    problems.push(
      `its manifest (${hex(hello.hash)}) is not the one this driver knows (${hex(expectedHash)}, ChromaField ${CHROMAFIELD_MANIFEST.version}): its controls may differ`,
    );
  return {
    facts: [
      ...(id ? namedIdentity(id) : []),
      ...(hello
        ? [
            { label: 'Firmware', value: hello.firmware },
            { label: 'Management channel', value: hello.management ? `channel ${hello.management}` : 'off' },
            { label: 'Manifest', value: hex(hello.hash) },
          ]
        : []),
    ],
    held: [],
    placements: [],
    problems,
    ...(hello ? { firmware: `${CHROMAFIELD_LINE}@${hello.firmware}` } : {}),
    ...(id ? { identity: id } : {}),
  };
}

/**
 * ChromaField's line, from 0.2.0 (the control protocol): what its manifest declares, set by NRPN on its configuration
 * port, its snapshots and engine presets recalled by Bank Select and Program Change; nothing stored on it, no SysEx
 * but the inquiry, the hello and the manifest's reads.
 */
export const CHROMAFIELD_STOCK: Firmware = {
  id: `${CHROMAFIELD_LINE}@unread`,
  line: CHROMAFIELD_LINE,
  version: 'unread',
  seen: `${MICROCELL_DOC}; the release a unit runs read from its hello`,
  base: MIDI_1_0,
  // its notes go to its music port, which this driver does not speak by; a voice there is to come
  removes: ['notes'],
  replaces: [
    {
      id: 'identity',
      capability: {
        what: 'Found and identified, its firmware, management channel and manifest read',
        tier: 'read',
        standing: 'done',
        needs: ['midi'],
        via: `the Universal Device Inquiry and the protocol's hello (F0 7D 6D 63 01 F7), ${MICROCELL_DOC}`,
      },
      gives: { read: readChromafield, probe: async (link) => !!(await link.request(request(CMD.hello), isReply(CMD.helloReply), 1000)) },
    },
  ],
  adds: [
    {
      id: 'controls',
      capability: {
        what: 'Every control its manifest declares set, its snapshots and both engines’ presets recalled',
        tier: 'spec',
        standing: 'done',
        needs: ['midi'],
        via: `NRPN (14 bits), Bank Select and Program Change on its configuration port, as ${MICROCELL_DOC} writes them`,
      },
      gives: {
        engines: CHROMAFIELD_MANIFEST.engines.map((e) => e.id),
        parts: chromaParts(CHROMAFIELD_MANIFEST),
        parameters: chromaParameters(CHROMAFIELD_MANIFEST),
        model: chromafieldModel,
      },
    },
    {
      id: 'store',
      capability: {
        what: 'A snapshot stored on it, and presets of its engines kept on it',
        tier: 'spec',
        standing: 'planned',
        needs: ['midi'],
        via: `SysEx dump (22) of the slot first, then store (24), ${MICROCELL_DOC}; asked first (decision 022)`,
      },
      gives: {},
    },
  ],
};

export const CHROMAFIELD_DRIVER: Driver = foldFirmware(CHROMAFIELD_HARDWARE, CHROMAFIELD_STOCK);
