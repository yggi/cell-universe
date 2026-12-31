/**
 * Devices running yggi/microcell firmware (decision 157), a family of our own making: what they say of themselves is
 * their vendor's document, their manifest, kept here at a commit of microcell and compared on Read with the hash a unit
 * says. ChromaField, an ESP32 LED field that renders MIDI as light, ChipCell, a four-voice retro chip synth, and
 * SoundPal, a handheld playing that synth with touch pads, a joystick and an encoder: each a model of the family,
 * its controls and programs read from its manifest and set over its configuration port by the microcell control
 * protocol, built here from the same few facts (`microcellDriver`). A model with input modules also says its inputs and
 * default routes, and its live routes are read (decision 159). Companion, an AtomS3R between a Launchkey and its gear,
 * is reached over DIN through a MIDI interface, no music port, no updates from here (decision 170). Read, not run
 * (cell-universe#60).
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
  type FirmwareUpdates,
  type HardwareFamily,
  type DeviceLook,
  type Jack,
  type Layer,
  type Link,
  type ReadOptions,
  type Through,
} from '../sdk';
import {
  CHIPCELL_JACKS,
  CHIPCELL_SOURCE,
  CHROMAFIELD_JACKS,
  CHROMAFIELD_SOURCE,
  COMPANION_JACKS,
  COMPANION_SOURCE,
  COMPANION_THROUGH,
  FIFTH_JACKS,
  FIFTH_SOURCE,
  PROTOCELL_JACKS,
  PROTOCELL_SOURCE,
  SOUNDPAL_JACKS,
  SOUNDPAL_SOURCE,
} from './jacks';
import {
  CHIPCELL_COMMIT,
  CHIPCELL_MANIFEST,
  CHIPCELL_MANIFEST_TEXT,
  CHROMAFIELD_MANIFEST,
  CHROMAFIELD_MANIFEST_TEXT,
  MICROCELL_COMMIT,
  COMPANION_COMMIT,
  COMPANION_MANIFEST,
  COMPANION_MANIFEST_TEXT,
  FIFTH_COMMIT,
  FIFTH_MANIFEST,
  FIFTH_MANIFEST_TEXT,
  PROTOCELL_COMMIT,
  PROTOCELL_MANIFEST,
  PROTOCELL_MANIFEST_TEXT,
  SOUNDPAL_COMMIT,
  SOUNDPAL_MANIFEST,
  SOUNDPAL_MANIFEST_TEXT,
  type Manifest,
  type ManifestRoute,
} from './manifest';
import { chipcellModel, chromafieldModel, companionModel, fifthModel, protocellModel, soundpalModel } from './model';
import { CELLS_DOC } from './cells';
import { FILES_DOC } from './files';
import { pinsOf } from './inputs';
import { manifestGraph, manifestTransport } from './graph';
import { chromaParameters, chromaParts } from './parameters';
import { layoutControl, microcellControl, MUSIC_PORT, type MicrocellNotes } from './remote';
import { CMD, fnv1a, isReply, manifestTextAs, MANUFACTURER, MICROCELL_DOC, MICROCELL_FAMILY, MICROCELL_MODELS, readHello, readManifestText, request } from './protocol';
import { manifestOnPages, MICROCELL_FLASHER, MICROCELL_KEYS, MICROCELL_RELEASES, microcellOffers } from './feed';
import { readRoutes } from './routes';
import { confirmUpdate, sendUpdate, unitUpdates, updateStatus } from './update';

const MICROCELL_UPDATES_DOC = 'yggi/microcell docs/control-protocol.md ("Updates") and docs/releases.md @ ec1680f';

/** How a model is updated from here (decision 161): its releases on microcell's Pages, written over SysEx on its configuration port. */
function microcellUpdates(device: string, model: number): FirmwareUpdates {
  return {
    index: MICROCELL_RELEASES,
    via: `microcell's Pages (index.json, release.json), then SysEx 40 to 47 on its configuration port, ${MICROCELL_UPDATES_DOC}`,
    flasher: MICROCELL_FLASHER,
    keys: MICROCELL_KEYS,
    offers: (get, _model, options) => microcellOffers(get, device, options),
    async status(link) {
      const s = await updateStatus(link);
      if (typeof s === 'string') return s;
      if (s.model !== model || s.device !== device) return `it says it is ${s.device} (model ${s.model}), not ${device} (model ${model})`;
      return unitUpdates(s);
    },
    write: (link, image, progress) => sendUpdate(link, image, model, progress),
    keep: (link) => confirmUpdate(link),
  };
}

export const MICROCELL_FAMILY_HW: HardwareFamily = {
  id: 'microcell',
  label: 'microcell',
  maker: 'microcell',
  recovery: `an update over MIDI that fails its own checks, or is not kept, boots the release it ran before; a full flash over USB from microcell's flasher (${MICROCELL_FLASHER}) or pio run -t upload, which no signature stops; its settings in its flash, kept through an update, its snapshots stored only by the person's word (${MICROCELL_DOC})`,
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
  /** What passes it from a jack in to a jack out, where known. */
  readonly through?: readonly Through[];
  readonly look: DeviceLook;
  readonly commit: string;
  readonly what: string;
  readonly modelOf: NonNullable<Driver['model']>;
  /** Where its notes go on its music port, and what they do (decision 164); none where it has no music port. */
  readonly notes?: MicrocellNotes;
  /**
   * How it is reached (decision 170): `usb`, its two cables named after it (the configuration port and the music port);
   * `din`, its configuration port a DIN in and its replies a DIN out, through a MIDI interface whose port's name is the
   * interface's, so it is found by what it answers.
   */
  readonly reach?: 'usb' | 'din';
  /** Updated from here over SysEx (decision 161); false where its firmware takes no updates that way. */
  readonly updates?: boolean;
  /** The light it makes from what it plays (decision 164), where it has LEDs its firmware renders. */
  readonly light?: { readonly what: string; readonly seen: string };
}

function microcellDriver(spec: MicrocellSpec): Driver {
  const graph = manifestGraph(spec.manifest);
  const transport = graph && manifestTransport(spec.manifest);
  const line = `microcell-${spec.device}`;
  const din = spec.reach === 'din';
  const updates = spec.updates !== false;
  const notes = spec.notes;
  // a model that draws its own face: that face, from its manifest, its remote control (decision 171)
  const ownFace = notes ? undefined : layoutControl(spec.manifest);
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
    // by USB, its cables by name; over DIN, its port the interface's, found by what it answers (decision 170)
    ports: din
      ? []
      : [
          {
            pattern: new RegExp(`^${spec.name} Config$`, 'i'),
            seen: `${spec.source}, ${spec.board}: the second USB cable's jack named "${spec.name} Config"; as Linux and macOS name it, read, not yet seen; Windows names a second cable its own way`,
          },
          // where a system names both cables by the product alone, the second of the two (the firmware's cable 1)
          {
            pattern: new RegExp(`^${spec.name}$`, 'i'),
            nth: 1,
            alike: 2,
            seen: `the owner's ChromaField in Chrome, 2026-12-13: its two cables both named "ChromaField", its jack names unused; the configuration port taken as the second, as the firmware numbers its cables (${spec.source}), not yet seen answering`,
          },
          {
            pattern: new RegExp(`^MIDI(?:IN|OUT)2 \\(${spec.name}\\)$`, 'i'),
            system: 'windows',
            seen: `Windows' names for a second cable (MIDIIN2/MIDIOUT2 and the product), as Zoom documents the L6max's (decision 081); read, not yet seen for ${spec.name}`,
          },
        ],
    siblings: din
      ? []
      : [
          {
            role: MUSIC_PORT,
            label: spec.notes
              ? 'its music port, every channel content unless a management channel is set'
              : 'its music port, its clock out; nothing played on it from here (decision 171)',
            // its notes played here, not on its configuration port (decision 164)
            plays: !!spec.notes,
            ports: [
              {
                pattern: new RegExp(`^${spec.name}$`, 'i'),
                nth: 0,
                alike: 2,
                seen: `the owner's ChromaField in Chrome, 2026-12-13: the first of its two ports named "${spec.name}"`,
              },
              { pattern: new RegExp(`^${spec.name}$`, 'i'), alike: 1, seen: `${spec.source}, ${spec.board}: USB product and first cable "${spec.name}"` },
            ],
          },
        ],
    jacks: spec.jacks,
    ...(spec.through ? { through: spec.through } : {}),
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
    ...(updates ? { updates: microcellUpdates(spec.device, spec.model) } : {}),
  });

  const expectedHash = fnv1a(spec.manifestText);

  /** A manifest that is this device's and says the hash it is said by: the text, parsed; else why not. */
  function itsOwn(text: string, hash: number): Manifest | string {
    if (fnv1a(text) !== hash) return `its hash is ${hex(fnv1a(text))}`;
    try {
      const m = JSON.parse(text) as Manifest;
      if (m.device !== spec.device || !Array.isArray(m.controls)) return `it is no manifest of ${spec.device}'s`;
      return m;
    } catch {
      return 'it is no JSON';
    }
  }

  /**
   * Its read: who it is (the inquiry), then its hello: its firmware, its management channel, and whether it runs the
   * controls this driver knows; where it doesn't, the manifest it runs, kept under its hash or read from it (decision 172).
   */
  async function read(link: Link, options: ReadOptions = {}): Promise<DeviceState> {
    const problems: string[] = [];
    const reply = await link.request(INQUIRY, isIdentityReply, 1000);
    const id = reply ? readIdentity(reply) : null;
    if (!id) problems.push('no reply to the Universal Device Inquiry in a second');
    const h = await link.request(request(CMD.hello), isReply(CMD.helloReply), 1000);
    const hello = h ? readHello(h) : null;
    if (!hello) problems.push('no hello in a second: its firmware may be older than the control protocol');
    // the controls this driver knows, as its build writes them: the same table in another version's build is known
    const known = !!hello && (hello.hash === expectedHash || hello.hash === fnv1a(manifestTextAs(spec.manifestText, hello.firmware)));
    // controls this driver doesn't keep: the manifest it runs, kept here under its hash, else read from it (SysEx 03)
    let own: { readonly text: string; readonly manifest: Manifest; readonly from: string } | null = null;
    if (hello && !known) {
      const kept = options.keptManifest?.(hello.hash);
      const keptOwn = kept ? itsOwn(kept, hello.hash) : null;
      if (kept && typeof keptOwn !== 'string' && keptOwn) own = { text: kept, manifest: keptOwn, from: 'kept in this browser' };
      // published by its CI on microcell's Pages under that hash: fetched rather than asked of it a chunk at a time
      const pages = !own && options.fetchText ? await manifestOnPages(options.fetchText, spec.device, hello.hash) : null;
      const pagesOwn = pages ? itsOwn(pages.text, hello.hash) : null;
      if (pages && pagesOwn && typeof pagesOwn !== 'string') own = { text: pages.text, manifest: pagesOwn, from: `fetched from ${pages.url}` };
      if (!own && !options.signal?.aborted) {
        const text = await readManifestText(link);
        const read = text === null ? 'a chunk did not come in half a second' : itsOwn(text, hello.hash);
        if (text !== null && typeof read !== 'string') own = { text, manifest: read, from: `read from it, ${text.length} bytes` };
        else
          problems.push(
            `its manifest (${hex(hello.hash)}) is not the one this driver knows (${hex(expectedHash)}, ${spec.name} ${spec.manifest.version}), and its own could not be read (${read}): its controls may differ`,
          );
      }
    }
    // its live routes, where it has inputs and runs a manifest that names them
    const runs = own?.manifest ?? (known ? spec.manifest : null);
    const routes = runs?.inputs ? await readRoutes(link, runs) : null;
    if (runs?.inputs && !routes) problems.push('no routes in half a second (SysEx 30)');
    return {
      facts: [
        ...(id ? namedIdentity(id) : []),
        ...(hello
          ? [
              { label: 'Firmware', value: hello.firmware },
              { label: 'Management channel', value: hello.management ? `channel ${hello.management}` : 'off' },
              {
                label: 'Manifest',
                value: own ? `${hex(hello.hash)}, its own: ${own.manifest.controls.length} controls, ${own.from}` : hex(hello.hash),
              },
            ]
          : []),
        ...(routes ? [{ label: 'Routes', value: routesSaid(routes, runs?.routes ?? []) }] : []),
      ],
      held: [],
      // (what it keeps in slots and on its card is read by their own tools: as last known)
      placements: options.placed ?? [],
      problems,
      ...(hello ? { firmware: `${line}@${hello.firmware}` } : {}),
      ...(id ? { identity: id } : {}),
      ...(own ? { manifest: own.text } : {}),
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
    // nothing it plays from here where it has no music port: on its configuration port every message is control
    ...(notes ? {} : { removes: ['notes'] }),
    replaces: [
      // its notes on its music port (decision 164): a melody and drums, its face, its controls by NRPN on its configuration port
      ...(notes
        ? ([
            {
              id: 'notes',
              capability: {
                what: 'Played live on its music port, a melody and drums, its performance controls and every other on its face',
                tier: 'spec',
                standing: 'done',
                needs: ['midi'],
                via: `notes on its music port, NRPN on its configuration port, ${MICROCELL_DOC}; its channels: ${notes.channels}`,
              },
              gives: { remoteControl: microcellControl(spec.manifest, notes) },
            },
          ] satisfies Layer[])
        : []),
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
          parameters: chromaParameters(spec.manifest),
          model: spec.modelOf,
          // its parts on its configuration port, where no remote control declares them (no music port)
          ...(notes || ownFace ? {} : { parts: chromaParts(spec.manifest) }),
        },
      },
      // its own face, as its screen draws it (decision 171)
      ...(ownFace
        ? ([
            {
              id: 'face',
              capability: {
                what: 'Its own face, the pages its screen draws, its controls set by NRPN on its configuration port',
                tier: 'spec',
                standing: 'done',
                needs: ['midi'],
                via: `its manifest's layouts.face (this app's DeviceFace shape), NRPN on its configuration port, ${MICROCELL_DOC}`,
              },
              gives: { remoteControl: ownFace },
            },
          ] satisfies Layer[])
        : []),
      ...(spec.manifest.inputs
        ? [
            {
              id: 'routes',
              capability: {
                what: `Its ${spec.manifest.inputs.length} inputs and where its routes send them read: its firmware's ${spec.manifest.routes?.length ?? 0} and those it holds`,
                tier: 'read' as const,
                standing: 'done' as const,
                needs: ['midi' as const],
                via: `its manifest's inputs and routes, and SysEx 30 (routes, 12 bytes each), ${MICROCELL_DOC}`,
              },
              gives: {},
            },
            ...(pinsOf(spec.manifest).length
              ? []
              : [
                  {
                    id: 'route-edit',
                    capability: {
                      what: 'Its routes set, stored and reset from here',
                      tier: 'spec' as const,
                      standing: 'planned' as const,
                      needs: ['midi' as const],
                      via: `SysEx 32 (set a route), 34 (store) and 35 (the defaults again), ${MICROCELL_DOC}; asked first (decision 022)`,
                    },
                    gives: {},
                  },
                ]),
          ]
        : []),
      // its bare pins on one page (decision 195): as they stand, what each plays, learned, their pressure to a knob
      ...(pinsOf(spec.manifest).length
        ? ([
            {
              id: 'pins',
              capability: {
                what: `Its ${pinsOf(spec.manifest).length} bare pins shown as they stand: what each plays and on which channel, one learned, its pressure routed to a knob of the instrument there, and the channels' instruments`,
                tier: 'spec',
                standing: 'done',
                needs: ['midi'],
                via: `SysEx 36 (inputs), 32 and 34 (a route set and kept) and NRPN on its configuration port, ${MICROCELL_DOC}`,
              },
              gives: {
                tools: [
                  {
                    id: 'pins',
                    label: 'Pins',
                    group: 'edit' as const,
                    page: 'controls' as const,
                    icon: 'link',
                    roles: ['control', 'synthesizer'] as const,
                    hint: 'its bare pins as they stand, what each plays, and the channels’ instruments',
                    online: true,
                  },
                ],
              },
            },
          ] satisfies Layer[])
        : []),
      // an engine's program edited live and kept as a page (cell-universe#301): the program editor (decision 146)
      ...(spec.manifest.controls.some((c) => c.preset && c.scope !== 'device')
        ? ([
            {
              id: 'program-edit',
              capability: {
                what: 'An engine’s program edited live on it: read as it holds it or from a factory preset, kept as a preset page, loaded back',
                tier: 'spec',
                standing: 'done',
                needs: ['midi'],
                via: `SysEx 12 (get all) and 22 (dump), NRPN on its configuration port, ${MICROCELL_DOC}; a load asked first, its Undo what was read before (decision 004)`,
              },
              gives: {
                tools: [
                  {
                    id: 'program-editor',
                    label: 'Program editor',
                    group: 'edit' as const,
                    page: 'voices' as const,
                    icon: 'edit',
                    roles: spec.light ? (['visual'] as const) : (['synthesizer'] as const),
                    hint: 'an engine’s preset controls, read, set, kept and loaded',
                    online: true,
                  },
                ],
              },
            },
          ] satisfies Layer[])
        : []),
      // pieces of cells kept in its slots and played as programs (decision 192), as its manifest says it takes them
      ...(spec.manifest.cells
        ? ([
            {
              id: 'cells-slots',
              capability: {
                what: `Instruments of cells sent to its ${spec.manifest.cells.last - spec.manifest.cells.first + 1} slots, played without this app; read back, erased, their own knobs turned`,
                tier: 'spec',
                standing: 'done',
                needs: ['midi'],
                via: `SysEx 70 to 7D on its configuration port, ${CELLS_DOC}; asked first, what a slot held read and kept before it is overwritten (decision 004)`,
              },
              gives: {
                tools: [
                  {
                    id: 'cells-slots',
                    label: 'Instruments',
                    group: 'edit' as const,
                    page: 'voices' as const,
                    icon: 'cells',
                    roles: ['synthesizer'] as const,
                    hint: 'what plays and its knobs, its slots, an instrument sent to one',
                    online: true,
                  },
                ],
              },
            },
          ] satisfies Layer[])
        : []),
      // the files on its card (decision 218), as its manifest says it gives them
      ...(spec.manifest.files
        ? ([
            {
              id: 'card-files',
              capability: {
                what: `The files on its card (${spec.manifest.files.folders.map((f) => f.slice(1)).join(', ')}) listed, backed up in the library, put back and erased`,
                tier: 'spec',
                standing: 'done',
                needs: ['midi'],
                via: `SysEx 52 to 5F on its configuration port, ${FILES_DOC}; a write asked first, what a file held read and kept before it is overwritten or erased (decision 004)`,
              },
              gives: {
                tools: [
                  {
                    id: 'card-files',
                    label: 'Card',
                    group: 'manage' as const,
                    icon: 'folder',
                    roles: [] as const,
                    hint: 'the files on its card: backed up, put back, erased',
                    online: true,
                  },
                ],
              },
            },
          ] satisfies Layer[])
        : []),
      // its LEDs, rendering what it plays (decision 164): a fact the roles read, nothing sent
      // its channels' instruments into its mix (decision 199), and the clock they play by
      ...(graph ? [{ id: 'inside', gives: { graph, ...(transport ? { transport } : {}) } }] : []),
      ...(spec.light ? [{ id: 'light', gives: { light: spec.light } }] : []),
      ...(updates
        ? ([
            {
              id: 'updates',
              capability: {
                what: 'Its firmware updated from here: a release from microcell’s Pages checked, sent, booted and kept, the running one its way back',
                tier: 'spec',
                standing: 'done',
                needs: ['midi'],
                via: `SysEx 40 to 47 on its configuration port, ${MICROCELL_UPDATES_DOC}; a firmware with MC_OTA_UPDATES (yggi/microcell#9); asked first, never by an agent (decision 161)`,
              },
              gives: {},
            },
          ] satisfies Layer[])
        : []),
      ...(spec.manifest.snapshots.slots
        ? ([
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
          ] satisfies Layer[])
        : []),
    ],
  };

  const driver: Driver = {
    ...foldFirmware(hardware, stock),
    // the same device on the manifest it brought (decision 172): its controls, face and routes as that manifest says
    learn: (text) => {
      const m = (() => {
        try {
          return JSON.parse(text) as Manifest;
        } catch {
          return null;
        }
      })();
      if (!m || m.device !== spec.device || !Array.isArray(m.controls)) return undefined;
      return microcellDriver({ ...spec, manifest: m, manifestText: text, commit: `its unit's own manifest ${hex(fnv1a(text))}` });
    },
  };
  MANIFEST_OF.set(driver, spec.manifest);
  return driver;
}

/** Each microcell driver's manifest, its package's or the one it was learned from (decision 172). */
const MANIFEST_OF = new WeakMap<Driver, Manifest>();

/** The manifest a microcell driver was built from, learned or its package's; undefined for any other driver. */
export const manifestOfDriver = (driver: Driver | undefined): Manifest | undefined => (driver ? MANIFEST_OF.get(driver) : undefined);

const hex = (n: number) => n.toString(16).padStart(8, '0');

/** How many routes it holds, and whether they are its firmware's or were edited on it. */
function routesSaid(live: readonly (ManifestRoute | null)[], defaults: readonly ManifestRoute[]): string {
  const same = live.length === defaults.length && live.every((r, i) => JSON.stringify(r) === JSON.stringify(defaults[i]));
  const unread = live.filter((r) => !r).length;
  return `${live.length}, ${same ? 'as its firmware ships them' : 'edited on it'}${unread ? ` (${unread} not read: an input or control this driver doesn't know)` : ''}`;
}

export const CHROMAFIELD_LINE = 'microcell-chromafield';
export const CHIPCELL_LINE = 'microcell-chipcell';
export const SOUNDPAL_LINE = 'microcell-soundpal';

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
      { kind: 'screen', x: 8, y: 8, w: 84, h: 72, tool: 'remote' },
      { kind: 'buttons', x: 30, y: 86, w: 40, h: 8, cols: 2, rows: 1 },
    ],
    seen: `drawn after what it is (${CHROMAFIELD_SOURCE}, README.md): a matrix of LEDs, any size; not a picture of a unit`,
  },
  commit: MICROCELL_COMMIT,
  what: 'Every control its manifest declares set, its snapshots and both engines’ presets recalled',
  modelOf: chromafieldModel,
  notes: {
    channels:
      'yggi/microcell lib/microcell_core/src/microcell/chroma/field.h @ 290638f: every channel of its music port is content, a style learned for each, channel 10 its drums',
    settable: 'any channel: it renders every one',
    drums: 'yggi/microcell lib/microcell_core/src/microcell/chroma/field.h @ 290638f: any note on channel 10 drawn as a drum',
    melody: 'lit on its field in the style it learned for the channel',
    beat: 'drawn as the beat behind the melody',
  },
  light: { what: 'its LED field, rendering the notes and drums it is sent', seen: `${CHROMAFIELD_SOURCE}, README.md: a WS2812 field rendering MIDI as light` },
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
      { kind: 'rect', x: 8, y: 12, w: 34, h: 40, fill: '#2a2f2a', round: 2, tool: 'remote' },
      { kind: 'rect', x: 46, y: 18, w: 16, h: 28, fill: '#8a8f7a', round: 8 },
      { kind: 'din', x: 66, y: 10, w: 26, h: 20 },
      { kind: 'din', x: 66, y: 34, w: 26, h: 20 },
    ],
    seen: `drawn after what it is (${CHIPCELL_SOURCE}, README.md): an ESP32 module and its sockets, built by hand; not a picture of a unit`,
  },
  commit: CHIPCELL_COMMIT,
  what: 'Every control its manifest declares set, its snapshots, patches and kits recalled',
  modelOf: chipcellModel,
  notes: {
    channels: `yggi/microcell devices/chipcell/src/controls.h @ 290638f: midi.melody_channel 1 and midi.rhythm_channel 10, its notes elsewhere unheard`,
    settable: 'set on it by its controls Melody channel and Rhythm channel',
    drums: "yggi/microcell lib/microcell_core/src/microcell/chip/kits.h @ 290638f: the General MIDI drum keys folded onto a kit's eight",
    melody: 'sounded by chip_melody, four voices',
    beat: 'sounded by chip_rhythm, the kit it holds',
  },
});

export const SOUNDPAL_DRIVER: Driver = microcellDriver({
  id: 'microcell-soundpal',
  name: 'SoundPal',
  device: 'soundpal',
  model: MICROCELL_MODELS.soundpal,
  manifest: SOUNDPAL_MANIFEST,
  manifestText: SOUNDPAL_MANIFEST_TEXT,
  source: SOUNDPAL_SOURCE,
  board: 'board_soundpal.h',
  jacks: SOUNDPAL_JACKS,
  // a handheld held sideways: the stick at the left, the 8x8 matrix as its screen, the encoder below it, five pads at the right
  look: {
    aspect: 1.8,
    body: '#2b2f3a',
    ink: '#4a5060',
    parts: [
      { kind: 'knobs', x: 6, y: 17, w: 20, h: 22, count: 1, fill: '#1c1f26' },
      { kind: 'screen', x: 34, y: 5, w: 32, h: 32, tool: 'remote' },
      { kind: 'knobs', x: 42, y: 40, w: 16, h: 12, count: 1 },
      { kind: 'pads', x: 72, y: 12, w: 24, h: 32, cols: 2, rows: 3, lit: '#5ad1ff' },
    ],
    seen: `drawn after what it is (${SOUNDPAL_SOURCE}, README.md): a joystick, an 8x8 matrix, an encoder and five touch pads; not a picture of a unit`,
  },
  commit: SOUNDPAL_COMMIT,
  what: 'Every control its manifest declares set, its snapshots, patches and kits recalled',
  modelOf: soundpalModel,
  notes: {
    channels: `yggi/microcell devices/soundpal/src/controls.h @ fc46cc7: midi.melody_channel 1 and midi.rhythm_channel 10, its notes elsewhere unheard`,
    settable: 'set on it by its controls Melody channel and Rhythm channel',
    drums: "yggi/microcell lib/microcell_core/src/microcell/chip/kits.h @ 290638f: the General MIDI drum keys folded onto a kit's eight",
    melody: 'sounded by chip_melody, four voices and lit on its matrix',
    beat: 'sounded by chip_rhythm, the kit it holds and lit on its matrix',
  },
  light: { what: 'its 8x8 matrix, rendering what it plays', seen: `${SOUNDPAL_SOURCE}, README.md: the chroma field lights its 8×8 matrix from what is played` },
});

export const COMPANION_LINE = 'microcell-companion';

export const COMPANION_DRIVER: Driver = microcellDriver({
  id: 'microcell-companion',
  name: 'KeyCompanion',
  device: 'companion',
  model: MICROCELL_MODELS.companion,
  manifest: COMPANION_MANIFEST,
  manifestText: COMPANION_MANIFEST_TEXT,
  source: COMPANION_SOURCE,
  board: 'board_atoms3r.h',
  jacks: COMPANION_JACKS,
  through: COMPANION_THROUGH,
  reach: 'din',
  // its firmware is flashed over USB or HTTP OTA on its own Wi-Fi page, not over MIDI (yggi/microcell#17)
  updates: false,
  // an AtomS3R: a small cube whose face is its screen and its button
  look: {
    aspect: 1,
    body: '#3a3d44',
    ink: '#5a5d63',
    parts: [{ kind: 'screen', x: 14, y: 14, w: 72, h: 72 }],
    seen: `drawn after what it is (${COMPANION_SOURCE}, README.md): an M5Stack AtomS3R, its face a screen that is its button; not a picture of a unit`,
  },
  commit: COMPANION_COMMIT,
  what: 'Every control its manifest declares set: its clock, the keys’ transposition, the SAM2695’s effects, the Circuit Tracks’ filter, its Cells loop, its eight tracks and the L6max’s strips',
  modelOf: companionModel,
});

export const FIFTH_LINE = 'microcell-fifth';

export const FIFTH_DRIVER: Driver = microcellDriver({
  id: 'microcell-fifth',
  name: 'fifth',
  device: 'fifth',
  model: MICROCELL_MODELS.fifth,
  manifest: FIFTH_MANIFEST,
  manifestText: FIFTH_MANIFEST_TEXT,
  source: FIFTH_SOURCE,
  board: 'board_tab5.h',
  jacks: FIFTH_JACKS,
  // full flash from the web flasher for now; MIDI updates once the P4 shows a second slot and rollback (yggi/microcell, the plan's sixth pick)
  updates: false,
  // an M5Stack Tab5 held landscape: its 5-inch screen nearly the whole of its face
  look: {
    aspect: 1.75,
    body: '#2a2c31',
    ink: '#4a4d55',
    parts: [{ kind: 'screen', x: 5, y: 4, w: 90, h: 49, tool: 'remote' }],
    seen: `drawn after what it is (${FIFTH_SOURCE}, README.md): an M5Stack Tab5, its 1280 x 720 screen held landscape; not a picture of a unit`,
  },
  commit: FIFTH_COMMIT,
  what: 'Every control its manifest declares set: its clock, the keys’ transposition, the SAM2695’s effects, the Circuit Tracks’ filter, its Cells loop, its eight tracks and the L6max’s strips',
  modelOf: fifthModel,
});

export const PROTOCELL_LINE = 'microcell-protocell';

export const PROTOCELL_DRIVER: Driver = microcellDriver({
  id: 'microcell-protocell',
  name: 'protocell',
  device: 'protocell',
  model: MICROCELL_MODELS.protocell,
  manifest: PROTOCELL_MANIFEST,
  manifestText: PROTOCELL_MANIFEST_TEXT,
  source: PROTOCELL_SOURCE,
  board: 'src/main.cpp',
  jacks: PROTOCELL_JACKS,
  // a small board beside its amplifier's, a speaker round next to them
  look: {
    aspect: 1.6,
    body: '#1d2230',
    ink: '#3d465c',
    parts: [
      { kind: 'rect', x: 8, y: 10, w: 20, h: 42, fill: '#10131b', round: 2, tool: 'cells-slots' },
      { kind: 'rect', x: 31, y: 20, w: 14, h: 22, fill: '#4b3a78', round: 2 },
      { kind: 'rect', x: 52, y: 11, w: 40, h: 40, fill: '#2b2f3a', round: 20, tool: 'remote' },
    ],
    seen: `drawn after what it is (${PROTOCELL_SOURCE}, README.md): an ESP32-S3-Zero, a MAX98357A and a speaker; not a picture of a unit`,
  },
  commit: PROTOCELL_COMMIT,
  what: 'Every control its manifest declares set: its volume and gain, its engine, its keys at once and its instrument’s knobs, its built-in instruments recalled',
  modelOf: protocellModel,
  notes: {
    channels: `${PROTOCELL_SOURCE}, README.md "Four instruments at once": every channel plays; up to four have an instrument of their own, the others play channel 1's, and channel 10 is a kit as it comes`,
    settable: 'any channel: which have an instrument of their own is set on its Pins page',
    drums: `${PROTOCELL_SOURCE}, README.md "The instruments": a kit's drums on the General MIDI keys its page writes; another instrument plays them as pitches`,
    melody: 'sounded by the instrument of cells it holds',
    beat: 'sounded by its instrument where that is a kit',
  },
});

/** Each one's read, by name (`<driver>.read`). */
export const readChromafield = (link: Link): Promise<DeviceState> => CHROMAFIELD_DRIVER.read!(link);
export const readChipcell = (link: Link): Promise<DeviceState> => CHIPCELL_DRIVER.read!(link);
export const readSoundpal = (link: Link): Promise<DeviceState> => SOUNDPAL_DRIVER.read!(link);
export const readCompanion = (link: Link): Promise<DeviceState> => COMPANION_DRIVER.read!(link);
export const readFifth = (link: Link): Promise<DeviceState> => FIFTH_DRIVER.read!(link);
export const readProtocell = (link: Link): Promise<DeviceState> => PROTOCELL_DRIVER.read!(link);
