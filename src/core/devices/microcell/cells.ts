/**
 * Pieces of cells kept in a microcell device's slots (decision 192), over the control protocol's "Cells" messages (SysEx
 * 70 to 7D, its configuration port alone): what the device reads, its slots listed, a piece sent whole or not at all,
 * read back, erased, and what plays now with the knobs it brings. As yggi/microcell `docs/control-protocol.md` ("Cells")
 * and `lib/microcell_core/src/microcell/cells/library.h` @ c3b639e write them; this package's own firmware, so its
 * document is the vendor's (decision 004). A conversation as its receiver has it, byte for byte, is
 * `fixtures/microcell/cells-transcript.txt`, which these messages are held to. Pure.
 */
import type { Held, Link } from '../sdk';
import type { ManifestCells } from './manifest';
import { rd14, u14 } from './protocol';
import { frame, pack7, rd21, rd32, u21, u32, unpack7 } from './update';

export const CELLS_DOC = 'yggi/microcell docs/control-protocol.md ("Cells")';

export const PIECE = {
  ABOUT_REQ: 0x70,
  ABOUT: 0x71,
  LIST_REQ: 0x72,
  LIST: 0x73,
  BEGIN: 0x74,
  DATA: 0x75,
  DATA_ACK: 0x76,
  END: 0x77,
  ABORT: 0x78,
  READ_REQ: 0x79,
  READ: 0x7a,
  ERASE: 0x7b,
  PLAYING_REQ: 0x7c,
  PLAYING: 0x7d,
  NAK: 0x7e,
  ACK: 0x7f,
} as const;

/** Bytes of bytecode a message carries at most, and a name's length. */
export const PIECE_CHUNK = 98;
export const PIECE_NAME = 40;

/** Why the device said no, by the reason byte of its NAK; 15 brings its own words. */
export const PIECE_REASONS: Readonly<Record<number, string>> = {
  1: 'its firmware takes no pieces of cells',
  2: 'it has no such slot, or the message was malformed',
  3: 'that program is its firmware’s own',
  5: 'it is busy: another piece is on its way, or it is measuring',
  6: 'the piece is too large, or there is no room left',
  8: 'a part came out of order',
  9: 'its flash refused the write',
  11: 'what arrived is not what was sent (its hash differs)',
  13: 'it takes pieces on its configuration port alone',
  15: 'its firmware can’t play it',
};

/** What a device says it takes, and how much room it has (71). */
export interface PieceRoom {
  readonly receiving: boolean;
  readonly bytecode: number;
  readonly dictionary: number;
  readonly profile: number;
  readonly voices: number;
  readonly first: number;
  readonly last: number;
  readonly largest: number;
  readonly free: number;
  readonly next: number;
}

/** A slot that holds something: its program, the piece's size in bytes, its hash and its name. */
export interface PieceSlot {
  readonly slot: number;
  readonly size: number;
  readonly hash: number;
  readonly name: string;
}

/** The nrpn of a knob no control turns: its CC does, 70 for the first, on the channel it plays. */
export const BY_CC = 0x3fff;

/** A knob of what plays: its name in the piece, the control that turns it, and where it stands, 0 to 16383. */
export interface PieceKnob {
  readonly name: string;
  readonly nrpn: number;
  readonly value: number;
}

/** What plays now (7D). */
export interface PiecePlaying {
  readonly state: 'nothing' | 'building' | 'ready' | 'refused';
  readonly program: number;
  readonly kit: boolean;
  readonly name: string;
  readonly why: string;
  readonly knobs: readonly PieceKnob[];
  /** A kit's drums in its order: the key each is played by; none said by an older firmware. */
  readonly drums: readonly number[];
  /** The device's clock: the ticks since its start, 24 a beat, while it runs; none where the firmware has none. */
  readonly clock?: { readonly running: boolean; readonly ticks: number };
}

/** A piece as it is sent: its name and its bytecode, with what the bytecode's header says a reader needs. */
export interface Piece {
  readonly name: string;
  readonly code: Uint8Array;
  readonly bytecode: number;
  readonly dictionary: number;
  readonly profile: number;
}

const HEAD = [0xf0, 0x7d, 0x6d, 0x63];
const PLAYING = ['nothing', 'building', 'ready', 'refused'] as const;
const ascii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));

/** FNV-1a over bytes, as the device checks what arrived. */
export function pieceHash(code: ArrayLike<number>): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < code.length; i++) h = Math.imul(h ^ code[i]!, 0x01000193) >>> 0;
  return h >>> 0;
}

/** A name as a device keeps it: printable ASCII, accents dropped, at most 40 characters. */
export function pieceName(title: string): string {
  const plain = title
    .normalize('NFKD')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7e]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PIECE_NAME)
    .trim();
  return plain || 'untitled';
}

/** Whether a device's firmware reads a piece, by what its manifest says; else why not, in words. */
export function pieceProblem(piece: Piece, takes: ManifestCells): string | null {
  if (piece.bytecode !== takes.bytecode) return `it is written as cells’ bytecode ${piece.bytecode}, and its firmware reads ${takes.bytecode}`;
  if (piece.dictionary !== parseInt(takes.dictionary, 16)) return 'its firmware reads another version of cells than this app writes: update the one that is older';
  if (piece.profile > takes.profile) return `it needs profile ${piece.profile} of cells, and its firmware plays up to ${takes.profile}`;
  return null;
}

const ours = (m: ArrayLike<number>) => m.length >= 6 && HEAD.every((b, i) => m[i] === b);
const body = (m: ArrayLike<number>) => Array.from(m).slice(5, m.length - 1);

/** A reply's text from `at` to its 0, and where the next thing starts. */
function text(p: readonly number[], at: number): [string, number] {
  const end = p.indexOf(0, at);
  const stop = end < 0 ? p.length : end;
  return [String.fromCharCode(...p.slice(at, stop)), stop + 1];
}

export function readRoom(m: ArrayLike<number>): PieceRoom | null {
  const p = body(m);
  if (!ours(m) || m[4] !== PIECE.ABOUT || p.length < 24) return null;
  return {
    receiving: p[0] === 1,
    bytecode: p[1]!,
    dictionary: rd32(p, 2),
    profile: p[7]!,
    voices: p[8]!,
    first: rd14(p, 9),
    last: rd14(p, 11),
    largest: rd21(p, 13),
    free: rd32(p, 16),
    next: rd21(p, 21),
  };
}

export function readSlotsPart(m: ArrayLike<number>): { readonly last: boolean; readonly slots: readonly PieceSlot[] } | null {
  const p = body(m);
  if (!ours(m) || m[4] !== PIECE.LIST || p.length < 2) return null;
  const slots: PieceSlot[] = [];
  for (let i = 0, at = 2; i < p[1]! && at + 10 <= p.length; i++) {
    const [name, next] = text(p, at + 10);
    slots.push({ slot: rd14(p, at), size: rd21(p, at + 2), hash: rd32(p, at + 5), name });
    at = next;
  }
  return { last: p[0] === 1, slots };
}

export function readPlaying(m: ArrayLike<number>): PiecePlaying | null {
  const p = body(m);
  if (!ours(m) || m[4] !== PIECE.PLAYING || p.length < 6) return null;
  const [name, whyAt] = text(p, 4);
  const [why, countAt] = text(p, whyAt);
  const knobs: PieceKnob[] = [];
  let at = countAt + 1;
  for (let i = 0; i < (p[countAt] ?? 0) && at + 4 <= p.length; i++) {
    const [knob, next] = text(p, at + 4);
    knobs.push({ nrpn: rd14(p, at), value: rd14(p, at + 2), name: knob });
    at = next;
  }
  const drums = p.slice(at + 1, at + 1 + (p[at] ?? 0));
  const tail = at + 1 + drums.length;
  const clock = p.length >= tail + 4 ? { running: p[tail] === 1, ticks: rd21(p, tail + 1) } : undefined;
  return { state: PLAYING[p[0]!] ?? 'nothing', program: rd14(p, 1), kit: p[3] === 1, name, why, knobs, drums, ...(clock ? { clock } : {}) };
}

const refusal = (m: ArrayLike<number>): string => {
  const reason = m[6]!;
  const [why] = reason === 15 ? text(body(m), 2) : [''];
  return why || (PIECE_REASONS[reason] ?? `refused (${reason})`);
};
const SILENT = 'it did not answer: its firmware may take no pieces of cells';

/** One request and its answer: the reply of a command, its ACK, or why it was refused. */
async function ask(link: Link, message: Uint8Array, reply: number, ms: number): Promise<Uint8Array | string> {
  const cmd = message[4]!;
  const got = await link.request(message, (m) => ours(m) && ((m[4] === reply && (reply !== PIECE.ACK || m[5] === cmd)) || (m[4] === PIECE.NAK && m[5] === cmd)), ms);
  return !got ? SILENT : got[4] === PIECE.NAK ? refusal(got) : got;
}

const UNREAD = 'its answer could not be read';

/** What it takes and has room for, or why it doesn't say. */
export async function pieceRoom(link: Link, ms = 1000): Promise<PieceRoom | string> {
  const got = await ask(link, frame(PIECE.ABOUT_REQ), PIECE.ABOUT, ms);
  return typeof got === 'string' ? got : (readRoom(got) ?? UNREAD);
}

/** Its slots that hold something, in order: its instruments', or those from `first` on, past them. */
export async function pieceSlots(link: Link, ms = 1000, first = 0): Promise<readonly PieceSlot[] | string> {
  const slots: PieceSlot[] = [];
  for (let from = first; from < 0x4000;) {
    const got = await ask(link, frame(PIECE.LIST_REQ, u14(from)), PIECE.LIST, ms);
    if (typeof got === 'string') return got;
    const part = readSlotsPart(got);
    if (!part) return UNREAD;
    slots.push(...part.slots);
    if (part.last || !part.slots.length) break;
    from = part.slots.at(-1)!.slot + 1;
  }
  return slots;
}

/** What plays now, on channel 1 or the one given (a firmware whose channels have instruments of their own, decision 195). */
export async function piecePlaying(link: Link, ms = 1000, channel?: number): Promise<PiecePlaying | string> {
  const got = await ask(link, frame(PIECE.PLAYING_REQ, channel === undefined ? [] : [channel]), PIECE.PLAYING, ms);
  return typeof got === 'string' ? got : (readPlaying(got) ?? UNREAD);
}

/** The processor slots of a device that has some: what it plays where the control's option is `option` on a channel; undefined for none. */
export function processorSlot(takes: Pick<ManifestCells, 'processors'>, options: number, option: number, channel: number): number | undefined {
  if (!takes.processors || option <= 0 || option >= options) return undefined;
  return option === options - 1 ? takes.processors.channel + channel : takes.processors.own + option;
}

/** One slot as its list says it; undefined where it holds nothing. */
export async function pieceAt(link: Link, slot: number, ms = 1000): Promise<PieceSlot | undefined | string> {
  const got = await ask(link, frame(PIECE.LIST_REQ, u14(slot)), PIECE.LIST, ms);
  return typeof got === 'string' ? got : readSlotsPart(got)?.slots.find((s) => s.slot === slot);
}

/** A slot's bytecode read back, checked against its hash. */
export async function readPiece(link: Link, slot: PieceSlot, ms = 1000): Promise<Uint8Array | string> {
  const bytes: number[] = [];
  for (let k = 0, chunks = 1; k < chunks; k++) {
    const got = await ask(link, frame(PIECE.READ_REQ, [...u14(slot.slot), ...u14(k)]), PIECE.READ, ms);
    if (typeof got === 'string') return got;
    const p = body(got);
    if (rd14(p, 0) !== slot.slot || rd14(p, 2) !== k) return UNREAD;
    chunks = rd14(p, 4);
    bytes.push(...unpack7(p.slice(6)));
  }
  return bytes.length === slot.size && pieceHash(bytes) === slot.hash ? Uint8Array.from(bytes) : 'what came back is not what its list says it holds';
}

/** A slot emptied; null once it is, else why not. */
export async function erasePiece(link: Link, slot: number, ms = 3000): Promise<string | null> {
  const got = await ask(link, frame(PIECE.ERASE, u14(slot)), PIECE.ACK, ms);
  return typeof got === 'string' ? got : null;
}

/** How long a transfer stands still before it is taken for left behind, in ms: a part of one takes a few. */
const STILL = 600;
const MEASURING = 'it is measuring (its hardware test, or a probe), and takes nothing meanwhile: `test stop` and `probe stop` on its console end them';

/** How often in a row a part may go unanswered before a transfer is given up. */
const RETRIES = 5;

/**
 * A piece written to a slot: begun, sent a part at a time, each answered (a lost one sent again from where the device
 * stands), ended. Null once the device holds it; else why not, the slot as it was.
 */
export async function sendPiece(
  link: Link,
  slot: number,
  piece: Pick<Piece, 'name' | 'code'>,
  progress?: (sent: number, total: number) => void,
  ms: { readonly part: number; readonly end: number } = { part: 1000, end: 5000 },
): Promise<string | null> {
  const { code } = piece;
  const begin = () => ask(link, frame(PIECE.BEGIN, [...u14(slot), ...u21(code.length), ...u32(pieceHash(code)), ...ascii(pieceName(piece.name)), 0]), PIECE.ACK, ms.part);
  let begun = await begin();
  if (begun === SILENT || begun === PIECE_REASONS[5]) {
    // an answer lost leaves it waiting for a piece nobody sends, ten seconds long: called off where nothing moves on it
    const was = await pieceRoom(link, ms.part);
    if (typeof was !== 'string' && was.receiving) {
      await link.pause(STILL);
      const now = await pieceRoom(link, ms.part);
      if (typeof now !== 'string' && now.receiving && now.next !== was.next) return 'another piece is on its way to it: try again once that is there';
      await ask(link, frame(PIECE.ABORT), PIECE.ACK, ms.part);
    } else if (typeof was !== 'string' && begun !== SILENT) return MEASURING;
    begun = await begin();
  }
  if (typeof begun === 'string') return begun;
  const failed = async (why: string) => {
    await ask(link, frame(PIECE.ABORT), PIECE.ACK, ms.part);
    return why;
  };
  const parts = Math.ceil(code.length / PIECE_CHUNK);
  for (let next = 0, tries = 0; next < parts;) {
    const message = frame(PIECE.DATA, [...u21(next), ...pack7(code.subarray(next * PIECE_CHUNK, (next + 1) * PIECE_CHUNK))]);
    const got = await link.request(message, (m) => ours(m) && (m[4] === PIECE.DATA_ACK || (m[4] === PIECE.NAK && m[5] === PIECE.DATA)), ms.part);
    if (got?.[4] === PIECE.DATA_ACK && rd21(got, 5) === next + 1) {
      next++;
      tries = 0;
      progress?.(Math.min(code.length, next * PIECE_CHUNK), code.length);
      continue;
    }
    if (got?.[4] === PIECE.NAK && got[6] !== 8) return failed(refusal(got));
    if (++tries > RETRIES) return failed(`part ${next + 1} of ${parts} was not taken after ${RETRIES} tries`);
    const room = await pieceRoom(link, ms.part);
    if (typeof room === 'string') continue; // (nothing heard at all: tried again, as often as a part is)
    if (!room.receiving) return 'it stopped receiving (ten seconds with nothing, or it was reset)';
    next = room.next;
  }
  const ended = await ask(link, frame(PIECE.END), PIECE.ACK, ms.end);
  return typeof ended === 'string' ? (ended === SILENT ? failed(ended) : ended) : null;
}

/** A program chosen on the configuration port: Bank Select, then Program Change. */
export const chooseProgram = (bank: number, program: number): readonly (readonly number[])[] => [
  [0xb0, 0, bank & 0x7f],
  [0xc0, program & 0x7f],
];

/** What plays, waited for until `program` is built or refused: the first with a new wave takes seconds. */
export async function pieceReady(link: Link, program: number, tries = 40, every = 500): Promise<PiecePlaying | string> {
  let last: PiecePlaying | string = SILENT;
  for (let i = 0; i < tries; i++) {
    last = await piecePlaying(link);
    if (typeof last !== 'string' && last.program === program && (last.state === 'ready' || last.state === 'refused')) return last;
    await link.pause(i < 4 ? 100 : every);
  }
  return typeof last === 'string' ? last : 'it has not built it yet';
}

/** The slot a piece goes to when none is chosen: the one that holds its name, else the first empty; null where all are full. */
export function slotFor(name: string, slots: readonly PieceSlot[], takes: Pick<ManifestCells, 'first' | 'last'>): number | null {
  const same = slots.find((s) => s.name === pieceName(name));
  if (same) return same.slot;
  const full = new Set(slots.map((s) => s.slot));
  for (let s = takes.first; s <= takes.last; s++) if (!full.has(s)) return s;
  return null;
}

/** What a slot held, as a snapshot keeps it before it is overwritten or erased (decision 004): its bytes as a file, a whole play's by its number `play`. */
export const heldPiece = (slot: PieceSlot, code: Uint8Array, play?: number): Held => ({
  slot: play === undefined ? `program-${slot.slot}` : `play-${play}`,
  name: slot.name,
  kind: 'data',
  format: play === undefined ? 'cells-bytecode' : 'cells-play',
  ext: play === undefined ? 'celb' : 'cpl',
  bytes: code,
});
