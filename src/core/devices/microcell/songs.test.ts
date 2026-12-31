import { describe, expect, it } from 'vitest';
import { splitPlay } from '../../perform/song-split';
import { modelLink } from '../model';
import {
  cardName,
  FIFTH_DRIVER,
  FIFTH_MANIFEST_TEXT,
  fifthModel,
  gmProgramFor,
  listCard,
  mostAtOnce,
  readCardFile,
  songChannel,
  songFiles,
  songFolder,
  songJack,
  songTracks,
  trackControls,
  writeCardFile,
  type Manifest,
} from './index';

const MANIFEST = JSON.parse(FIFTH_MANIFEST_TEXT) as Manifest;
const tracks = songTracks(MANIFEST)!;
const plain = { level: 1, pan: 0, channel: 2 };

describe('a play’s parts on a brain’s tracks (decision 222)', () => {
  it('are there for a device whose card keeps songs', () => {
    expect([tracks.count, tracks.routes.get('CEL')]).toEqual([8, 5]);
    expect(songTracks({ ...MANIFEST, files: { folders: ['/sets'], largest: 1 } })).toBeUndefined();
    expect(songTracks(undefined)).toBeUndefined();
    expect(['bus-b', 'bus-c', 'bus-d', 'bus-a', 'usb-c'].map((j) => songJack(tracks, j))).toEqual([true, true, true, false, false]);
  });

  it('set every control of a track of its own sounds, so nothing of the song before is left on it', () => {
    const cells = trackControls(tracks, { on: 'cells' }, { ...plain, level: 0.5, pan: -1 });
    expect(cells).toMatchObject({ route: 5, channel: 2, volume: 53, pan: 1, cutoff: 64, mute: 0, transpose_follow: 0, scale_lock: 0 });
    // (its program is found by the instrument's name, its knobs rest where the instrument says, its steps are its clips')
    for (const k of ['program', 'bank', 'k1', 'p1', 'length', 'rate']) expect(cells).not.toHaveProperty(k);
    expect(trackControls(tracks, { on: 'sam', program: 33 }, { ...plain, level: 0.25 })).toMatchObject({ route: 0, bank: 0, program: 33, volume: 53, pan: 64 });
  });

  it('leave a synth on one of its outs the sound it has', () => {
    const gear = trackControls(tracks, { on: 'gear', jack: 'bus-c', channel: 10 }, plain);
    expect(gear).toMatchObject({ route: 2, channel: 10, transpose_follow: 0 });
    for (const k of ['volume', 'pan', 'cutoff', 'reverb', 'program', 'expression']) expect(gear).not.toHaveProperty(k);
    expect(trackControls(tracks, { on: 'gear', jack: 'bus-b', channel: 1, program: 6 }, { ...plain, level: 0.25 })).toMatchObject({ route: 1, program: 6, volume: 53 });
  });

  it('are named, numbered and counted', () => {
    expect([songChannel(3, false), songChannel(3, true)]).toEqual([3, 10]);
    expect([gmProgramFor([30, 50]), gmProgramFor([50, 70]), gmProgramFor([60, 80])]).toEqual([33, 48, 0]);
    expect(
      mostAtOnce([
        {
          notes: [
            { at: 0, length: 1 },
            { at: 1, length: 1 },
          ],
        },
        { notes: [{ at: 0.5, length: 1 }] },
      ]),
    ).toBe(2);
    expect(['Zelluläre Aktivität', '.a/b: c?', '…'].map((t) => cardName(t))).toEqual(['Zellulare Aktivitat', 'a_b_ c_', 'song']);
  });

  it('go to its card as the song’s folder, song.json last, each file one the device reads', async () => {
    const split = splitPlay(
      {
        title: 'Night: band',
        bar: 4,
        length: 8,
        loops: true,
        tempos: [{ at: 0, bpm: 90 }],
        parts: [
          { name: 'Bass', drums: false, controls: trackControls(tracks, { on: 'cells' }, plain), instrument: 'Saw bass', notes: [{ at: 0.1, length: 1, key: 40, velocity: 90 }] },
        ],
      },
      8,
    );
    if ('problem' in split) throw new Error(split.problem);
    const files = songFiles('Night: band', split, new Map([['Saw bass', Uint8Array.of(1, 2, 3)]]));
    const folder = songFolder('Night: band');
    expect([...files.keys()]).toEqual([`${folder}/instruments/Saw bass.celb`, `${folder}/clips/bass-1.json`, `${folder}/song.json`]);
    const text = JSON.stringify(MANIFEST);
    const link = modelLink(fifthModel(FIFTH_DRIVER.learn!(text)!, { manifest: text }));
    for (const [path, bytes] of files) expect(await writeCardFile(link, path, bytes), path).toBeNull();
    const there = await listCard(link, ['/songs']);
    expect(typeof there === 'string' ? there : there.files.map((f) => f.path).sort()).toEqual([...files.keys()].sort());
    const back = await readCardFile(link, `${folder}/song.json`);
    expect(JSON.parse(new TextDecoder().decode(back as Uint8Array))).toMatchObject({
      name: 'Night_ band',
      instruments: { t1: 'Saw bass' },
      controls: { 'clock.bpm': 90, 't1.route': 5 },
    });
    expect(await writeCardFile(link, `${folder}/notes.txt`, Uint8Array.of(1))).toMatch(/a song's folder keeps/);
  });
});
