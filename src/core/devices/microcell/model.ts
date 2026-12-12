/**
 * ChromaField's model (decision 112): its two USB ports, the configuration port answering the inquiry, the hello and
 * its manifest's chunks as the firmware does, and following what its parameters are set to. Read in its firmware's
 * source and tests (yggi/microcell test/test_controls), not run against a unit (cell-universe#60).
 */
import { parameterModel, type DeviceModel, type Driver } from '../sdk';
import { CHROMAFIELD_MANIFEST_TEXT } from './manifest';
import { CMD, fnv1a, MANUFACTURER, MICROCELL_DOC, MICROCELL_FAMILY, MICROCELL_MODELS, rd14, u14 } from './protocol';

const CHUNK = 192;

export function chromafieldModel(driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel {
  const manifest = typeof options.manifest === 'string' ? options.manifest : CHROMAFIELD_MANIFEST_TEXT;
  const version = typeof options.version === 'string' ? options.version : '0.2.0';
  const management = typeof options.management === 'number' ? options.management : 0;
  const ours = (b: ArrayLike<number>, cmd: number) => b[0] === 0xf0 && b[1] === MANUFACTURER && b[2] === 0x6d && b[3] === 0x63 && b[4] === cmd;
  const head = [0xf0, MANUFACTURER, 0x6d, 0x63];
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0) & 0x7f);
  const chunks = Math.ceil(manifest.length / CHUNK);
  return parameterModel(driver, {
    ports: [
      { id: 'config', name: 'ChromaField Config', manufacturer: 'ChromaField', system: 'linux', spoken: true, seen: `${MICROCELL_DOC}: its second cable's jack name` },
      { id: 'music', name: 'ChromaField', manufacturer: 'ChromaField', system: 'linux', spoken: false, seen: `${MICROCELL_DOC}: its first cable` },
    ],
    behaviours: [
      { what: 'The Universal Device Inquiry answered as microcell (7D, family 1) model 1 with its version', seen: MICROCELL_DOC },
      { what: 'The hello answered with the manifest’s hash and length, the management channel, its id and version', seen: MICROCELL_DOC },
      { what: 'Its manifest given in chunks of 192 bytes', seen: MICROCELL_DOC },
      { what: 'Its controls set by NRPN and its programs recalled by Bank Select and Program Change, as its parameters say', seen: MICROCELL_DOC },
    ],
    unmodelled: ['its light: what its engines make of the notes on its music port', 'get, dump, names and store (10, 12, 20, 22, 24)'],
    receive: (b) => {
      if (b[0] === 0xf0 && b[1] === 0x7e && b[3] === 0x06 && b[4] === 0x01) {
        const [ma = 0, mi = 0, pa = 0] = version.split('.').map(Number);
        return [[0xf0, 0x7e, 0x7f, 0x06, 0x02, MANUFACTURER, MICROCELL_FAMILY, 0x00, MICROCELL_MODELS.chromafield, 0x00, ma, mi, pa, 0, 0xf7]];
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
            ...ascii('chromafield'),
            0,
            ...ascii(version),
            0,
            0xf7,
          ],
        ];
      }
      if (ours(b, CMD.manifest)) {
        const c = rd14(b, 5);
        if (c >= chunks) return [[...head, CMD.nak, CMD.manifest, 2, 0xf7]];
        return [[...head, CMD.manifestReply, ...u14(c), ...u14(chunks), ...ascii(manifest.slice(c * CHUNK, (c + 1) * CHUNK)), 0xf7]];
      }
      return null;
    },
  });
}
