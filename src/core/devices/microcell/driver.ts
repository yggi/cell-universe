/**
 * Devices running yggi/microcell firmware (decision 157), a family of our own making: what they say of themselves is
 * their vendor's document, their manifest, kept here at a commit of microcell and compared on Read with the hash a unit
 * says. ChromaField, an ESP32 LED field that renders MIDI as light, and ChipCell, a four-voice retro chip synth: each
 * a model of the family, its controls and programs read from its manifest and set over its configuration port by the
 * microcell control protocol, built here from the same few facts (`microcellDriver`). Read, not run (cell-universe#60).
 */
import {
  foldFirmware,
  hardwareOf,
  INQUIRY,
  isIdentityReply,
  MIDI_1_0,
  PROBED_ON_DEMAND,
  namedIdentity,
  readIdentity,
  type DeviceState,
  type Driver,
  type Firmware,
  type HardwareFamily,
  type DeviceLook,
  type Jack,
  type Link,
} from '../sdk';
import { CHIPCELL_JACKS, CHIPCELL_SOURCE, CHROMAFIELD_JACKS, CHROMAFIELD_SOURCE } from './jacks';
import { CHIPCELL_COMMIT, CHIPCELL_MANIFEST, CHIPCELL_MANIFEST_TEXT, CHROMAFIELD_MANIFEST, CHROMAFIELD_MANIFEST_TEXT, MICROCELL_COMMIT, type Manifest } from './manifest';
import { chipcellModel, chromafieldModel } from './model';
import { chromaParameters, chromaParts } from './parameters';
import { CMD, fnv1a, isReply, MANUFACTURER, MICROCELL_DOC, MICROCELL_FAMILY, MICROCELL_MODELS, readHello, request } from './protocol';

export const MICROCELL_FAMILY_HW: HardwareFamily = {
  id: 'microcell',
  label: 'microcell',
  maker: 'microcell',
  recovery: `its firmware flashed again over USB or Wi-Fi from yggi/microcell (pio run -t upload, or its web UI's Firmware Update); its settings in its flash, its snapshots stored only by the person's word (${MICROCELL_DOC})`,
  ports: [],
};

/** What tells one microcell device from another: its names, its model code, its manifest, its jacks and its look. */
interface MicrocellSpec {
  readonly id: string;
  readonly name: string;
  /** Its id in its manifest and hello, as its firmware writes it. */
  readonly device: string;
  readonly model: number;
  readonly manifest: Manifest;
  readonly manifestText: string;
  readonly source: string;
  readonly board: string;
  readonly jacks: readonly Jack[];
  readonly look: DeviceLook;
  readonly commit: string;
  readonly what: string;
  readonly modelOf: NonNullable<Driver['model']>;
}

function microcellDriver(spec: MicrocellSpec): Driver {
  const line = `microcell-${spec.device}`;
  const hardware = hardwareOf(MICROCELL_FAMILY_HW, {
    id: spec.id,
    name: spec.name,
    title: spec.name,
    identity: {
      manufacturer: [MANUFACTURER],
      family: MICROCELL_FAMILY,
      model: spec.model,
      seen: `${MICROCELL_DOC}: F0 7E 7F 06 02 7D 01 00 ${spec.model.toString(16).padStart(2, '0').toUpperCase()} 00 <major minor patch 0> F7`,
    },
    ports: [
      {
        pattern: new RegExp(`^${spec.name} Config$`, 'i'),
        seen: `${spec.source}, ${spec.board}: the second USB cable's jack named "${spec.name} Config"; as Linux and macOS name it, read, not yet seen; Windows names a second cable its own way`,
      },
    ],
    siblings: [
      {
        role: 'music',
        label: 'its music port, every channel content unless a management channel is set',
        ports: [{ pattern: new RegExp(`^${spec.name}$`, 'i'), seen: `${spec.source}, ${spec.board}: USB product and first cable "${spec.name}"` }],
      },
    ],
    jacks: spec.jacks,
    look: spec.look,
    documents: [
      {
        id: 'control-protocol',
        title: 'The microcell control protocol',
        kind: 'midi',
        url: 'https://github.com/yggi/microcell/blob/main/docs/control-protocol.md',
        format: 'html',
        language: 'en',
        fetchable: false,
        seen: `yggi/microcell @ ${spec.commit}`,
      },
    ],
    support: `https://github.com/yggi/microcell/tree/main/devices/${spec.device}`,
  });

  const expectedHash = fnv1a(spec.manifestText);

  /** Its read: who it is (the inquiry), then its hello: its firmware, its management channel, and whether it runs the controls this driver knows. */
  async function read(link: Link): Promise<DeviceState> {
    const problems: string[] = [];
    const reply = await link.request(INQUIRY, isIdentityReply, 1000);
    const id = reply ? readIdentity(reply) : null;
    if (!id) problems.push('no reply to the Universal Device Inquiry in a second');
    const h = await link.request(request(CMD.hello), isReply(CMD.helloReply), 1000);
    const hello = h ? readHello(h) : null;
    if (!hello) problems.push('no hello in a second: its firmware may be older than the control protocol');
    if (hello && hello.hash !== expectedHash)
      problems.push(`its manifest (${hex(hello.hash)}) is not the one this driver knows (${hex(expectedHash)}, ${spec.name} ${spec.manifest.version}): its controls may differ`);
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
      ...(hello ? { firmware: `${line}@${hello.firmware}` } : {}),
      ...(id ? { identity: id } : {}),
    };
  }

  /**
   * Its line, from its first release on the control protocol: what its manifest declares, set by NRPN on its
   * configuration port, its snapshots and engine presets recalled by Bank Select and Program Change; nothing stored on
   * it, no SysEx but the inquiry, the hello and the manifest's reads.
   */
  const stock: Firmware = {
    id: `${line}@unread`,
    line,
    version: 'unread',
    seen: `${MICROCELL_DOC}; the release a unit runs read from its hello`,
    base: MIDI_1_0,
    // its notes go to its music port, which this driver does not speak by; a voice there is to come
    removes: ['notes'],
    replaces: [
      // its own driver knows it: the device probe a tool on demand (decision 158)
      PROBED_ON_DEMAND,
      {
        id: 'identity',
        capability: {
          what: 'Found and identified, its firmware, management channel and manifest read',
          tier: 'read',
          standing: 'done',
          needs: ['midi'],
          via: `the Universal Device Inquiry and the protocol's hello (F0 7D 6D 63 01 F7), ${MICROCELL_DOC}`,
        },
        gives: { read, probe: async (link) => !!(await link.request(request(CMD.hello), isReply(CMD.helloReply), 1000)) },
      },
    ],
    adds: [
      {
        id: 'controls',
        capability: {
          what: spec.what,
          tier: 'spec',
          standing: 'done',
          needs: ['midi'],
          via: `NRPN (14 bits), Bank Select and Program Change on its configuration port, as ${MICROCELL_DOC} writes them`,
        },
        gives: {
          engines: spec.manifest.engines.map((e) => e.id),
          parts: chromaParts(spec.manifest),
          parameters: chromaParameters(spec.manifest),
          model: spec.modelOf,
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

  return foldFirmware(hardware, stock);
}

const hex = (n: number) => n.toString(16).padStart(8, '0');

export const CHROMAFIELD_LINE = 'microcell-chromafield';
export const CHIPCELL_LINE = 'microcell-chipcell';

export const CHROMAFIELD_DRIVER: Driver = microcellDriver({
  id: 'microcell-chromafield',
  name: 'ChromaField',
  device: 'chromafield',
  model: MICROCELL_MODELS.chromafield,
  manifest: CHROMAFIELD_MANIFEST,
  manifestText: CHROMAFIELD_MANIFEST_TEXT,
  source: CHROMAFIELD_SOURCE,
  board: 'board_chromafield.h',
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
  commit: MICROCELL_COMMIT,
  what: 'Every control its manifest declares set, its snapshots and both engines’ presets recalled',
  modelOf: chromafieldModel,
});

export const CHIPCELL_DRIVER: Driver = microcellDriver({
  id: 'microcell-chipcell',
  name: 'ChipCell',
  device: 'chipcell',
  model: MICROCELL_MODELS.chipcell,
  manifest: CHIPCELL_MANIFEST,
  manifestText: CHIPCELL_MANIFEST_TEXT,
  source: CHIPCELL_SOURCE,
  board: 'board_chipcell.h',
  jacks: CHIPCELL_JACKS,
  // a small board on a dark base: its ESP32 module, a piezo disc, and its two MIDI sockets
  look: {
    aspect: 1.6,
    body: '#1a1d1a',
    ink: '#3c443c',
    parts: [
      { kind: 'rect', x: 8, y: 12, w: 34, h: 40, fill: '#2a2f2a', round: 2 },
      { kind: 'rect', x: 46, y: 18, w: 16, h: 28, fill: '#8a8f7a', round: 8 },
      { kind: 'din', x: 66, y: 10, w: 26, h: 20 },
      { kind: 'din', x: 66, y: 34, w: 26, h: 20 },
    ],
    seen: `drawn after what it is (${CHIPCELL_SOURCE}, README.md): an ESP32 module and its sockets, built by hand; not a picture of a unit`,
  },
  commit: CHIPCELL_COMMIT,
  what: 'Every control its manifest declares set, its snapshots, patches and kits recalled',
  modelOf: chipcellModel,
});

/** Each one's read, by name (`<driver>.read`). */
export const readChromafield = (link: Link): Promise<DeviceState> => CHROMAFIELD_DRIVER.read!(link);
export const readChipcell = (link: Link): Promise<DeviceState> => CHIPCELL_DRIVER.read!(link);
