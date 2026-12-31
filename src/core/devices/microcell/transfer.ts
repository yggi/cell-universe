/**
 * Bytes sent to a microcell device whole or not at all, over its control protocol: a piece of cells into a slot
 * (`cells.ts`, decision 192), a file onto its card (`files.ts`, decision 218). Both are begun with their size and hash,
 * sent a part at a time, each answered, and ended, and the device puts them in their place only then. Pure.
 */
import type { Link } from '../sdk';
import { frame, pack7, rd21, u21 } from './update';

/** Bytes a part carries at most. */
export const TRANSFER_CHUNK = 98;

const HEAD = [0xf0, 0x7d, 0x6d, 0x63];
const NAK = 0x7e;
const ACK = 0x7f;

/** Whether a message is one of the control protocol's, and what it says between its command and its end. */
export const ours = (m: ArrayLike<number>): boolean => m.length >= 6 && HEAD.every((b, i) => m[i] === b);
export const body = (m: ArrayLike<number>): number[] => Array.from(m).slice(5, m.length - 1);
export const ascii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));

/** A reply's text from `at` to its 0, and where the next thing starts. */
export function text(p: readonly number[], at: number): [string, number] {
  const end = p.indexOf(0, at);
  const stop = end < 0 ? p.length : end;
  return [String.fromCharCode(...p.slice(at, stop)), stop + 1];
}

/** FNV-1a over bytes, as the device checks what arrived. */
export function bytesHash(bytes: ArrayLike<number>): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i]!, 0x01000193) >>> 0;
  return h >>> 0;
}

/** One request and its answer: the reply of a command, its ACK, or why it was refused, as `refusal` reads its NAK. */
export type Ask = (link: Link, message: Uint8Array, reply: number, ms: number) => Promise<Uint8Array | string>;

export const asker =
  (refusal: (nak: ArrayLike<number>) => string, silent: string): Ask =>
  async (link, message, reply, ms) => {
    const cmd = message[4]!;
    const got = await link.request(message, (m) => ours(m) && ((m[4] === reply && (reply !== ACK || m[5] === cmd)) || (m[4] === NAK && m[5] === cmd)), ms);
    return !got ? silent : got[4] === NAK ? refusal(got) : got;
  };

/** What is sent, by which commands, and what is said where it doesn't arrive. */
export interface Transfer {
  readonly cmd: { readonly BEGIN: number; readonly DATA: number; readonly DATA_ACK: number; readonly END: number; readonly ABORT: number };
  /** What its begin says: where it goes, its size, its hash. */
  readonly begin: readonly number[];
  readonly bytes: Uint8Array;
  /** Whether the device is receiving, and the part it expects next. */
  readonly at: (ms: number) => Promise<{ readonly receiving: boolean; readonly next: number } | string>;
  readonly refusal: (nak: ArrayLike<number>) => string;
  readonly silent: string;
  /** The refusal that says it is busy; then why, where nothing is on its way to it, and where something is. */
  readonly busy: string;
  readonly measuring: string;
  readonly another: string;
}

/** How long a transfer stands still before it is taken for left behind, in ms: a part of one takes a few. */
const STILL = 600;

/** How often in a row a part may go unanswered before a transfer is given up. */
const RETRIES = 5;

/** Begun, sent a part at a time (a lost one again, from where the device stands), ended. Null once the device holds it; else why not. */
export async function sendWhole(
  link: Link,
  t: Transfer,
  progress?: (sent: number, total: number) => void,
  ms: { readonly part: number; readonly end: number } = { part: 1000, end: 5000 },
): Promise<string | null> {
  const { cmd, bytes, silent } = t;
  const ask = asker(t.refusal, silent);
  const begin = () => ask(link, frame(cmd.BEGIN, t.begin), ACK, ms.part);
  let begun = await begin();
  if (begun === silent || begun === t.busy) {
    // an answer lost leaves it waiting for what nobody sends, ten seconds long: called off where nothing moves on it
    const was = await t.at(ms.part);
    if (typeof was !== 'string' && was.receiving) {
      await link.pause(STILL);
      const now = await t.at(ms.part);
      if (typeof now !== 'string' && now.receiving && now.next !== was.next) return t.another;
      await ask(link, frame(cmd.ABORT), ACK, ms.part);
    } else if (typeof was !== 'string' && begun !== silent) return t.measuring;
    begun = await begin();
  }
  if (typeof begun === 'string') return begun;
  const failed = async (why: string) => {
    await ask(link, frame(cmd.ABORT), ACK, ms.part);
    return why;
  };
  const parts = Math.ceil(bytes.length / TRANSFER_CHUNK);
  for (let next = 0, tries = 0; next < parts;) {
    const message = frame(cmd.DATA, [...u21(next), ...pack7(bytes.subarray(next * TRANSFER_CHUNK, (next + 1) * TRANSFER_CHUNK))]);
    const got = await link.request(message, (m) => ours(m) && (m[4] === cmd.DATA_ACK || (m[4] === NAK && m[5] === cmd.DATA)), ms.part);
    if (got?.[4] === cmd.DATA_ACK && rd21(got, 5) === next + 1) {
      next++;
      tries = 0;
      progress?.(Math.min(bytes.length, next * TRANSFER_CHUNK), bytes.length);
      continue;
    }
    if (got?.[4] === NAK && got[6] !== 8) return failed(t.refusal(got));
    if (++tries > RETRIES) return failed(`part ${next + 1} of ${parts} was not taken after ${RETRIES} tries`);
    const at = await t.at(ms.part);
    if (typeof at === 'string') continue; // (nothing heard at all: tried again, as often as a part is)
    if (!at.receiving) return 'it stopped receiving (ten seconds with nothing, or it was reset)';
    next = at.next;
  }
  const ended = await ask(link, frame(cmd.END), ACK, ms.end);
  return typeof ended === 'string' ? (ended === silent ? failed(ended) : ended) : null;
}
