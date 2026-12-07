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

/** Whether this host stores numbers little-endian, as a WAV file does: then its samples can be read as a typed array. */
const LITTLE = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

/**
 * Float 32 and PCM 16, the two formats a take and a device's sample are, read as a typed array over the data (copied
 * first when it does not start on its own alignment) rather than a sample at a time: a 300 s take in a tenth of the
 * time (yggi/cell-universe#15). A mono float file's channel is a view of the file's own bytes, not a copy, so a 300 s
 * take decodes at once (#27): it changes if they do, and nothing here writes into either. Undefined for any other
 * format, or a big-endian host, which the general reader takes.
 */
function typed(bytes: Uint8Array, l: { encoding: number; bits: number; channels: number; frames: number; dataAt: number }): Float32Array[] | undefined {
  const float = l.encoding === 3 && l.bits === 32;
  if (!LITTLE || !(float || (l.encoding === 1 && l.bits === 16))) return undefined;
  const size = (l.frames * l.channels * l.bits) / 8;
  const at = bytes.byteOffset + l.dataAt;
  const aligned = at % (l.bits / 8) === 0 ? bytes.buffer : bytes.slice(l.dataAt, l.dataAt + size).buffer;
  const offset = aligned === bytes.buffer ? at : 0;
  const n = l.frames * l.channels;
  const k = l.channels;
  if (float) {
    const data = new Float32Array(aligned, offset, n);
    if (k === 1) return [data];
    const channels = Array.from({ length: k }, () => new Float32Array(l.frames));
    for (let c = 0; c < k; c++) {
      const out = channels[c]!;
      for (let f = 0, i = c; f < l.frames; f++, i += k) out[f] = data[i]!;
    }
    return channels;
  }
  const data = new Int16Array(aligned, offset, n);
  const channels = Array.from({ length: k }, () => new Float32Array(l.frames));
  for (let c = 0; c < k; c++) {
    const out = channels[c]!;
    for (let f = 0, i = c; f < l.frames; f++, i += k) out[f] = data[i]! / 32768;
  }
  return channels;
}

/** A WAV file's samples as numbers from -1 to 1, one array per channel: PCM of 8, 16, 24 or 32 bits, or float of 32 or 64; a mono float file's may be a view of `bytes`. */
export function decodeWav(bytes: Uint8Array): { readonly rate: number; readonly channels: readonly Float32Array[] } | { readonly problem: string } {
  const l = readWavLayout(bytes);
  if ('problem' in l) return l;
  const fast = typed(bytes, l);
  if (fast) return { rate: l.rate, channels: fast };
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

/** A 16-bit PCM WAV file of every channel, interleaved, each sample rounded as `encodeWav16` rounds it (decision 086). */
export function encodeWav16Channels(channels: readonly Float32Array[], rate: number): { readonly bytes: Uint8Array; readonly clipped: number } {
  if (channels.length === 1) return encodeWav16(channels[0]!, rate);
  const n = channels[0]?.length ?? 0;
  const c = channels.length;
  const inter = new Float32Array(n * c);
  for (let f = 0; f < n; f++) for (let k = 0; k < c; k++) inter[f * c + k] = channels[k]![f]!;
  const { bytes, clipped } = encodeWav16(inter, rate);
  const view = new DataView(bytes.buffer);
  view.setUint16(22, c, true);
  view.setUint32(28, rate * 2 * c, true);
  view.setUint16(32, 2 * c, true);
  return { bytes, clipped };
}

/** How a WAV file's samples are written: 32-bit float (the default for a take, decision 024) or 24-bit PCM. */
export type WavFormat = 'float32' | 'pcm24';

/**
 * The 44 bytes before a WAV file's samples, for `frames` frames of `channels` at `rate`: what a recorder writes first
 * and writes again, with the count, once the take ends.
 */
export function wavHeader(format: WavFormat, channels: number, rate: number, frames: number): Uint8Array {
  const bits = format === 'float32' ? 32 : 24;
  const block = (bits / 8) * channels;
  const size = frames * block;
  const bytes = new Uint8Array(44);
  const view = new DataView(bytes.buffer);
  const ascii = (at: number, s: string) => [...s].forEach((ch, i) => (bytes[at + i] = ch.charCodeAt(0)));
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format === 'float32' ? 3 : 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * block, true);
  view.setUint16(32, block, true);
  view.setUint16(34, bits, true);
  ascii(36, 'data');
  view.setUint32(40, size, true);
  return bytes;
}

/** Frames of every channel, interleaved, as a WAV file's sample bytes; a 24-bit sample past ±1 is held at its end and counted. */
export function wavSamples(format: WavFormat, channels: readonly Float32Array[]): { readonly bytes: Uint8Array; readonly clipped: number } {
  const n = channels[0]?.length ?? 0;
  const c = channels.length;
  const step = format === 'float32' ? 4 : 3;
  const bytes = new Uint8Array(n * c * step);
  const view = new DataView(bytes.buffer);
  let clipped = 0;
  for (let f = 0, at = 0; f < n; f++)
    for (let ch = 0; ch < c; ch++, at += step) {
      const v = channels[ch]![f]!;
      if (format === 'float32') view.setFloat32(at, v, true);
      else {
        let s = Math.round(v * 8388608);
        if (s > 8388607 || s < -8388608) ((clipped += 1), (s = s > 0 ? 8388607 : -8388608));
        bytes[at] = s & 0xff;
        bytes[at + 1] = (s >> 8) & 0xff;
        bytes[at + 2] = (s >> 16) & 0xff;
      }
    }
  return { bytes, clipped };
}

/** A WAV file of 32-bit float samples, every channel: a take as it was heard, nothing rounded or held. */
export function encodeWavFloat32(channels: readonly Float32Array[], rate: number): Uint8Array {
  const { bytes } = wavSamples('float32', channels);
  return concat(wavHeader('float32', channels.length, rate, channels[0]?.length ?? 0), bytes);
}

/** A WAV file of 24-bit PCM samples, every channel, rounded to the nearest step with no dither. */
export function encodeWav24(channels: readonly Float32Array[], rate: number): { readonly bytes: Uint8Array; readonly clipped: number } {
  const s = wavSamples('pcm24', channels);
  return { bytes: concat(wavHeader('pcm24', channels.length, rate, channels[0]?.length ?? 0), s.bytes), clipped: s.clipped };
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}

/**
 * The mono mix of channels, frames `start` to `start + n`: each channel's sample over their count, summed in channel
 * order (a rendition's bytes rest on that order). A single channel is its own mix, given back without a copy.
 */
export function monoOf(channels: readonly Float32Array[], start = 0, n = (channels[0]?.length ?? 0) - start): Float32Array {
  if (channels.length === 1) return channels[0]!.subarray(start, start + n);
  const mono = new Float32Array(n);
  for (const c of channels) for (let i = 0; i < n; i++) mono[i]! += c[start + i]! / channels.length;
  return mono;
}
