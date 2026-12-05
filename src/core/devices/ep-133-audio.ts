/**
 * Lifted from yggi/KO-Multitool src/lib/device/download.ts @ 8b4b49e (`downloadSlot`, cut to what a pull needs: no resume
 * offset, no page-size measure) and src/lib/audio/wav.ts @ 8b4b49e (`toWav`, its rate and channels from the slot's
 * metadata). ep133-sysex v0.2.0 does not carry the download yet (yggi/ep133-sysex#4); when it does, this goes.
 *
 * A slot's file is raw little-endian s16 PCM, no container [verified on OS 2.5.1, ep133-sysex `docs/protocol/audio-format.md`
 * @ v0.2.0]: `GET_INIT` opens it and answers with the bytes remaining from the offset; `GET_DATA` returns one page at a
 * time, its 2-byte page echo checked, an empty data section the end. A WAV is the device's bytes with a 44-byte RIFF
 * header: nothing resampled, nothing re-encoded.
 */

import { fileInit, getFileData, getFileInit, nodeId, parseErrorReason, parseGetDataResponse, parseGetInitResponse, type Session } from '@yggi/ep133-sysex';

/** The device's native rate, which every slot document of the stock library states [verified, same]. */
export const EP133_RATE = 46875;

export interface SlotAudio {
  /** The PCM collected, never longer than the device said. */
  readonly bytes: Uint8Array;
  /** Whether every byte the device said it held arrived. */
  readonly complete: boolean;
  /** Why it stopped, when it did not finish. */
  readonly note?: string;
}

/** Pulls a slot's PCM, page by page; `signal` stops it between pages. Read tier only: `FILE_INIT`, `GET_INIT`, `GET_DATA`. */
export async function downloadSlot(
  session: Session,
  node: number,
  options: { readonly signal?: { readonly aborted: boolean }; readonly timeoutMs?: number } = {},
): Promise<SlotAudio> {
  const timeoutMs = options.timeoutMs ?? 4000;
  const fail = (note: string): SlotAudio => ({ bytes: new Uint8Array(0), complete: false, note });
  await session.request((id) => fileInit(id));
  const open = await session.request((id) => getFileInit(id, nodeId(node), 0), timeoutMs);
  if (open.timedOut) return fail('GET_INIT timed out');
  if (!open.parsed || open.parsed.status !== 0) return fail(`GET_INIT refused: ${open.parsed ? parseErrorReason(open.parsed.payload) : 'no response'}`);
  const info = parseGetInitResponse(open.parsed.payload);
  if (!info) return fail('GET_INIT answered too short to read');
  const expected = info.size;
  const chunks: Uint8Array[] = [];
  let collected = 0;
  let page = 0;
  let note: string | undefined;
  // A page carries at least a byte, so more pages than bytes means the loop is not converging.
  for (let pages = 0; collected < expected; pages++) {
    if (options.signal?.aborted) {
      note = `stopped after ${collected} of ${expected} bytes`;
      break;
    }
    if (pages > expected + 16) {
      note = `gave up after ${pages} pages with ${collected} of ${expected} bytes`;
      break;
    }
    const x = await session.request((id) => getFileData(id, page), timeoutMs);
    if (x.timedOut || !x.parsed || x.parsed.status !== 0) {
      note = `page ${page} ${x.timedOut ? 'timed out' : x.parsed ? `returned status 0x${x.parsed.status?.toString(16)}` : 'returned nothing'} after ${collected} of ${expected} bytes`;
      break;
    }
    const data = parseGetDataResponse(x.parsed.payload);
    if (!data || data.page !== page) {
      // A desynced stream: concatenating from here would build a plausible file of the wrong bytes.
      note = data ? `asked for page ${page} and the device answered ${data.page}` : `page ${page} answered too short to read`;
      break;
    }
    if (data.isEof) {
      note = `the device ended the file at ${collected} of ${expected} bytes`;
      break;
    }
    chunks.push(data.data);
    collected += data.data.length;
    page = (page + 1) & 0xffff;
  }
  const bytes = new Uint8Array(Math.min(collected, expected));
  let at = 0;
  for (const c of chunks) {
    const take = Math.min(c.length, bytes.length - at);
    bytes.set(c.subarray(0, take), at);
    at += take;
  }
  const complete = collected >= expected;
  return { bytes, complete, ...(complete ? {} : { note: note ?? `stopped at ${collected} of ${expected} bytes` }) };
}

const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

/** Raw s16 little-endian PCM in a canonical 44-byte RIFF header; an odd trailing byte, half a frame, is dropped. */
export function pcmWav(pcm: Uint8Array, rate = EP133_RATE, channels = 1): Uint8Array {
  const frameBytes = 2 * channels;
  const length = Math.floor(pcm.length / frameBytes) * frameBytes;
  const out = new Uint8Array(44 + length);
  const view = new DataView(out.buffer);
  out.set(ascii('RIFF'), 0);
  view.setUint32(4, 36 + length, true);
  out.set(ascii('WAVEfmt '), 8);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * frameBytes, true);
  view.setUint16(32, frameBytes, true);
  view.setUint16(34, 16, true);
  out.set(ascii('data'), 36);
  view.setUint32(40, length, true);
  out.set(pcm.subarray(0, length), 44);
  return out;
}
