/**
 * What a microcell device with light shows, read for a preview (decision 164, yggi/microcell#14): SysEx 50 asks, 51
 * answers in parts of whole rows, each its width, height, first row, row count and whether it is the last, then the
 * rows' RGB packed 8-to-7 as an update's bytes are; on its configuration port only, at most 15 a second. The frame in
 * logical order (rows top-down, left to right), before gamma, as the unit drew it. Pure.
 */
import type { Link } from '../sdk';
import { CMD, isReply, rd14, request } from './protocol';
import { unpack7 } from './update';

export const FRAME_DOC = 'yggi/microcell docs/control-protocol.md ("frame", 50 and 51), yggi/microcell#15';

/** A frame: its size and its RGB, three bytes a LED, rows top-down. */
export interface LightFrame {
  readonly width: number;
  readonly height: number;
  readonly rgb: Uint8Array;
}

/** A part of a frame as its 51 says it; null where the message is no frame part. */
export function readFramePart(
  b: ArrayLike<number>,
): { readonly width: number; readonly height: number; readonly row: number; readonly rows: number; readonly last: boolean; readonly rgb: Uint8Array } | null {
  if (!isReply(CMD.frameReply)(b) || b[4] !== CMD.frameReply || b.length < 14) return null;
  try {
    return { width: rd14(b, 5), height: rd14(b, 7), row: rd14(b, 9), rows: b[11]!, last: b[12] === 1, rgb: unpack7(Array.from(b).slice(13, -1)) };
  } catch {
    return null;
  }
}

/** The frame a unit shows now, its parts put together; null where none came, or a nak (busy, another port, no light). */
export async function readFrame(link: Link, ms = 300): Promise<LightFrame | null> {
  const fits = isReply(CMD.frameReply);
  const parts = link.gather
    ? await link.gather(request(CMD.frame), (b) => (!fits(b) ? 'skip' : b[4] !== CMD.frameReply || b[12] === 1 ? 'done' : 'more'), ms)
    : await link.request(request(CMD.frame), fits, ms).then((b) => (b ? [b] : null));
  const read = (parts ?? []).map(readFramePart);
  if (!read.length || read.some((p) => !p)) return null;
  const { width, height } = read[0]!;
  const rgb = new Uint8Array(width * height * 3);
  for (const p of read) rgb.set(p!.rgb.subarray(0, Math.max(0, rgb.length - p!.row * width * 3)), p!.row * width * 3);
  return { width, height, rgb };
}
