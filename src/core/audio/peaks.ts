/**
 * A recording's waveform peaks, kept so its page draws before its file is read (decision 030, cell-universe#15): the
 * min and max of each block of `PEAK_BLOCK` frames of its mono mix, as 32-bit floats. A cache, never a page: kept in the
 * library's hidden `.peaks/` by the file's hash, deletable at any time, made again when missing or of another version.
 *
 * The file: `CUPK`, then version, block, rate and frames as little-endian 32-bit unsigned numbers, 4 bytes reserved
 * (24 bytes in all), then a min and a max for each block, little-endian float 32.
 */

import { decodeWav } from '../wav';

/** Frames a block: 256, so a 300 s take at 48 kHz is 56,250 blocks, 450 KB, and a screen's column holds several. */
export const PEAK_BLOCK = 256;

/** The cache's layout: a change makes every kept file be made again. */
export const PEAKS_VERSION = 1;

const HEADER = 24;

export interface Peaks {
  readonly block: number;
  readonly rate: number;
  readonly frames: number;
  /** A min and a max a block. */
  readonly minmax: Float32Array;
}

/** The peaks of a mono mix, `block` frames a block. */
export function peaksOf(mono: Float32Array, rate: number, block = PEAK_BLOCK): Peaks {
  const n = Math.ceil(mono.length / block);
  const minmax = new Float32Array(n * 2);
  for (let b = 0; b < n; b++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = b * block, end = Math.min(mono.length, i + block); i < end; i++) {
      const v = mono[i]!;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    minmax[b * 2] = lo;
    minmax[b * 2 + 1] = hi;
  }
  return { block, rate, frames: mono.length, minmax };
}

export function writePeaks(p: Peaks): Uint8Array {
  const bytes = new Uint8Array(HEADER + p.minmax.length * 4);
  const v = new DataView(bytes.buffer);
  bytes.set([0x43, 0x55, 0x50, 0x4b]); // CUPK
  v.setUint32(4, PEAKS_VERSION, true);
  v.setUint32(8, p.block, true);
  v.setUint32(12, p.rate, true);
  v.setUint32(16, p.frames, true);
  for (let i = 0; i < p.minmax.length; i++) v.setFloat32(HEADER + i * 4, p.minmax[i]!, true);
  return bytes;
}

export function readPeaks(bytes: Uint8Array): Peaks | { readonly problem: string } {
  if (bytes.length < HEADER || String.fromCharCode(...bytes.subarray(0, 4)) !== 'CUPK') return { problem: 'not a peaks file' };
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint32(4, true) !== PEAKS_VERSION) return { problem: `peaks of version ${v.getUint32(4, true)}, not ${PEAKS_VERSION}` };
  const block = v.getUint32(8, true);
  const rate = v.getUint32(12, true);
  const frames = v.getUint32(16, true);
  const n = Math.ceil(frames / block) * 2;
  if (!(block > 0 && rate > 0) || bytes.length !== HEADER + n * 4) return { problem: 'a peaks file of the wrong length' };
  const minmax = new Float32Array(n);
  for (let i = 0; i < n; i++) minmax[i] = v.getFloat32(HEADER + i * 4, true);
  return { block, rate, frames, minmax };
}

/**
 * The peaks as a take a waveform view draws: the mins and maxes in turn, two samples a block, at the rate that keeps
 * the take's duration, so a column as wide as a block or wider draws the take's own envelope. With `least`, each pair
 * is repeated until there are at least that many samples, so a short take in a wide view still has a pair a column and
 * draws as an envelope rather than as dots.
 */
export function peaksTake(p: Peaks, least = 0): { readonly channels: readonly Float32Array[]; readonly sampleRate: number } {
  const pairs = p.minmax.length / 2;
  const r = pairs ? Math.max(1, Math.ceil(least / p.minmax.length)) : 1;
  if (r === 1) return { channels: [p.minmax], sampleRate: (p.rate * 2) / p.block };
  const out = new Float32Array(p.minmax.length * r);
  for (let b = 0; b < pairs; b++) for (let k = 0; k < r; k++) ((out[(b * r + k) * 2] = p.minmax[b * 2]!), (out[(b * r + k) * 2 + 1] = p.minmax[b * 2 + 1]!));
  return { channels: [out], sampleRate: (p.rate * 2 * r) / p.block };
}

/** Where a recording's peaks are kept, by its file's hash (`sha256:…`). */
export const peaksPath = (hash: string): string => `.peaks/${hash.replace(/^sha256:/, '')}.peaks`;

/** A WAV file's peaks, of the mean of its channels as the editor draws it. */
export function peaksOfWav(wav: Uint8Array): Peaks | { readonly problem: string } {
  const d = decodeWav(wav);
  if ('problem' in d) return d;
  if (!d.channels.length) return { problem: 'no channels' };
  let mono = d.channels[0]!;
  if (d.channels.length > 1) {
    mono = new Float32Array(mono.length);
    for (const c of d.channels) for (let i = 0; i < mono.length; i++) mono[i]! += c[i]! / d.channels.length;
  }
  return peaksOf(mono, d.rate);
}

/**
 * Kept peaks as a waveform view's own blocks (cell-ui's `TakePeaks`), so it draws the decoded take without a pass over
 * it (#27); undefined when they were kept for another take: another length, rate or block.
 */
export function takePeaks(p: Peaks | undefined, frames: number, rate: number): { readonly block: number; readonly min: Float32Array; readonly max: Float32Array } | undefined {
  if (!p || p.frames !== frames || p.rate !== rate || p.minmax.length !== Math.ceil(frames / p.block) * 2) return undefined;
  const n = p.minmax.length / 2;
  const min = new Float32Array(n);
  const max = new Float32Array(n);
  for (let b = 0; b < n; b++) ((min[b] = p.minmax[b * 2]!), (max[b] = p.minmax[b * 2 + 1]!));
  return { block: p.block, min, max };
}
