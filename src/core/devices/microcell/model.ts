/**
 * A microcell device's model (decision 112): its two USB ports, the configuration port answering the inquiry, the hello
 * and its manifest's chunks as the firmware does, and following what its parameters are set to. Read in its firmware's
 * source and tests (yggi/microcell test/test_controls), not run against a unit (cell-universe#60). ChromaField,
 * ChipCell and SoundPal Color differ in their names, model code, manifest and what their music port does; a device with
 * inputs gives its routes (SysEx 30) as its firmware's defaults, one without answers nak.
 */
import { parameterModel, type DeviceModel, type Driver } from '../sdk';
import { CHIPCELL_MANIFEST_TEXT, CHROMAFIELD_MANIFEST_TEXT, SOUNDPAL_MANIFEST_TEXT, type Manifest } from './manifest';
import { CMD, fnv1a, MANUFACTURER, MICROCELL_DOC, MICROCELL_FAMILY, MICROCELL_MODELS, rd14, u14 } from './protocol';
import { encodeRoute } from './routes';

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
}

export const chromafieldModel = (driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel =>
  microcellModel(driver, options, {
    device: 'chromafield',
    name: 'ChromaField',
    manufacturer: 'ChromaField',
    model: MICROCELL_MODELS.chromafield,
    manifest: CHROMAFIELD_MANIFEST_TEXT,
    version: '0.2.0',
    music: 'its light: what its engines make of the notes on its music port',
  });

export const chipcellModel = (driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel =>
  microcellModel(driver, options, {
    device: 'chipcell',
    name: 'ChipCell',
    manufacturer: 'microcell',
    model: MICROCELL_MODELS.chipcell,
    manifest: CHIPCELL_MANIFEST_TEXT,
    version: '0.1.0',
    music: 'its sound: what its chip plays of the notes on its music port',
  });

export const soundpalModel = (driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel =>
  microcellModel(driver, options, {
    device: 'soundpal_color',
    name: 'SoundPal Color',
    manufacturer: 'microcell',
    model: MICROCELL_MODELS.soundpal,
    manifest: SOUNDPAL_MANIFEST_TEXT,
    version: '0.1.0',
    music: 'its sound and light: what its chip and field play of the notes on its music port; and what its hands send there',
  });

const ROUTES_PER_MSG = 16;

function microcellModel(driver: Driver, options: Readonly<Record<string, unknown>>, spec: MicrocellModelSpec): DeviceModel {
  const manifest = typeof options.manifest === 'string' ? options.manifest : spec.manifest;
  const version = typeof options.version === 'string' ? options.version : spec.version;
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
  return parameterModel(driver, {
    ports: [
      { id: 'config', name: `${spec.name} Config`, manufacturer: spec.manufacturer, system: 'linux', spoken: true, seen: `${MICROCELL_DOC}: its second cable's jack name` },
      { id: 'music', name: spec.name, manufacturer: spec.manufacturer, system: 'linux', spoken: false, seen: `${MICROCELL_DOC}: its first cable` },
    ],
    behaviours: [
      { what: `The Universal Device Inquiry answered as microcell (7D, family 1) model ${spec.model} with its version`, seen: MICROCELL_DOC },
      { what: 'The hello answered with the manifest’s hash and length, the management channel, its id and version', seen: MICROCELL_DOC },
      { what: 'Its manifest given in chunks of 192 bytes', seen: MICROCELL_DOC },
      { what: 'Its controls set by NRPN and its programs recalled by Bank Select and Program Change, as its parameters say', seen: MICROCELL_DOC },
      ...(routes ? [{ what: 'Its routes given in parts of 16, its firmware’s defaults', seen: MICROCELL_DOC }] : []),
    ],
    unmodelled: [spec.music, 'get, dump, names and store (10, 12, 20, 22, 24)', ...(routes ? ['a route set, stored or reset (32, 34, 35)'] : [])],
    receive: (b) => {
      if (b[0] === 0xf0 && b[1] === 0x7e && b[3] === 0x06 && b[4] === 0x01) {
        const [ma = 0, mi = 0, pa = 0] = version.split('.').map(Number);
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
      if (ours(b, CMD.routes)) return routes ? routeParts(routes) : [[...head, CMD.nak, CMD.routes, 1, 0xf7]];
      if (ours(b, CMD.manifest)) {
        const c = rd14(b, 5);
        if (c >= chunks) return [[...head, CMD.nak, CMD.manifest, 2, 0xf7]];
        return [[...head, CMD.manifestReply, ...u14(c), ...u14(chunks), ...ascii(manifest.slice(c * CHUNK, (c + 1) * CHUNK)), 0xf7]];
      }
      return null;
    },
  });
}
