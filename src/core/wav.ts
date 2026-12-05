/** A WAV file's own format, read from its `fmt ` and `data` chunks: what a sample page records and a pack checks. */

export interface WavInfo {
  /** 1 for PCM, 3 for float; the extensible form (0xfffe) reports its subformat's code. */
  readonly encoding: number;
  readonly rate: number;
  readonly channels: number;
  readonly bits: number;
  readonly frames: number;
}

/** A WAV file's format and where its samples are: `dataAt` bytes from the start, `frames` of them. */
export interface WavLayout extends WavInfo {
  readonly dataAt: number;
  /** Whether the `fmt ` chunk was the extensible form. */
  readonly extensible: boolean;
}

export function readWavLayout(bytes: Uint8Array): WavLayout | { readonly problem: string } {
  if (bytes.length < 12) return { problem: 'too short for a WAV file' };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(bytes[at]!, bytes[at + 1]!, bytes[at + 2]!, bytes[at + 3]!);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return { problem: 'not a WAV file: no RIFF … WAVE header' };
  let fmt: (Omit<WavInfo, 'frames'> & { extensible: boolean }) | undefined;
  let data: { at: number; size: number } | undefined;
  for (let at = 12; at + 8 <= bytes.length;) {
    const id = tag(at);
    const size = view.getUint32(at + 4, true);
    if (id === 'fmt ' && size >= 16) {
      const code = view.getUint16(at + 8, true);
      const extensible = code === 0xfffe && size >= 40;
      fmt = {
        encoding: extensible ? view.getUint16(at + 8 + 24, true) : code,
        channels: view.getUint16(at + 10, true),
        rate: view.getUint32(at + 12, true),
        bits: view.getUint16(at + 22, true),
        extensible,
      };
    } else if (id === 'data') {
      data = { at: at + 8, size: Math.min(size, bytes.length - at - 8) };
      break;
    }
    at += 8 + size + (size & 1);
  }
  if (!fmt) return { problem: 'no fmt chunk' };
  if (data === undefined) return { problem: 'no data chunk' };
  const frameBytes = (fmt.bits / 8) * fmt.channels;
  if (!(frameBytes > 0) || fmt.bits % 8 !== 0) return { problem: `${fmt.channels} channels of ${fmt.bits} bits` };
  return { ...fmt, frames: Math.floor(data.size / frameBytes), dataAt: data.at };
}

export function readWavInfo(bytes: Uint8Array): WavInfo | { readonly problem: string } {
  const l = readWavLayout(bytes);
  if ('problem' in l) return l;
  return { encoding: l.encoding, rate: l.rate, channels: l.channels, bits: l.bits, frames: l.frames };
}

/** A WAV file's samples as numbers from -1 to 1, one array per channel: PCM of 8, 16, 24 or 32 bits, or float of 32 or 64. */
export function decodeWav(bytes: Uint8Array): { readonly rate: number; readonly channels: readonly Float32Array[] } | { readonly problem: string } {
  const l = readWavLayout(bytes);
  if ('problem' in l) return l;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const step = l.bits / 8;
  let read: (at: number) => number;
  if (l.encoding === 1 && l.bits === 8) read = (at) => (bytes[at]! - 128) / 128;
  else if (l.encoding === 1 && l.bits === 16) read = (at) => view.getInt16(at, true) / 32768;
  else if (l.encoding === 1 && l.bits === 24) read = (at) => (((bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16)) << 8) >> 8) / 8388608;
  else if (l.encoding === 1 && l.bits === 32) read = (at) => view.getInt32(at, true) / 2147483648;
  else if (l.encoding === 3 && l.bits === 32) read = (at) => view.getFloat32(at, true);
  else if (l.encoding === 3 && l.bits === 64) read = (at) => view.getFloat64(at, true);
  else return { problem: `encoding ${l.encoding} of ${l.bits} bits: this reads PCM of 8, 16, 24 or 32 bits and float of 32 or 64` };
  const channels = Array.from({ length: l.channels }, () => new Float32Array(l.frames));
  for (let f = 0, at = l.dataAt; f < l.frames; f++) for (let c = 0; c < l.channels; c++, at += step) channels[c]![f] = read(at);
  return { rate: l.rate, channels };
}

/**
 * A mono 16-bit PCM WAV file of samples from -1 to 1: each rounded to the nearest of 65,536 steps (x × 32,768), no dither,
 * so the same samples always make the same bytes; a sample past the range is held at its end and counted as clipped.
 */
export function encodeWav16(samples: Float32Array | readonly number[], rate: number): { readonly bytes: Uint8Array; readonly clipped: number } {
  const n = samples.length;
  const bytes = new Uint8Array(44 + n * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (at: number, s: string) => [...s].forEach((ch, i) => (bytes[at + i] = ch.charCodeAt(0)));
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + n * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, n * 2, true);
  let clipped = 0;
  for (let i = 0; i < n; i++) {
    let v = Math.round(samples[i]! * 32768);
    if (v > 32767 || v < -32768) {
      clipped++;
      v = v > 0 ? 32767 : -32768;
    }
    view.setInt16(44 + i * 2, v, true);
  }
  return { bytes, clipped };
}
