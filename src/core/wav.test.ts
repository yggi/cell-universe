import { describe, expect, it } from 'vitest';
import { decodeWav, encodeWav24, encodeWavFloat32, readWavInfo, wavHeader, wavSamples } from './wav';

const stereo = [Float32Array.of(0, 0.5, -1, 0.25, 1e-7), Float32Array.of(1, -0.5, 0.123456789, -0.999, 0)];

describe('float and 24-bit WAV', () => {
  it('writes 32-bit float that reads back bit for bit, every channel', () => {
    const bytes = encodeWavFloat32(stereo, 96000);
    expect(readWavInfo(bytes)).toEqual({ encoding: 3, rate: 96000, channels: 2, bits: 32, frames: 5 });
    const back = decodeWav(bytes);
    if ('problem' in back) throw new Error(back.problem);
    expect(back.channels).toEqual(stereo);
  });

  it('writes 24-bit PCM within half a step, and holds and counts what is past ±1', () => {
    const { bytes, clipped } = encodeWav24([Float32Array.of(0, 0.5, -1, 1, 1.5, -2)], 48000);
    expect(readWavInfo(bytes)).toMatchObject({ encoding: 1, bits: 24, channels: 1, frames: 6 });
    expect(clipped).toBe(3); // 1 is one step past the largest, 8 388 607 / 8 388 608
    const back = decodeWav(bytes);
    if ('problem' in back) throw new Error(back.problem);
    [0, 0.5, -1, 1, 1, -1].forEach((v, i) => expect(Math.abs(back.channels[0]![i]! - v)).toBeLessThanOrEqual(1 / 8388608));
  });

  it('makes a file from a header and samples written apart, as a recorder writes it', () => {
    const { bytes } = wavSamples('float32', stereo);
    const whole = new Uint8Array([...wavHeader('float32', 2, 96000, 5), ...bytes]);
    expect(whole).toEqual(encodeWavFloat32(stereo, 96000));
  });
});

describe('reading a WAV as a typed array', () => {
  // The reference: a sample at a time through a DataView, as the general reader reads every other format.
  const slow = (bytes: Uint8Array, float: boolean, k: number) => {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const step = float ? 4 : 2;
    const frames = (bytes.length - 44) / step / k;
    return Array.from({ length: k }, (_, c) =>
      Float32Array.from({ length: frames }, (_, f) => (float ? v.getFloat32(44 + (f * k + c) * step, true) : v.getInt16(44 + (f * k + c) * step, true) / 32768)),
    );
  };
  const signal = (k: number) => Array.from({ length: k }, (_, c) => Float32Array.from({ length: 1001 }, (_, i) => Math.sin(i * 0.37 + c) * 0.9));

  it('reads float 32 and PCM 16, mono and stereo, as a sample at a time reads them, aligned or not', () => {
    for (const k of [1, 2])
      for (const float of [true, false]) {
        const file = float ? encodeWavFloat32(signal(k), 48000) : encodeWav16Channels(signal(k));
        // the same file one byte into a larger buffer, so its data starts off its alignment
        const shifted = new Uint8Array(file.length + 1);
        shifted.set(file, 1);
        for (const bytes of [file, shifted.subarray(1)]) {
          const d = decodeWav(bytes);
          if ('problem' in d) throw new Error(d.problem);
          expect(d.channels).toEqual(slow(bytes, float, k));
        }
      }
  });

  it('reads a mono float file as a view of its bytes, aligned, and a copy of them, not', () => {
    const file = encodeWavFloat32(signal(1), 48000);
    const d = decodeWav(file);
    if ('problem' in d) throw new Error(d.problem);
    expect(d.channels[0]!.buffer).toBe(file.buffer);
    const shifted = new Uint8Array(file.length + 1);
    shifted.set(file, 1);
    const s = decodeWav(shifted.subarray(1));
    if ('problem' in s) throw new Error(s.problem);
    expect(s.channels[0]!.buffer).not.toBe(shifted.buffer);
  });
});

/** A 16-bit PCM file of `k` channels, written here so the test needs no writer it checks. */
function encodeWav16Channels(channels: Float32Array[]): Uint8Array {
  const k = channels.length;
  const n = channels[0]!.length;
  const b = new Uint8Array(44 + n * k * 2);
  const v = new DataView(b.buffer);
  const tag = (at: number, s: string) => [...s].forEach((ch, i) => (b[at + i] = ch.charCodeAt(0)));
  tag(0, 'RIFF');
  v.setUint32(4, 36 + n * k * 2, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, k, true);
  v.setUint32(24, 48000, true);
  v.setUint32(28, 48000 * k * 2, true);
  v.setUint16(32, k * 2, true);
  v.setUint16(34, 16, true);
  tag(36, 'data');
  v.setUint32(40, n * k * 2, true);
  for (let f = 0; f < n; f++) for (let c = 0; c < k; c++) v.setInt16(44 + (f * k + c) * 2, Math.round(channels[c]![f]! * 32767), true);
  return b;
}
