import { describe, expect, it } from 'vitest';
import { encodeWavFloat32 } from '../wav';
import { mixdown, panGains, sounding } from './mix';
import { trackFiles } from '../library/multitrack';

const wav = (...channels: Float32Array[]) => encodeWavFloat32(channels, 48000);
const ones = (n: number, v = 1) => new Float32Array(n).fill(v);

describe('a multitrack mixed (decision 084)', () => {
  it('pans a mono track by equal power and balances a stereo one', () => {
    const [l, r] = panGains({}, false);
    expect(l).toBeCloseTo(Math.SQRT1_2);
    expect(r).toBeCloseTo(Math.SQRT1_2);
    expect(panGains({ pan: -1 }, false)[1]).toBeCloseTo(0);
    expect(panGains({}, true)).toEqual([expect.closeTo(1), expect.closeTo(1)]);
    expect(panGains({ pan: 1, gain: -6 }, true)[1]).toBeCloseTo(10 ** (-6 / 20));
  });

  it('plays only the soloed where any is, never the muted', () => {
    expect(sounding({ tracks: [{ mute: true }, {}, {}] }, 3)).toEqual([false, true, true]);
    expect(sounding({ tracks: [{}, { solo: true }, { solo: true, mute: true }] }, 3)).toEqual([false, true, false]);
  });

  it('sums the tracks through their own recipes into two channels, as long as the longest', () => {
    const m = mixdown([{ wav: wav(ones(100)), recipe: {} }, { wav: wav(ones(50), ones(50, 0.5)), recipe: { gain: -6 } }, null], { gain: 0, tracks: [{ pan: -1 }, {}, {}] }, 48000);
    if ('problem' in m) throw new Error(m.problem);
    expect(m.channels[0].length).toBe(100);
    expect(m.channels[0][0]).toBeCloseTo(1 + 10 ** (-6 / 20));
    expect(m.channels[1][0]).toBeCloseTo(0.5 * 10 ** (-6 / 20));
    expect(m.channels[0][80]).toBeCloseTo(1);
  });
});

describe("a multitrack's files", () => {
  it("tells the L6max's tracks, stereo channels and master apart by their names, in channel order", () => {
    const { files, by } = trackFiles(['MASTER_01.wav', 'TRACK05_ST_01.wav', 'TRACK01_01.wav', 'TRACK02_01.wav', 'L6maxPRJDATA.l6maxprj']);
    expect(by).toBe('zoom-livetrak');
    expect(files.map((f) => [f.title, f.role, f.take])).toEqual([
      ['Track 1', 'track', 1],
      ['Track 2', 'track', 1],
      ['Track 5 (stereo)', 'track', 1],
      ['Master', 'master', 1],
    ]);
  });

  it("reads the L6's names and any other WAVs in the order of their names", () => {
    expect(trackFiles(['TRACK03_ST.WAV', 'MASTER.WAV', 'TRACK01.WAV']).files.map((f) => f.title)).toEqual(['Track 1', 'Track 3 (stereo)', 'Master']);
    const other = trackFiles(['vox 10.wav', 'vox 2.wav']);
    expect(other.by).toBeUndefined();
    expect(other.files.map((f) => f.title)).toEqual(['vox 2', 'vox 10']);
  });
});
