/**
 * Lifted from Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982 (MIT): its `Device` class, the 7-bit packing, the
 * CRC-32 and the session's rules, ported to a `Link` and typed; nothing of the mod's own firmware.
 *
 * The Circuits' file protocol, the one Novation Components speaks over USB on stock firmware: `F0 00 20 29 01 <product>
 * 03 <command> … F7`, the product byte the one thing that differs between a Circuit Tracks and a Circuit Rhythm
 * (`family.ts`, decision 225). Its facts are Circuit Hacks' reading of the stock firmware 1.2.1 (build 4486), run there in
 * emulation of that firmware and on its author's unit, reads and writes; taken here as the source for this device by the
 * owner's word (2026-12-12), in place of a recording of Components (decision 004). Not yet run on the owner's unit.
 *
 * - **A session** (`40` open, `41` close) stops the transport and locks the panel until it closes; closing reloads the
 *   loaded project and samples where they changed. `40` with a session open, or `41` with none, damages the project in the
 *   device's RAM, so a session is first asked for with `0B 01`: an open one answers, a closed one says nothing.
 * - **Lists:** `0B 02` the packs, answered by a count and a `0C 02 <pack> <name>` each; `0B <type> <pack>` a pack's
 *   files of a type, a 14-bit count and a `0C <type> <pack> <slot> <name>` each. No end marker: the count says how many.
 * - **A file's size and CRC-32:** `0A` and `0D` with its type, pack and slot, a number of 8 nibbles back.
 * - **A read:** `01 <0> <type> <pack> <slot> 02 <0>`, answered by `01` with its size at byte 20 (or `06` where the slot
 *   is empty, `05` on failure), its bytes in `02` packets packed 8 to 7, then `03` with the CRC-32 of the whole file.
 * - **A write:** `01 <0> <type> <pack> <slot> 01 <length>`, then its bytes in `02 <k>` packets of 8,192 bytes packed 8 to 7,
 *   k from 1, then `03 <n + 1>` with the CRC-32 of the whole file, each answered by a status. Code 2 to a packet says which
 *   it has: the next is sent from there; code 4 to the end is a CRC that doesn't match, and the whole file goes again. A
 *   packet of another size is dropped and still acknowledged, so none is sent. The file there before is gone with the
 *   first message, and the new one has its slot's own name (`07_SESSION.ncs`): a rename follows where it has another.
 *   Novation Components recorded sending a project writes these same bytes (namirsab/circuit-tracks-tools
 *   `midi-monitor/sysex_capture.json` @ f064cee, MIT; `files.test.ts`).
 * - **A name:** `07 <type> <pack> <slot> <name>`, a pack's `07 02 <pack> <name>`; printable ASCII, 31 characters at most
 *   (a longer one runs over the firmware's stack).
 * - **An erase:** `08 <type> <pack> <slot>`, a pack's `08 02 <pack>`.
 * - **Status:** `04` done, `05` failed with its code at byte 19.
 *
 * Types: 2 a pack, 3 projects (`.ncs`), 4 patch banks (`.cpb`), 5 samples (`.wav`), 6 effects, 7 meta.
 */
import type { Link } from '../devices/driver';

/** What every message of a Circuit begins with; its product byte follows. */
const NOVATION_CIRCUITS = [0xf0, 0x00, 0x20, 0x29, 0x01] as const;

/** The kinds of file a pack holds, by the protocol's type. */
export const FILE_TYPE = { pack: 2, project: 3, patches: 4, sample: 5, effects: 6, meta: 7 } as const;
export type FileType = (typeof FILE_TYPE)[keyof typeof FILE_TYPE];

/** A number as 8 nibbles, the highest first. */
export const nibbles = (v: number): number[] => [28, 24, 20, 16, 12, 8, 4, 0].map((s) => (v >>> s) & 15);

/** The number of 8 nibbles at `at`. */
export function fromNibbles(b: ArrayLike<number>, at: number): number {
  let v = 0;
  for (let i = 0; i < 8; i++) v = v * 16 + ((b[at + i] ?? 0) & 15);
  return v;
}

/** Bytes packed 8 to 7: a byte of the next seven's high bits, the lowest bit first, then their low seven bits. */
export function pack7(d: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let i = 0; i < d.length; i += 7) {
    const n = Math.min(7, d.length - i);
    let high = 0;
    for (let k = 0; k < n; k++) high |= ((d[i + k]! >> 7) & 1) << k;
    out.push(high);
    for (let k = 0; k < n; k++) out.push(d[i + k]! & 0x7f);
  }
  return out;
}

/** `pack7` undone. */
export function unpack7(e: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(e.length);
  let o = 0;
  for (let i = 0; i < e.length; i += 8) {
    const high = e[i]!;
    const n = Math.min(7, e.length - i - 1);
    for (let k = 0; k < n; k++) out[o++] = e[i + 1 + k]! | (((high >> k) & 1) << 7);
  }
  return out.subarray(0, o);
}

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/** CRC-32 as zip and PNG take it, the one the device sums its files with. */
export function crc32(d: ArrayLike<number>): number {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = TABLE[(c ^ d[i]!) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A CRC as the library keeps a slot's: 8 hex digits. */
export const crcText = (crc: number): string => crc.toString(16).padStart(8, '0');

/** The longest name a file or a pack is given over USB. */
export const NAME_MAX = 31;

/** What opening a session came to: opened here, found open and adopted, or why not. */
export type Opened = { readonly ok: true; readonly adopted: boolean } | { readonly ok: false; readonly problem: string };

export interface PackListed {
  readonly pack: number;
  readonly name: string;
}

export interface FileListed {
  readonly slot: number;
  readonly name: string;
}

/** The file protocol as the Circuit of this product byte speaks it: `0x64` a Circuit Tracks, `0x63` a Circuit Rhythm. */
export function circuitFiles(product: number) {
  const HEAD = [...NOVATION_CIRCUITS, product, 0x03];
  /** A file-protocol message: the header, the command and its bytes, the end. */
  const fileMessage = (...body: number[]): Uint8Array => Uint8Array.from([...HEAD, ...body, 0xf7]);

  /** Whether a message is one of the file protocol's. */
  const isFileMessage = (m: ArrayLike<number>): boolean => m.length > 8 && HEAD.every((x, i) => m[i] === x);

  /** A status reply: `04` done, `05` failed with its code. */
  const isStatus = (m: Uint8Array) => isFileMessage(m) && (m[7] === 0x04 || m[7] === 0x05);
  const statusProblem = (m: Uint8Array | null, what: string): string | null =>
    !m ? `${what}: no answer in time` : m[7] === 0x04 ? null : `${what}: the device refused it (code ${m[19] ?? '?'})`;

  const text = (m: Uint8Array, from: number) => String.fromCharCode(...m.subarray(from, m.length - 1));

  /** The pack the device has loaded and its tracks' channels, as `F0 00 20 29 01 64 49 F7` is answered (`… 64 09 …`). */
  const STATE_QUERY = Uint8Array.from([...NOVATION_CIRCUITS, product, 0x49, 0xf7]);
  const isStateReply = (m: Uint8Array): boolean => m.length >= 20 && HEAD.slice(0, 6).every((x, i) => m[i] === x) && m[6] === 0x09;
  /** The loaded pack's number in a state reply: its last byte before the end. */
  const loadedPackOf = (m: Uint8Array): number => m[m.length - 2]!;

  /** Whether a file session is open: one left open answers `0B 01`, a closed one says nothing within a second. */
  async function sessionOpen(link: Link): Promise<boolean> {
    const m = await link.request(fileMessage(0x0b, 1), (x) => isFileMessage(x) && (x[7] === 0x0b || x[7] === 0x04 || x[7] === 0x05), 1000);
    return !!m;
  }

  /** A session opened, never twice: one already open is adopted (decision 004's guard against `40` with one open). */
  async function openSession(link: Link): Promise<Opened> {
    if (await sessionOpen(link)) return { ok: true, adopted: true };
    const m = await link.request(fileMessage(0x40, 0), isStatus, 60000);
    const problem = statusProblem(m, 'opening a file session');
    if (problem) return { ok: false, problem: m?.[19] === 3 ? 'the device is busy: a file session is open elsewhere (Components?)' : problem };
    return { ok: true, adopted: false };
  }

  /** The session closed, once; a problem in words, or null. */
  async function closeSession(link: Link): Promise<string | null> {
    return statusProblem(await link.request(fileMessage(0x41, 0), isStatus, 60000), 'closing the file session');
  }

  const isListHead = (type: number, pack?: number) => (m: Uint8Array) =>
    isFileMessage(m) && ((m[7] === 0x0b && m[8] === type && (pack === undefined || m[9] === pack)) || m[7] === 0x05);
  const isListItem = (type: number, pack?: number) => (m: Uint8Array) => isFileMessage(m) && m[7] === 0x0c && m[8] === type && (pack === undefined || m[9] === pack);

  /** The packs on the device, by number and name; or why not. */
  async function listPacks(link: Link): Promise<readonly PackListed[] | string> {
    if (!link.gather) return 'this connection cannot hear a list';
    let count = -1;
    let seen = 0;
    const got = await link.gather(
      fileMessage(0x0b, FILE_TYPE.pack),
      (m) => {
        if (count < 0 && isListHead(FILE_TYPE.pack)(m)) {
          count = m[7] === 0x05 ? 0 : m[9]!;
          return count === 0 ? 'done' : 'more';
        }
        if (count >= 0 && isListItem(FILE_TYPE.pack)(m)) return ++seen >= count ? 'done' : 'more';
        return 'skip';
      },
      20000,
      3000,
    );
    if (!got) return count < 0 ? 'no list of packs came back' : `the list of packs stopped after ${seen} of ${count}`;
    if (got[0]![7] === 0x05) return `the device refused to list its packs (code ${got[0]![19]})`;
    return got.slice(1).map((m) => ({ pack: m[9]!, name: text(m, 10) }));
  }

  /** A pack's files of one type, by slot and name; or why not. */
  async function listFiles(link: Link, type: FileType, pack: number): Promise<readonly FileListed[] | string> {
    if (!link.gather) return 'this connection cannot hear a list';
    let count = -1;
    let seen = 0;
    const got = await link.gather(
      fileMessage(0x0b, type, pack),
      (m) => {
        if (count < 0 && isListHead(type, pack)(m)) {
          count = m[7] === 0x05 ? 0 : m[10]! + 128 * m[11]!;
          return count === 0 ? 'done' : 'more';
        }
        if (count >= 0 && isListItem(type, pack)(m)) return ++seen >= count ? 'done' : 'more';
        return 'skip';
      },
      20000,
      3000,
    );
    if (!got) return count < 0 ? `no list of pack ${pack}'s files came back` : `the list of pack ${pack}'s files stopped after ${seen} of ${count}`;
    if (got[0]![7] === 0x05) return `the device refused to list pack ${pack}'s files (code ${got[0]![19]})`;
    return got.slice(1).map((m) => ({ slot: m[10]!, name: text(m, 11) }));
  }

  /** A number the device gives of a file (`0A` its size, `0D` its CRC-32); or why not. */
  async function fileNumber(link: Link, command: 0x0a | 0x0d, type: FileType, pack: number, slot: number, ms: number): Promise<number | string> {
    const m = await link.request(
      fileMessage(command, type, pack, slot),
      (x) => isFileMessage(x) && (x[7] === 0x05 || (x[7] === command && x[8] === type && x[9] === pack && x[10] === slot)),
      ms,
    );
    if (!m) return 'no answer in time';
    if (m[7] === 0x05) return `the device refused it (code ${m[19]})`;
    return fromNibbles(m, 11);
  }

  const fileSize = (link: Link, type: FileType, pack: number, slot: number) => fileNumber(link, 0x0a, type, pack, slot, 5000);
  const fileCrc = (link: Link, type: FileType, pack: number, slot: number) => fileNumber(link, 0x0d, type, pack, slot, 30000);

  /** The read request of a file. */
  const readRequest = (type: FileType, pack: number, slot: number): Uint8Array => fileMessage(0x01, ...nibbles(0), type, pack, slot, 0x02, ...nibbles(0));

  /**
   * A file read whole, its bytes checked against its size and the CRC-32 the device sends last; null where the slot is
   * empty; a problem in words.
   */
  async function readFile(link: Link, type: FileType, pack: number, slot: number): Promise<Uint8Array | null | string> {
    if (!link.gather) return 'this connection cannot hear a file in packets';
    let started = false;
    const got = await link.gather(
      readRequest(type, pack, slot),
      (m) => {
        if (!isFileMessage(m)) return 'skip';
        if (!started) {
          if (m[7] === 0x05 || m[7] === 0x06) return 'done';
          if (m[7] !== 0x01) return 'skip';
          started = true;
          return 'more';
        }
        if (m[7] === 0x02) return 'more';
        if (m[7] === 0x03) return 'done';
        return 'skip';
      },
      10000,
      5000,
    );
    if (!got) return started ? 'its packets stopped before the end' : 'no answer in time';
    const head = got[0]!;
    if (head[7] === 0x06) return null;
    if (head[7] === 0x05) return `the device refused to read it (code ${head[19]})`;
    const size = fromNibbles(head, 20);
    const out = new Uint8Array(size);
    let at = 0;
    for (const m of got.slice(1, -1)) {
      const d = unpack7(m.subarray(19, m.length - 1));
      if (at + d.length > size) return `more bytes came than its ${size}`;
      out.set(d, at);
      at += d.length;
    }
    if (at !== size) return `${at} of its ${size} bytes came`;
    const crc = fromNibbles(got[got.length - 1]!, 19);
    if (crc !== crc32(out)) return `its bytes do not match the CRC-32 the device sent (${crcText(crc)})`;
    return out;
  }

  /** The most a packet of a file holds: any other size but the last's is dropped. */
  const CHUNK = 0x2000;

  /**
   * A file written whole, its CRC-32 checked by the device as it ends, over whatever its slot held: what was there is read
   * and kept first by who calls this (decision 004). Null when it stands; else why not, in words.
   */
  async function writeFile(link: Link, type: FileType, pack: number, slot: number, bytes: Uint8Array, onProgress?: (done: number, total: number) => void): Promise<string | null> {
    const packets = Math.ceil(bytes.length / CHUNK);
    const crc = crc32(bytes);
    for (let attempt = 0; ; attempt++) {
      const begun = statusProblem(await link.request(fileMessage(0x01, ...nibbles(0), type, pack, slot, 0x01, ...nibbles(bytes.length)), isStatus, 10000), 'beginning to write');
      if (begun) return begun;
      for (let k = 1, resent = 0; k <= packets;) {
        const m = await link.request(fileMessage(0x02, ...nibbles(k), type, pack, slot, ...pack7(bytes.subarray((k - 1) * CHUNK, k * CHUNK))), isStatus, 10000);
        if (m?.[7] === 0x04) {
          onProgress?.(Math.min(k * CHUNK, bytes.length), bytes.length);
          k++;
          resent = 0;
          continue;
        }
        // code 2: the packet it has is named, so it goes on from the next
        const next = m?.[19] === 2 ? fromNibbles(m, 8) + 1 : 0;
        if (!m || next < 1 || next > packets || ++resent > 4) return statusProblem(m, `packet ${k} of ${packets}`);
        k = next;
      }
      // the device reads the file back from its card before it answers
      const ended = await link.request(
        fileMessage(0x03, ...nibbles(packets + 1), type, pack, slot, ...nibbles(crc)),
        isStatus,
        10000 + Math.ceil((1000 * bytes.length) / 0x100000),
      );
      if (ended?.[7] === 0x04) return null;
      if (ended?.[19] !== 4 || attempt >= 2) return statusProblem(ended, 'ending the write');
    }
  }

  const nameBytes = (name: string): number[] | string =>
    !/^[ -~]+$/.test(name) ? 'a name is printable ASCII' : name.length > NAME_MAX ? `a name is ${NAME_MAX} characters at most` : [...name].map((c) => c.charCodeAt(0));

  async function renameFile(link: Link, type: FileType, pack: number, slot: number, name: string): Promise<string | null> {
    const b = nameBytes(name);
    return typeof b === 'string' ? b : statusProblem(await link.request(fileMessage(0x07, type, pack, slot, ...b), isStatus, 10000), 'renaming it');
  }
  async function renamePack(link: Link, pack: number, name: string): Promise<string | null> {
    const b = nameBytes(name);
    return typeof b === 'string' ? b : statusProblem(await link.request(fileMessage(0x07, FILE_TYPE.pack, pack, ...b), isStatus, 30000), 'renaming the pack');
  }
  const eraseFile = async (link: Link, type: FileType, pack: number, slot: number): Promise<string | null> =>
    statusProblem(await link.request(fileMessage(0x08, type, pack, slot), isStatus, 10000), 'erasing it');
  const erasePack = async (link: Link, pack: number): Promise<string | null> =>
    statusProblem(await link.request(fileMessage(0x08, FILE_TYPE.pack, pack), isStatus, 60000), 'erasing the pack');

  return {
    product,
    fileMessage,
    isFileMessage,
    STATE_QUERY,
    isStateReply,
    loadedPackOf,
    sessionOpen,
    openSession,
    closeSession,
    listPacks,
    listFiles,
    fileSize,
    fileCrc,
    readRequest,
    readFile,
    writeFile,
    renameFile,
    renamePack,
    eraseFile,
    erasePack,
  };
}

/** The protocol as one Circuit speaks it. */
export type CircuitFiles = ReturnType<typeof circuitFiles>;
