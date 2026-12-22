/**
 * The microcell control protocol as a host speaks it (decision 157): its SysEx, `F0 7D 6D 63 <cmd> … F7` (7D MIDI's
 * non-commercial id, 6D 63 "mc"), and the Universal Device Inquiry's answer, as yggi/microcell `docs/control-protocol.md`
 * @ 7464287 writes them; this package's own firmware, so its document is the vendor's (decision 004). Pure.
 */
import type { Link } from '../sdk';

export const MICROCELL_DOC = 'yggi/microcell docs/control-protocol.md @ 7464287';
export const MANUFACTURER = 0x7d;
/** The family its identity reply says (`01 00`), and each model's. */
export const MICROCELL_FAMILY = 0x01;
export const MICROCELL_MODELS = { chromafield: 0x01, chipcell: 0x02, soundpal: 0x03, companion: 0x05, fifth: 0x06, protocell: 0x07 } as const;

export const CMD = {
  hello: 0x01,
  helloReply: 0x02,
  manifest: 0x03,
  manifestReply: 0x04,
  get: 0x10,
  value: 0x11,
  getAll: 0x12,
  values: 0x13,
  dump: 0x22,
  dumpReply: 0x23,
  routes: 0x30,
  routesReply: 0x31,
  routeSet: 0x32,
  routesStore: 0x34,
  routesDefault: 0x35,
  inputs: 0x36,
  inputsReply: 0x37,
  frame: 0x50,
  frameReply: 0x51,
  nak: 0x7e,
  ack: 0x7f,
} as const;

const HEAD = [0xf0, MANUFACTURER, 0x6d, 0x63] as const;

/** A request: the header, its command, its bytes. */
export const request = (cmd: number, ...body: number[]): Uint8Array => Uint8Array.from([...HEAD, cmd, ...body.map((b) => b & 0x7f), 0xf7]);
export const u14 = (v: number): [number, number] => [(v >> 7) & 0x7f, v & 0x7f];
export const rd14 = (b: ArrayLike<number>, at: number): number => ((b[at]! & 0x7f) << 7) | (b[at + 1]! & 0x7f);

/** Whether a message is the protocol's reply of this command. */
export const isReply =
  (cmd: number) =>
  (b: ArrayLike<number>): boolean =>
    b.length >= 6 && HEAD.every((x, i) => b[i] === x) && (b[4] === cmd || (b[4] === CMD.nak && b[5] === cmd - 1));

/** FNV-1a over a text's bytes, as the firmware hashes its manifest. */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * A manifest's text as a build of another version writes it: the firmware writes its version into its manifest
 * (`"version":"…"`, the first key of that name), so the same controls hash differently in every build (a release's
 * `0.1.0`, a `0.0.0-next.N` from main, yggi/microcell tools/release/release.py). A hello names its build's version.
 */
export const manifestTextAs = (text: string, version: string): string => text.replace(/"version":"[^"]*"/, () => `"version":${JSON.stringify(version)}`);

/** What a hello says: the protocol's version, the manifest's hash and length, the management channel (0 off), the device and its firmware. */
export interface Hello {
  readonly version: number;
  readonly hash: number;
  readonly length: number;
  readonly management: number;
  readonly device: string;
  readonly firmware: string;
}

export function readHello(b: ArrayLike<number>): Hello | null {
  if (!isReply(CMD.helloReply)(b) || b[4] !== CMD.helloReply || b.length < 17) return null;
  const hash = (((b[6]! & 0x0f) << 28) | (b[7]! << 21) | (b[8]! << 14) | (b[9]! << 7) | b[10]!) >>> 0;
  const length = (b[11]! << 14) | (b[12]! << 7) | b[13]!;
  const rest = Array.from({ length: b.length - 16 }, (_, i) => b[15 + i]!);
  const [device = '', firmware = ''] = String.fromCharCode(...rest).split('\0');
  return { version: b[5]!, hash, length, management: b[14]!, device, firmware };
}

/** A manifest's chunk: its index, how many there are, and its text. */
export function readChunk(b: ArrayLike<number>): { readonly chunk: number; readonly chunks: number; readonly text: string } | null {
  if (b[4] !== CMD.manifestReply || !isReply(CMD.manifestReply)(b)) return null;
  return { chunk: rd14(b, 5), chunks: rd14(b, 7), text: String.fromCharCode(...Array.from({ length: b.length - 10 }, (_, i) => b[9 + i]!)) };
}

/** The manifest a unit holds, read chunk by chunk (55 for ChromaField 0.2.0, about 11 kB); null where a chunk didn't come. */
export async function readManifestText(link: Link, ms = 500): Promise<string | null> {
  let text = '';
  for (let chunk = 0, chunks = 1; chunk < chunks; chunk++) {
    const reply = await link.request(request(CMD.manifest, ...u14(chunk)), isReply(CMD.manifestReply), ms);
    const got = reply ? readChunk(reply) : null;
    if (!got || got.chunk !== chunk) return null;
    chunks = got.chunks;
    text += got.text;
  }
  return text;
}
