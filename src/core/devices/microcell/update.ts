/**
 * An update over the microcell control protocol (decision 161): a signed app streamed to a unit's configuration port
 * (SysEx 40 to 48, yggi/microcell `docs/control-protocol.md`, "Updates"), checked by the unit against its hash and a key
 * its firmware trusts, written to its spare slot and booted, then kept by the host's confirmation or rolled back on its
 * own. Pure: the waiting is the link's.
 *
 * Lifted from yggi/microcell web/flasher/src/wire.ts @ ec1680f (the messages, the 8-to-7 packing, a reply's reading);
 * its update.ts's sliding window re-made over a driver's `Link`: a window of four sent, the last one's answer awaited,
 * and where any is missing or refused, the unit's status asked, its answer coming after every other, and the window
 * sent again from the chunk it expects.
 */
import type { Link, UnitUpdates, UpdateImage } from '../sdk';

const HEAD = [0xf0, 0x7d, 0x6d, 0x63] as const;

export const UPDATE = {
  BEGIN: 0x40,
  DATA: 0x41,
  DATA_ACK: 0x42,
  END: 0x43,
  ABORT: 0x44,
  CONFIRM: 0x45,
  STATUS_REQ: 0x46,
  STATUS: 0x47,
  BOOTLOADER: 0x48,
  NAK: 0x7e,
  ACK: 0x7f,
} as const;

/** Why the unit said no, by the reason byte of its NAK. */
export const UPDATE_REASONS: Readonly<Record<number, string>> = {
  1: 'its firmware takes no updates over MIDI: flash it whole over USB once',
  2: 'a malformed message',
  3: 'read-only',
  4: 'failed',
  5: 'not now: an update is already running, or none is',
  6: 'the image does not fit its spare slot, or is not the size announced',
  7: 'the image is for another model',
  8: 'a chunk out of order',
  9: 'its flash refused (is the running firmware still waiting to be kept?)',
  10: 'not an app image for its chip',
  11: 'the image is not the one announced (SHA-256)',
  12: 'not signed by a key its firmware trusts',
  13: 'updates are taken on its configuration port alone',
  14: "the image is another device's firmware",
};

/** Bytes of image a DATA message carries at most, and how many are in flight. */
export const CHUNK = 98;
export const WINDOW = 4;

/** 8-to-7: each group of up to 7 bytes as a byte of their top bits (bit i for byte i), then their low bits. */
export function pack7(data: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let i = 0; i < data.length; i += 7) {
    const g = Math.min(7, data.length - i);
    let top = 0;
    for (let k = 0; k < g; k++) top |= (data[i + k]! >> 7) << k;
    out.push(top);
    for (let k = 0; k < g; k++) out.push(data[i + k]! & 0x7f);
  }
  return out;
}

export function unpack7(data: ArrayLike<number>): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < data.length;) {
    const top = data[i++]!;
    const g = Math.min(7, data.length - i);
    if (top & 0x80 || g === 0) throw new Error('unpack7: malformed');
    for (let k = 0; k < g; k++, i++) out.push(data[i]! | (((top >> k) & 1) << 7));
  }
  return Uint8Array.from(out);
}

export const u21 = (v: number): number[] => [(v >> 14) & 0x7f, (v >> 7) & 0x7f, v & 0x7f];
export const u32 = (v: number): number[] => [(v >>> 28) & 0x0f, (v >>> 21) & 0x7f, (v >>> 14) & 0x7f, (v >>> 7) & 0x7f, v & 0x7f];
export const rd21 = (p: ArrayLike<number>, at = 0): number => ((p[at]! & 0x7f) << 14) | ((p[at + 1]! & 0x7f) << 7) | (p[at + 2]! & 0x7f);
export const rd32 = (p: ArrayLike<number>, at = 0): number =>
  (((p[at]! & 0x0f) << 28) | ((p[at + 1]! & 0x7f) << 21) | ((p[at + 2]! & 0x7f) << 14) | ((p[at + 3]! & 0x7f) << 7) | (p[at + 4]! & 0x7f)) >>> 0;

/** One message: the header, the command, its payload, F7. */
export const frame = (cmd: number, payload: ArrayLike<number> = []): Uint8Array => Uint8Array.from([...HEAD, cmd, ...Array.from(payload), 0xf7]);

export const beginMessage = (size: number, model: number, sha256: Uint8Array): Uint8Array => frame(UPDATE.BEGIN, [...u32(size), model & 0x7f, ...pack7(sha256)]);
export const dataMessage = (seq: number, bytes: ArrayLike<number>): Uint8Array => frame(UPDATE.DATA, [...u21(seq), ...pack7(bytes)]);
export const endMessage = (signature: Uint8Array): Uint8Array => frame(UPDATE.END, pack7(signature));

/** What a unit says of its updates, as its STATUS (47) carries it. */
export interface Status {
  /** 0 idle, 1 receiving, 2 written (rebooting). */
  readonly state: number;
  readonly pending: boolean;
  readonly model: number;
  readonly received: number;
  readonly size: number;
  readonly slotSize: number;
  readonly nextSeq: number;
  readonly device: string;
  readonly version: string;
}

/** A unit's answer to an update command, or null for any other message. */
export type Reply =
  | { readonly kind: 'ack'; readonly cmd: number }
  | { readonly kind: 'nak'; readonly cmd: number; readonly reason: number; readonly expected?: number }
  | { readonly kind: 'data-ack'; readonly next: number }
  | { readonly kind: 'status'; readonly status: Status };

function strings(p: readonly number[], at: number, count: number): string[] {
  const out: string[] = [];
  let s = '';
  for (let i = at; i < p.length && out.length < count; i++) {
    if (p[i] === 0) {
      out.push(s);
      s = '';
    } else s += String.fromCharCode(p[i]!);
  }
  return out;
}

export function parseReply(m: ArrayLike<number>): Reply | null {
  if (m.length < 6 || HEAD.some((b, i) => m[i] !== b) || m[m.length - 1] !== 0xf7) return null;
  const cmd = m[4];
  const p = Array.from(m).slice(5, m.length - 1);
  switch (cmd) {
    case UPDATE.ACK:
      return { kind: 'ack', cmd: p[0]! };
    case UPDATE.NAK:
      return { kind: 'nak', cmd: p[0]!, reason: p[1]!, ...(p[1] === 8 && p.length >= 5 ? { expected: rd21(p, 2) } : {}) };
    case UPDATE.DATA_ACK:
      return { kind: 'data-ack', next: rd21(p) };
    case UPDATE.STATUS: {
      const [device = '', version = ''] = strings(p, 21, 2);
      return {
        kind: 'status',
        status: { state: p[0]!, pending: p[1] === 1, model: p[2]!, received: rd32(p, 3), size: rd32(p, 8), slotSize: rd32(p, 13), nextSeq: rd21(p, 18), device, version },
      };
    }
    default:
      return null;
  }
}

/** A STATUS as a unit sends it: what the model answers with. */
export function statusMessage(s: Status): Uint8Array {
  const text = (t: string) => [...t].map((c) => c.charCodeAt(0) & 0x7f);
  return frame(UPDATE.STATUS, [
    s.state,
    s.pending ? 1 : 0,
    s.model,
    ...u32(s.received),
    ...u32(s.size),
    ...u32(s.slotSize),
    ...u21(s.nextSeq),
    ...text(s.device),
    0,
    ...text(s.version),
    0,
  ]);
}

const why = (reason: number): string => UPDATE_REASONS[reason] ?? `refused (${reason})`;
/** A reply to a command: its ACK or NAK. */
const answers = (cmd: number) => (m: Uint8Array) => {
  const r = parseReply(m);
  return !!r && (r.kind === 'ack' || r.kind === 'nak') && r.cmd === cmd;
};
async function command(link: Link, message: Uint8Array, cmd: number, ms: number): Promise<string | null> {
  const got = await link.request(message, answers(cmd), ms);
  const r = got && parseReply(got);
  if (!r) return 'it did not answer';
  return r.kind === 'nak' ? why(r.reason) : null;
}

/** Its STATUS, or why there is none. */
export async function updateStatus(link: Link, ms = 1500): Promise<Status | string> {
  const got = await link.request(
    frame(UPDATE.STATUS_REQ),
    (m) => {
      const r = parseReply(m);
      return !!r && (r.kind === 'status' || (r.kind === 'nak' && r.cmd === UPDATE.STATUS_REQ));
    },
    ms,
  );
  const r = got && parseReply(got);
  if (!r) return 'it did not answer the update status (SysEx 46): its firmware may take no updates over MIDI';
  if (r.kind === 'nak') return why(r.reason);
  return r.kind === 'status' ? r.status : 'no status';
}

/** What a unit's STATUS says, in the words every driver's updates use. */
export const unitUpdates = (s: Status): UnitUpdates => ({ device: s.device, version: s.version, pending: s.pending, receiving: s.state === 1, slot: s.slotSize });

export interface Timing {
  /** How long a chunk's answer, or the status, may take (ms). */
  readonly reply: number;
  /** How long BEGIN and END may take (the unit validates the image at END). */
  readonly finish: number;
  /** Windows sent again from where the unit stood, in a row, before giving up. */
  readonly retries: number;
}

export const TIMING: Timing = { reply: 3000, finish: 30000, retries: 5 };

const fromHex = (s: string): Uint8Array => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));

/**
 * An image streamed and checked: BEGIN, its chunks a window at a time, END with its signature. Null once the unit took it
 * and reboots into it, else why not; on any failure ABORT is sent, so the unit drops what it had.
 */
export async function sendUpdate(link: Link, image: UpdateImage, model: number, progress?: (sent: number, total: number) => void, timing: Timing = TIMING): Promise<string | null> {
  const bytes = image.bytes;
  const chunks = Math.ceil(bytes.length / CHUNK);
  const sha = fromHex(image.sha256);
  const signature = fromHex(image.signature);
  if (sha.length !== 32) return 'its SHA-256 is not 32 bytes';
  if (signature.length !== 64) return 'its signature is not 64 bytes (P-256, r and s)';
  const begun = await command(link, beginMessage(bytes.length, model, sha), UPDATE.BEGIN, timing.finish);
  if (begun) return `it refused the update: ${begun}`;
  const chunk = (s: number) => bytes.subarray(s * CHUNK, Math.min(bytes.length, (s + 1) * CHUNK));
  const failed = async (words: string) => {
    await command(link, frame(UPDATE.ABORT), UPDATE.ABORT, timing.reply);
    return words;
  };
  let next = 0;
  let tries = 0;
  while (next < chunks) {
    const end = Math.min(chunks, next + WINDOW);
    let reached = -1;
    let refused: number | null = null;
    let answered = 0;
    for (let s = next; s < end - 1; s++) link.send(dataMessage(s, chunk(s)));
    const take = (m: Uint8Array): 'more' | 'done' | 'skip' => {
      const r = parseReply(m);
      if (r?.kind === 'data-ack') {
        answered++;
        reached = Math.max(reached, r.next);
        return r.next >= end || answered >= end - next ? 'done' : 'more';
      }
      if (r?.kind === 'nak' && r.cmd === UPDATE.DATA) {
        answered++;
        if (r.reason !== 8) refused = r.reason;
        return refused !== null || answered >= end - next ? 'done' : 'more';
      }
      return 'skip';
    };
    const last = dataMessage(end - 1, chunk(end - 1));
    if (link.gather) await link.gather(last, take, timing.reply);
    else {
      const got = await link.request(last, (m) => take(m) === 'done', timing.reply);
      if (got === null) reached = -1;
    }
    if (refused !== null) return failed(`it refused chunk ${next} of ${chunks}: ${why(refused)}`);
    if (reached >= end) {
      next = end;
      tries = 0;
      progress?.(Math.min(next * CHUNK, bytes.length), bytes.length);
      continue;
    }
    // a chunk lost or out of order: where the unit stands, its status answered after every reply still on its way
    if (++tries > timing.retries) return failed(`chunk ${next} of ${chunks} not taken after ${timing.retries} tries`);
    const s = await updateStatus(link, timing.reply);
    if (typeof s === 'string') return failed(s);
    if (s.state !== 1) return failed('it stopped receiving (ten seconds with nothing, or it was reset)');
    next = s.nextSeq;
  }
  const ended = await command(link, endMessage(signature), UPDATE.END, timing.finish);
  if (ended) return failed(`it refused the image: ${ended}`);
  return null;
}

/** The running release kept: CONFIRM (45), its rollback cancelled once its own checks pass. */
export const confirmUpdate = (link: Link, ms = 1500): Promise<string | null> => command(link, frame(UPDATE.CONFIRM), UPDATE.CONFIRM, ms);

/** An app image's version and project, as its `esp_app_desc_t` says them (after the image's and first segment's headers); null where it has none. */
export function appDescription(bytes: ArrayLike<number>): { readonly version: string; readonly project: string } | null {
  if (bytes.length < 256) return null;
  const word = (bytes[32]! | (bytes[33]! << 8) | (bytes[34]! << 16) | (bytes[35]! << 24)) >>> 0;
  if (word !== 0xabcd5432) return null;
  const text = (at: number, n: number) => {
    let s = '';
    for (let i = at; i < at + n && bytes[i]; i++) s += String.fromCharCode(bytes[i]!);
    return s;
  };
  return { version: text(48, 32), project: text(80, 32) };
}
