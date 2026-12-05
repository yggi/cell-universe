/** A WAV file's own format, read from its `fmt ` and `data` chunks: what a sample page records and a pack checks. */

export interface WavInfo {
  /** 1 for PCM, 3 for float, 0xfffe for the extensible form. */
  readonly encoding: number;
  readonly rate: number;
  readonly channels: number;
  readonly bits: number;
  readonly frames: number;
}

export function readWavInfo(bytes: Uint8Array): WavInfo | { readonly problem: string } {
  if (bytes.length < 12) return { problem: 'too short for a WAV file' };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(bytes[at]!, bytes[at + 1]!, bytes[at + 2]!, bytes[at + 3]!);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return { problem: 'not a WAV file: no RIFF … WAVE header' };
  let fmt: Omit<WavInfo, 'frames'> | undefined;
  let dataBytes: number | undefined;
  for (let at = 12; at + 8 <= bytes.length;) {
    const id = tag(at);
    const size = view.getUint32(at + 4, true);
    if (id === 'fmt ' && size >= 16) {
      fmt = { encoding: view.getUint16(at + 8, true), channels: view.getUint16(at + 10, true), rate: view.getUint32(at + 12, true), bits: view.getUint16(at + 22, true) };
    } else if (id === 'data') {
      dataBytes = Math.min(size, bytes.length - at - 8);
      break;
    }
    at += 8 + size + (size & 1);
  }
  if (!fmt) return { problem: 'no fmt chunk' };
  if (dataBytes === undefined) return { problem: 'no data chunk' };
  const frameBytes = (fmt.bits / 8) * fmt.channels;
  if (!(frameBytes > 0)) return { problem: `${fmt.channels} channels of ${fmt.bits} bits` };
  return { ...fmt, frames: Math.floor(dataBytes / frameBytes) };
}
