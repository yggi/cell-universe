/**
 * A microcell device's model (decision 112): its two USB ports, the configuration port answering the inquiry, the hello
 * and its manifest's chunks as the firmware does, and following what its parameters are set to. Read in its firmware's
 * source and tests (yggi/microcell test/test_controls), not run against a unit (cell-universe#60). ChromaField,
 * ChipCell and SoundPal differ in their names, model code, manifest and what their music port does; a device with
 * inputs gives its routes (SysEx 30) as its firmware's defaults, one without answers nak.
 */
import { parameterModel, type DeviceModel, type Driver } from '../sdk';
import {
  CHIPCELL_MANIFEST,
  CHIPCELL_MANIFEST_TEXT,
  CHROMAFIELD_MANIFEST,
  CHROMAFIELD_MANIFEST_TEXT,
  COMPANION_MANIFEST,
  COMPANION_MANIFEST_TEXT,
  FIFTH_MANIFEST,
  FIFTH_MANIFEST_TEXT,
  PROTOCELL_MANIFEST,
  PROTOCELL_MANIFEST_TEXT,
  SOUNDPAL_MANIFEST,
  SOUNDPAL_MANIFEST_TEXT,
  type Manifest,
} from './manifest';
import { CMD, fnv1a, MANUFACTURER, MICROCELL_DOC, MICROCELL_FAMILY, MICROCELL_MODELS, rd14, u14 } from './protocol';
import { cellsLibrary } from './cells-model';
import { cardModel } from './files-model';
import { pinsOf, programControlsOf } from './inputs';
import { inputsUnit } from './inputs-model';
import { encodeRoute } from './routes';
import { fromWire, toWire } from './parameters';
import { appDescription, pack7, rd21, rd32, statusMessage, u21, unpack7, UPDATE } from './update';

const CHUNK = 192;

/** What tells one microcell device's model from another's. */
interface MicrocellModelSpec {
  readonly device: string;
  readonly name: string;
  readonly manufacturer: string;
  readonly model: number;
  readonly manifest: string;
  readonly version: string;
  readonly music: string;
  /** The jacks its notes sound on: none where it only lights them. */
  readonly sounds: readonly string[];
  /** Its light's width and height, where it has one: a frame answered (SysEx 50), the keys held lit. */
  readonly light?: readonly [number, number];
  /** Reached over DIN through an interface (decision 170): one port both ways, no music port, no updates. */
  readonly din?: boolean;
}

export const chromafieldModel = (driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel =>
  microcellModel(driver, options, {
    device: 'chromafield',
    name: 'ChromaField',
    manufacturer: 'ChromaField',
    model: MICROCELL_MODELS.chromafield,
    manifest: CHROMAFIELD_MANIFEST_TEXT,
    version: CHROMAFIELD_MANIFEST.version,
    music: 'its light: what its engines make of the notes on its music port',
    sounds: [],
    light: [16, 16],
  });

export const chipcellModel = (driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel =>
  microcellModel(driver, options, {
    device: 'chipcell',
    name: 'ChipCell',
    manufacturer: 'microcell',
    model: MICROCELL_MODELS.chipcell,
    manifest: CHIPCELL_MANIFEST_TEXT,
    version: CHIPCELL_MANIFEST.version,
    music: 'its sound: what its chip plays of the notes on its music port',
    sounds: ['audio-out'],
  });

export const soundpalModel = (driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel =>
  microcellModel(driver, options, {
    device: 'soundpal',
    name: 'SoundPal',
    manufacturer: 'microcell',
    model: MICROCELL_MODELS.soundpal,
    manifest: SOUNDPAL_MANIFEST_TEXT,
    version: SOUNDPAL_MANIFEST.version,
    music: 'its sound and light: what its chip and field play of the notes on its music port; and what its hands send there',
    sounds: ['audio-out'],
    light: [8, 8],
  });

export const companionModel = (driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel =>
  microcellModel(
    driver,
    { updates: false, ...options },
    {
      device: 'companion',
      name: 'KeyCompanion',
      manufacturer: 'a MIDI interface',
      model: MICROCELL_MODELS.companion,
      manifest: COMPANION_MANIFEST_TEXT,
      version: COMPANION_MANIFEST.version,
      music: 'what it plays: its sequencer and keys on the SAM2695, the L6max and other gear, none of it from here',
      sounds: [],
      din: true,
    },
  );

export const fifthModel = (driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel =>
  microcellModel(
    driver,
    { updates: false, ...options },
    {
      device: 'fifth',
      name: 'fifth',
      manufacturer: 'microcell',
      model: MICROCELL_MODELS.fifth,
      manifest: FIFTH_MANIFEST_TEXT,
      version: FIFTH_MANIFEST.version,
      music: 'what it plays: its sequencer and keys on its gear, and its clock on its music port, none of it from here',
      sounds: [],
    },
  );

export const protocellModel = (driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel =>
  microcellModel(driver, options, {
    device: 'protocell',
    name: 'protocell',
    manufacturer: 'microcell',
    model: MICROCELL_MODELS.protocell,
    manifest: PROTOCELL_MANIFEST_TEXT,
    version: PROTOCELL_MANIFEST.version,
    music: 'its sound: what its instrument of cells makes of the notes on its music port',
    sounds: ['speaker'],
  });

const ROUTES_PER_MSG = 16;

function microcellModel(driver: Driver, options: Readonly<Record<string, unknown>>, spec: MicrocellModelSpec): DeviceModel {
  const manifest = typeof options.manifest === 'string' ? options.manifest : spec.manifest;
  let version = typeof options.version === 'string' ? options.version : spec.version;
  // its updates (decision 161): a firmware without them answers nak 1; `drop` loses every n-th chunk, as a wire might
  const updates = options.updates !== false;
  const slot = typeof options.slot === 'number' ? options.slot : 1310720;
  const drop = typeof options.drop === 'number' ? options.drop : 0;
  let pending = options.pending === true;
  let receiving: { size: number; next: number; bytes: number[] } | null = null;
  let chunksSeen = 0;
  const management = typeof options.management === 'number' ? options.management : 0;
  const ours = (b: ArrayLike<number>, cmd: number) => b[0] === 0xf0 && b[1] === MANUFACTURER && b[2] === 0x6d && b[3] === 0x63 && b[4] === cmd;
  const head = [0xf0, MANUFACTURER, 0x6d, 0x63];
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0) & 0x7f);
  const chunks = Math.ceil(manifest.length / CHUNK);
  const parsed = (() => {
    try {
      return JSON.parse(manifest) as Manifest;
    } catch {
      return null;
    }
  })();
  const routes = parsed?.inputs ? (parsed.routes ?? []).flatMap((r) => encodeRoute(parsed, r) ?? []) : null;
  const routeParts = (rs: readonly number[]): number[][] => {
    const n = rs.length / 12;
    const parts: number[][] = [];
    for (let first = 0; first < n || first === 0; first += ROUTES_PER_MSG) {
      const count = Math.min(ROUTES_PER_MSG, n - first);
      parts.push([...head, CMD.routesReply, first, first + count >= n ? 1 : 0, count, ...rs.slice(first * 12, (first + count) * 12), 0xf7]);
      if (first + count >= n) break;
    }
    return parts;
  };
  const ack = (cmd: number) => [[...head, UPDATE.ACK, cmd, 0xf7]];
  const nak = (cmd: number, reason: number, extra: number[] = []) => [[...head, UPDATE.NAK, cmd, reason, ...extra, 0xf7]];
  const updateReply = (b: ArrayLike<number>): number[][] => {
    const cmd = b[4]!;
    if (!updates) return nak(cmd, 1);
    const p = Array.from(b).slice(5, b.length - 1);
    switch (cmd) {
      case UPDATE.STATUS_REQ:
        return [
          Array.from(
            statusMessage({
              state: receiving ? 1 : 0,
              pending,
              model: spec.model,
              received: receiving?.bytes.length ?? 0,
              size: receiving?.size ?? 0,
              slotSize: slot,
              nextSeq: receiving?.next ?? 0,
              device: spec.device,
              version,
            }),
          ),
        ];
      case UPDATE.BEGIN: {
        if (receiving) return nak(cmd, 5);
        if (pending) return nak(cmd, 9);
        const size = rd32(p);
        if (!size || size > slot) return nak(cmd, 6);
        if (p[5] !== spec.model) return nak(cmd, 7);
        receiving = { size, next: 0, bytes: [] };
        return ack(cmd);
      }
      case UPDATE.DATA: {
        if (!receiving) return nak(cmd, 5);
        if (drop && ++chunksSeen % drop === 0) return [];
        const seq = rd21(p);
        if (seq !== receiving.next) return nak(cmd, 8, u21(receiving.next));
        receiving.bytes.push(...unpack7(p.slice(3)));
        receiving.next++;
        return [[...head, UPDATE.DATA_ACK, ...u21(receiving.next), 0xf7]];
      }
      case UPDATE.END: {
        if (!receiving) return nak(cmd, 5);
        const got = receiving;
        receiving = null;
        if (got.bytes.length !== got.size) return nak(cmd, 6);
        if (unpack7(p).length !== 64) return nak(cmd, 2);
        // its hash and signature are the unit's to check, and not modelled: what it boots is the image's version
        const desc = appDescription(got.bytes);
        if (!desc) return nak(cmd, 10);
        version = desc.version;
        pending = true;
        return ack(cmd);
      }
      case UPDATE.ABORT:
        receiving = null;
        return ack(cmd);
      case UPDATE.CONFIRM:
        pending = false;
        return ack(cmd);
      default:
        return nak(cmd, 1);
    }
  };
  // its light, not its field: each key held a column lit, drums white, a pitch its hue; enough for a preview to show it moves
  const frameParts = (): number[][] => {
    const [w, h] = spec.light!;
    const rgb = new Uint8Array(w * h * 3);
    for (const key of model.pitches()) {
      const x = key % w;
      for (let y = 0; y < h; y++) rgb.set([200, 90 + ((key * 37) & 0x7f), 255 - ((key * 53) & 0x7f)], (y * w + x) * 3);
    }
    const per = Math.max(1, Math.floor(168 / (w * 3)));
    const out: number[][] = [];
    for (let y = 0; y < h; y += per) {
      const rows = Math.min(per, h - y);
      out.push([...head, CMD.frameReply, ...u14(w), ...u14(h), ...u14(y), rows, y + rows >= h ? 1 : 0, ...pack7(rgb.subarray(y * w * 3, (y + rows) * w * 3)), 0xf7]);
    }
    return out;
  };
  // every control's value as it holds it (SysEx 12): what it was set to here, else its default, in parts of 32
  const valueParts = (): number[][] => {
    const controls = (parsed?.controls ?? []).filter((c) => c.nrpn !== undefined && c.type !== 'trigger');
    const out: number[][] = [];
    for (let i = 0; i === 0 || i < controls.length; i += 32) {
      const these = controls.slice(i, i + 32);
      const pairs = these.flatMap((c) => [...u14(c.nrpn!), ...u14(model.state.values[c.id]?.value ?? toWire(c, c.def))]);
      out.push([...head, CMD.values, i + 32 >= controls.length ? 1 : 0, these.length, ...pairs, 0xf7]);
    }
    return out;
  };
  // a program's preset values (SysEx 22): its factory presets and snapshots aren't in its manifest, so a stand-in, each
  // slot's values its own and the first its defaults, enough for a read, a start and a load to be told apart
  const dumpParts = (bank: number, slot: number): number[][] => {
    const engine = parsed?.engines.find((e) => e.bank === bank);
    const slots = engine ? engine.factory.length : bank === parsed?.snapshots.bank ? parsed.snapshots.slots : 0;
    if (slot >= slots) return [[...head, CMD.nak, CMD.dump, 2, 0xf7]];
    const controls = (parsed?.controls ?? []).filter((c) => c.nrpn !== undefined && c.preset && (!engine || c.scope === engine.id));
    const out: number[][] = [];
    for (let i = 0; i === 0 || i < controls.length; i += 32) {
      const these = controls.slice(i, i + 32);
      const pairs = these.flatMap((c) => [...u14(c.nrpn!), ...u14((toWire(c, c.def) + slot * 2731) % 16384)]);
      out.push([...head, CMD.dumpReply, bank, slot, i + 32 >= controls.length ? 1 : 0, these.length, ...pairs, 0xf7]);
    }
    return out;
  };
  // its slots of cells pieces (decision 192), where its manifest says it takes them; a knob where it was turned to
  const takes = parsed?.cells;
  const library = takes
    ? cellsLibrary(
        takes,
        parsed.engines.find((e) => e.bank === takes.bank)?.factory ?? [],
        {
          nrpn: parsed.controls.find((c) => /knob1$/.test(c.id))?.nrpn ?? 0,
          valueOf: (nrpn) => knobAt(nrpn),
          programOf: (channel) => valueAt(programs?.get(channel)?.id ?? ''),
          play: () => valueAt(takes.wholes?.control ?? '') ?? 0,
          runs: () => (model.state.values['clock.play']?.value ?? 0) > 0,
          endPlay: () => delete (model.state.values as Record<string, unknown>)[takes.wholes?.control ?? ''],
        },
        options,
      )
    : null;
  const card = parsed?.files ? cardModel(parsed.files, options) : null;
  // its bare pins (decision 195), where its manifest names them: how they stand, and its routes edited
  const valueAt = (id: string): number | undefined => {
    const c = parsed?.controls.find((x) => x.id === id);
    const wire = model.state.values[id]?.value;
    return c && (wire === undefined ? c.def : fromWire(c, wire));
  };
  const pins =
    parsed && pinsOf(parsed).length
      ? inputsUnit(
          parsed,
          options,
          () => valueAt('pins.learn') ?? 0,
          () => delete (model.state.values as Record<string, unknown>)['pins.learn'],
        )
      : null;
  const programs = pins && parsed ? programControlsOf(parsed) : null;
  const knobAt = (nrpn: number): number | undefined => {
    const id = parsed?.controls.find((c) => c.nrpn === nrpn)?.id;
    return id === undefined ? undefined : model.state.values[id]?.value;
  };
  const model = parameterModel(driver, {
    ports: spec.din
      ? [
          {
            id: 'interface',
            name: 'MIDI interface',
            manufacturer: spec.manufacturer,
            system: 'linux',
            spoken: true,
            seen: "a stand-in: its MIDI IN and Bus C reached through an interface, whose port's name is the interface's (decision 170)",
          },
        ]
      : [
          { id: 'config', name: `${spec.name} Config`, manufacturer: spec.manufacturer, system: 'linux', spoken: true, seen: `${MICROCELL_DOC}: its second cable's jack name` },
          { id: 'music', name: spec.name, manufacturer: spec.manufacturer, system: 'linux', spoken: false, plays: true, seen: `${MICROCELL_DOC}: its first cable` },
        ],
    behaviours: [
      { what: `The Universal Device Inquiry answered as microcell (7D, family 1) model ${spec.model} with its version`, seen: MICROCELL_DOC },
      { what: 'The hello answered with the manifest’s hash and length, the management channel, its id and version', seen: MICROCELL_DOC },
      { what: 'Its manifest given in chunks of 192 bytes', seen: MICROCELL_DOC },
      { what: 'Its controls set by NRPN and its programs recalled by Bank Select and Program Change, as its parameters say', seen: MICROCELL_DOC },
      { what: 'Every control’s value given (SysEx 12), as it was set here, else its default', seen: MICROCELL_DOC },
      { what: 'A program’s preset values given (SysEx 22), a stand-in for each slot: the first its defaults, the others shifted', seen: MICROCELL_DOC },
      ...(spec.din ? [] : [{ what: 'Its notes held on its music port, a melody and drums on the channels set for them (decision 164)', seen: MICROCELL_DOC }]),
      ...(spec.light
        ? [
            {
              what: `A frame of its light given (SysEx 50), ${spec.light.join(' × ')}, its keys held lit as columns: not its field's drawing`,
              seen: 'yggi/microcell docs/control-protocol.md ("frame"), yggi/microcell#15',
            },
          ]
        : []),
      ...(routes ? [{ what: 'Its routes given in parts of 16, its firmware’s defaults', seen: MICROCELL_DOC }] : []),
      ...(library
        ? [
            {
              what: 'Pieces of cells taken into its slots (SysEx 70 to 7D), listed, read back, erased and played as programs, one it can’t play refused with why',
              seen: 'yggi/microcell lib/microcell_core/src/microcell/cells/library.h @ c3b639e, its own conversation in fixtures/microcell/cells-transcript.txt',
            },
          ]
        : []),
      ...(card
        ? [
            {
              what: 'The files on its card (SysEx 52 to 5F) listed, read, written and erased by path, one it can’t read refused with why',
              seen: 'yggi/microcell lib/microcell_core/src/microcell/files/files.h, its own conversation in fixtures/microcell/files-transcript.txt',
            },
          ]
        : []),
      ...(pins
        ? [
            {
              what: 'How its bare pins stand (SysEx 36), a learning of one step by step, and its routes set, taken off, kept and reset (32, 34, 35)',
              seen: 'yggi/microcell lib/microcell_core/src/microcell/control_protocol.h, devices/protocell/src/sensing.h @ c3b639e',
            },
          ]
        : []),
      updates
        ? {
            what: 'An update taken (SysEx 40 to 47): its status, an image begun, its chunks in order (one out of order refused with the one expected), ended, booted as the version its app description says, pending until confirmed',
            seen: 'yggi/microcell lib/microcell_core/src/microcell/ota/receiver.h @ ec1680f',
          }
        : { what: 'An update refused (SysEx 40 to 47 answered nak 1): its firmware takes none over MIDI', seen: 'yggi/microcell devices/companion/src/main.cpp @ 68f1ce0' },
    ],
    sounds: spec.din ? [] : [{ parts: ['melody', 'drums'], jacks: spec.sounds, seen: `${MICROCELL_DOC}: its notes on its music port` }],
    unmodelled: [
      spec.music,
      'get, names and store (10, 20, 24); a factory preset’s or a snapshot’s own values (22 gives a stand-in)',
      'an update’s hash, signature and image tag checked, its own checks, a rollback, the bootloader (48)',
      ...(library ? ['a piece’s memory, how long it takes to build, what it sounds like'] : []),
      ...(card ? ['what of a file its firmware reads: its format and its folder alone are looked at'] : []),
      ...(routes && !pins ? ['a route set, stored or reset (32, 34, 35)'] : []),
      ...(pins ? ['what a pin plays, and what a route of it moves'] : []),
    ],
    receive: (b) => {
      const piece = library?.receive(b);
      if (piece) return piece;
      const file = card?.receive(b);
      if (file) return file;
      const pin = pins?.receive(b);
      if (pin) return pin;
      if (b[0] === 0xf0 && b[1] === 0x7e && b[3] === 0x06 && b[4] === 0x01) {
        const [ma = 0, mi = 0, pa = 0] = version.split('.').map((n) => parseInt(n, 10) & 0x7f || 0);
        return [[0xf0, 0x7e, 0x7f, 0x06, 0x02, MANUFACTURER, MICROCELL_FAMILY, 0x00, spec.model, 0x00, ma, mi, pa, 0, 0xf7]];
      }
      if (ours(b, CMD.hello)) {
        const h = fnv1a(manifest);
        const n = manifest.length;
        return [
          [
            ...head,
            CMD.helloReply,
            1,
            (h >>> 28) & 0x0f,
            (h >>> 21) & 0x7f,
            (h >>> 14) & 0x7f,
            (h >>> 7) & 0x7f,
            h & 0x7f,
            (n >> 14) & 0x7f,
            (n >> 7) & 0x7f,
            n & 0x7f,
            management,
            ...ascii(spec.device),
            0,
            ...ascii(version),
            0,
            0xf7,
          ],
        ];
      }
      if (b[0] === 0xf0 && b[1] === MANUFACTURER && b[4]! >= UPDATE.BEGIN && b[4]! <= UPDATE.BOOTLOADER) return updateReply(b);
      if (ours(b, CMD.getAll)) return valueParts();
      if (ours(b, CMD.dump)) return dumpParts(b[5] ?? 0, b[6] ?? 0);
      if (ours(b, CMD.frame)) return spec.light ? frameParts() : [[...head, CMD.nak, CMD.frame, 1, 0xf7]];
      if (ours(b, CMD.routes)) return routes ? routeParts(pins?.routes() ?? routes) : [[...head, CMD.nak, CMD.routes, 1, 0xf7]];
      if (ours(b, CMD.manifest)) {
        const c = rd14(b, 5);
        if (c >= chunks) return [[...head, CMD.nak, CMD.manifest, 2, 0xf7]];
        return [[...head, CMD.manifestReply, ...u14(c), ...u14(chunks), ...ascii(manifest.slice(c * CHUNK, (c + 1) * CHUNK)), 0xf7]];
      }
      return null;
    },
  });
  return model;
}
