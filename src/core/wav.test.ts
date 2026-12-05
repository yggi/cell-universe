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
