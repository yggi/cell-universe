/**
 * The files a microcell device keeps on its card, reached by path (decision 218), over the control protocol's "Files"
 * messages (SysEx 52 to 5F, its configuration port alone): the folders its manifest names, listed, a file read, written
 * whole or not at all, and erased. The device checks a file with its own readers before it takes it. As yggi/microcell
 * `docs/control-protocol.md` ("Files") and `lib/microcell_core/src/microcell/files/files.h` write them; a conversation as
 * its receiver has it, byte for byte, is `fixtures/microcell/files-transcript.txt`, which these are held to. Pure.
 */
import type { Held, Link, Placement } from '../sdk';
import { u14 } from './protocol';
import { ascii, asker, body, bytesHash, ours, sendWhole, text } from './transfer';
import { frame, rd21, rd32, u21, u32, unpack7 } from './update';

export const FILES_DOC = 'yggi/microcell docs/control-protocol.md ("Files")';

export const FILE = {
  ABOUT_REQ: 0x52,
  ABOUT: 0x53,
  LIST_REQ: 0x54,
  LIST: 0x55,
  OPEN: 0x56,
  OPENED: 0x57,
  PART_REQ: 0x58,
  PART: 0x59,
  BEGIN: 0x5a,
  DATA: 0x5b,
  DATA_ACK: 0x5c,
  END: 0x5d,
  ABORT: 0x5e,
  ERASE: 0x5f,
  NAK: 0x7e,
  ACK: 0x7f,
} as const;

/** Why the device said no, by the reason byte of its NAK; 15 brings its own words. */
export const FILE_REASONS: Readonly<Record<number, string>> = {
  1: 'its firmware gives no files',
  2: 'it has no such folder, or its card can’t have a file of that name',
  3: 'that folder is its firmware’s own',
  5: 'it is busy with its card, or another file is on its way',
  6: 'the file is too large',
  8: 'a part came out of order',
  9: 'its card refused it: none is in, it is full, or a folder still has files in it',
  11: 'what arrived is not what was sent (its hash differs)',
  13: 'it gives its files on its configuration port alone',
  15: 'its firmware can’t read it',
  16: 'it is not on the card',
};

/** What it says of its card (53). */
export interface CardRoom {
  /** Whether there is a card in it that it can read. */
  readonly there: boolean;
  readonly receiving: boolean;
  /** Whether it is at work on its card. */
  readonly busy: boolean;
  readonly next: number;
  readonly largest: number;
  readonly free: number;
}

export interface DeviceFile {
  readonly path: string;
  readonly size: number;
}

export interface CardListing {
  readonly files: readonly DeviceFile[];
  /** Files with a name no message can carry (accents, or a path over 96 characters): on the card, and not reached from here. */
  readonly leftOut: number;
}

const refusal = (m: ArrayLike<number>): string => {
  const reason = m[6]!;
  const [why] = reason === 15 ? text(body(m), 2) : [''];
  return why || (FILE_REASONS[reason] ?? `refused (${reason})`);
};
const SILENT = 'it did not answer: its firmware may give no files';
const UNREAD = 'its answer could not be read';
const ask = asker(refusal, SILENT);

/** How long its card may take over a request, in ms: a whole file read or written. */
const CARD_MS = 5000;

export function readCardRoom(m: ArrayLike<number>): CardRoom | null {
  const p = body(m);
  if (!ours(m) || m[4] !== FILE.ABOUT || p.length < 14) return null;
  return { there: p[0] === 1, receiving: p[1] === 1, busy: p[2] === 1, next: rd21(p, 3), largest: rd21(p, 6), free: rd32(p, 9) };
}

/** Whether a card is in it and how much room it has, or why it doesn't say. */
export async function cardRoom(link: Link, ms = 1000): Promise<CardRoom | string> {
  const got = await ask(link, frame(FILE.ABOUT_REQ), FILE.ABOUT, ms);
  return typeof got === 'string' ? got : (readCardRoom(got) ?? UNREAD);
}

/** One folder's files and folders, in as many parts as it takes. */
async function listFolder(
  link: Link,
  folder: string,
  ms: number,
): Promise<{ readonly entries: readonly (DeviceFile & { readonly folder: boolean })[]; readonly leftOut: number } | string> {
  const entries: (DeviceFile & { readonly folder: boolean })[] = [];
  for (;;) {
    const got = await ask(link, frame(FILE.LIST_REQ, [...u14(entries.length), ...ascii(folder), 0]), FILE.LIST, ms);
    if (typeof got === 'string') return got;
    const p = body(got);
    if (p.length < 3) return UNREAD;
    for (let i = 0, at = 3; i < p[2]!; i++) {
      const [name, next] = text(p, at + 6);
      if (!name) return UNREAD;
      entries.push({ path: `${folder}/${name}`, size: rd32(p, at + 1), folder: p[at] === 1 });
      at = next;
    }
    if (p[0] === 1 || !p[2]) return { entries, leftOut: p[1]! };
  }
}

/** Every file in a device's folders, those in folders inside them too. A folder that isn't on the card yet holds none. */
export async function listCard(link: Link, folders: readonly string[], ms = CARD_MS): Promise<CardListing | string> {
  const files: DeviceFile[] = [];
  let leftOut = 0;
  for (const todo = [...folders]; todo.length;) {
    const got = await listFolder(link, todo.shift()!, ms);
    if (got === FILE_REASONS[16]) continue;
    if (typeof got === 'string') return got;
    leftOut += got.leftOut;
    for (const e of got.entries) {
      if (e.folder) todo.push(e.path);
      else files.push({ path: e.path, size: e.size });
    }
  }
  return { files: files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)), leftOut };
}

/** A file read from the card, checked against its hash. */
export async function readCardFile(link: Link, path: string, ms = 1000): Promise<Uint8Array | string> {
  const opened = await ask(link, frame(FILE.OPEN, [...ascii(path), 0]), FILE.OPENED, CARD_MS);
  if (typeof opened === 'string') return opened;
  const size = rd21(opened, 5);
  const hash = rd32(opened, 8);
  const bytes = new Uint8Array(size);
  for (let k = 0, at = 0; at < size; k++) {
    // (a part lost on the wire is asked for once more)
    let got = await ask(link, frame(FILE.PART_REQ, u21(k)), FILE.PART, ms);
    if (got === SILENT) got = await ask(link, frame(FILE.PART_REQ, u21(k)), FILE.PART, ms);
    if (typeof got === 'string') return got;
    const p = body(got);
    const part = unpack7(p.slice(3));
    if (rd21(p) !== k || !part.length || at + part.length > size) return UNREAD;
    bytes.set(part, at);
    at += part.length;
  }
  return bytesHash(bytes) === hash ? bytes : 'what came back is not what its card holds';
}

/** A file written to the card. Null once the device has read it as its own and kept it; else why not, what the path held as it was. */
export const writeCardFile = (link: Link, path: string, bytes: Uint8Array, progress?: (sent: number, total: number) => void): Promise<string | null> =>
  sendWhole(
    link,
    {
      cmd: FILE,
      begin: [...u21(bytes.length), ...u32(bytesHash(bytes)), ...ascii(path), 0],
      bytes,
      at: (ms) => cardRoom(link, ms),
      refusal,
      silent: SILENT,
      busy: FILE_REASONS[5]!,
      measuring: 'it is still at work on its card: try again in a moment',
      another: 'another file is on its way to it: try again once that is there',
    },
    progress,
    { part: 1000, end: CARD_MS },
  );

/** A file erased from the card; null once it is, else why not. */
export async function eraseCardFile(link: Link, path: string): Promise<string | null> {
  const got = await ask(link, frame(FILE.ERASE, [...ascii(path), 0]), FILE.ACK, CARD_MS);
  return typeof got === 'string' ? got : null;
}

/** A path's folder among those a manifest names, and its name past it without its ending. */
export function cardPlace(path: string, folders: readonly string[]): { readonly folder: string; readonly name: string } {
  const folder = folders.find((f) => path.startsWith(`${f}/`)) ?? '';
  return { folder, name: path.slice(folder ? folder.length + 1 : 0).replace(/\.[^./]+$/, '') };
}

/** Whether a snapshot's slot is a file of the card: its path in one of the folders. */
export const onCard = (slot: string, folders: readonly string[]): boolean => folders.some((f) => slot.startsWith(`${f}/`));

/** A file of the card as a snapshot keeps it (decision 004): its slot its path, its format what it says it is. */
export function heldFile(path: string, bytes: Uint8Array): Held {
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? 'bin';
  const head = /^\s*\{\s*"format"\s*:\s*"([a-z0-9-]+)"/.exec(String.fromCharCode(...bytes.subarray(0, 80)))?.[1];
  return {
    slot: path,
    name: path
      .split('/')
      .pop()!
      .replace(/\.[^.]+$/, ''),
    kind: 'data',
    format: head ?? ext,
    ext,
    bytes,
  };
}

/** What a snapshot kept of the card, by path: the hash of each file's bytes in the library. */
export const cardOf = (placements: readonly Placement[], folders: readonly string[]): ReadonlyMap<string, string> =>
  new Map(placements.flatMap((p) => (p.item && onCard(p.slot, folders) ? [[p.slot, p.item] as const] : [])));
