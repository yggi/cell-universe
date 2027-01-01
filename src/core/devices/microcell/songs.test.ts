import { describe, expect, it } from 'vitest';
import { splitPlay } from '../../perform/song-split';
import { modelLink } from '../model';
import type { Song } from '../../perform/song';
import { joinSong } from '../../perform/song-join';
import {
  backOnTrack,
  cardName,
  chainKept,
  FIFTH_DRIVER,
  FIFTH_MANIFEST_TEXT,
  fifthModel,
  gmProgramFor,
  listCard,
  mostAtOnce,
  readCardFile,
  readSong,
  settingsKept,
  songChannel,
  songFiles,
  songFolder,
  songJack,
  songMoved,
  songsAmong,
  songSettings,
  songSound,
  songTracks,
  trackControls,
  trackName,
  trackNamed,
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
    expect(cells).toMatchObject({ route: 5, channel: 2, volume: 74, pan: 1, cutoff: 64, mute: 0, transpose_follow: 0, scale_lock: 0 });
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

describe('a song taken from its card (decision 223)', () => {
  const bass = { name: 'Bass', drums: false, instrument: 'Saw bass', notes: [{ at: 0, length: 1, key: 40, velocity: 90 }] };
  const split = splitPlay(
    {
      title: 'Night band',
      bar: 4,
      length: 4,
      loops: true,
      tempos: [{ at: 0, bpm: 90 }],
      parts: [
        { ...bass, controls: { ...trackControls(tracks, { on: 'cells' }, { level: 0.5, pan: -1, channel: 1 }), cutoff: 90, k2: 12 } },
        {
          name: 'Keys',
          drums: false,
          controls: trackControls(tracks, { on: 'sam', program: 4 }, { level: 0.25, pan: 0, channel: 2 }),
          notes: [{ at: 1, length: 1, key: 64, velocity: 90 }],
        },
        { name: 'Lead', drums: false, controls: trackControls(tracks, { on: 'gear', jack: 'bus-c', channel: 2 }, plain), notes: [{ at: 2, length: 1, key: 74, velocity: 90 }] },
      ],
    },
    8,
    { 'clock.swing': 50, 'sam.reverb_time': 30 },
  );
  if ('problem' in split) throw new Error(split.problem);
  const files = songFiles('Night band', split, new Map([['Saw bass', Uint8Array.of(1)]]));

  it('is a folder with its song.json, a scene kept by itself one too', () => {
    const paths = [...files.keys(), '/scenes/Verse/song.json', '/scenes/Verse/clips/bass-1.json', '/songs/half/clips/bass-1.json', '/sets/Old.json'];
    expect(songsAmong(paths).map((s) => [s.name, s.folder, s.files.length])).toEqual([
      ['Night band', '/songs/Night band', files.size],
      ['Verse', '/scenes/Verse', 2],
    ]);
  });

  it('is read as it was written, a file that is none named', () => {
    const got = readSong('/songs/Night band', files);
    if ('problem' in got) throw new Error(got.problem);
    expect(got.clips).toEqual(split.clips);
    expect(joinSong(got.song as Song, got.clips)).toMatchObject({ tracks: [{ track: 1 }, { track: 2 }, { track: 3 }], loops: true });
    const clip = [...files.keys()].find((p) => p.includes('/clips/'))!;
    expect(readSong('/songs/Night band', new Map([...files, [clip, Uint8Array.of(123)]]))).toEqual({ problem: `${clip.slice(18)} can’t be read` });
  });

  it('goes to another device as it can play it: whole to a brain, its tracks of cells to one without', () => {
    const to = (more: object) =>
      ({
        ...MANIFEST,
        controls: [],
        engines: [{ id: 'cells', label: 'Cells', bank: 1, factory: ['drumkit'] }],
        files: { folders: ['/songs'], largest: 16384 },
        ...more,
      }) as Manifest;
    const [from] = songsAmong([...files.keys()]);
    const on = (t: number) => ['', 'Saw bass', 'SAM2695', 'Bus C'][t]!;
    const moved = songMoved(from!, files, to({}), on);
    if ('problem' in moved) throw new Error(moved.problem);
    expect(moved).toMatchObject({ folder: '/songs/Night band', wants: [], left: ['T2 (SAM2695)', 'T3 (Bus C)'], tracks: 3 });
    expect([...moved.files.keys()]).toEqual([...files.keys()]);
    expect(songMoved(from!, files, MANIFEST, on)).toMatchObject({ wants: [], left: [] });

    // a scene kept by itself: a song there; what it names is its own, the device's or to be found
    const verse = {
      controls: { 't1.cutoff': 9 },
      instruments: { t1: 'kit_808', t2: 'drumkit', t4: 'Saw bass' },
      processors: { t1: [null, 'Echo'], t2: [null] },
      scenes: { a: { bars: 1, play: { t1: 'x', t2: 'x', t4: 'x' }, set: { 't1.cutoff': 1, 't1.mute': 1 } } },
    };
    const text = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
    const scene = new Map([
      ['/scenes/Verse/song.json', text(verse)],
      ['/scenes/Verse/clips/x.json', text({})],
      ['/scenes/Verse/instruments/Saw bass.celb', Uint8Array.of(1)],
    ]);
    const two = to({ cells: { ...MANIFEST.cells, wholes: { slot: 1, count: 1, parts: 2, control: 'play.whole' } } });
    const got = songMoved(songsAmong([...scene.keys()])[0]!, scene, two, on);
    if ('problem' in got) throw new Error(got.problem);
    expect([...got.files.keys()]).toEqual(['/songs/Verse/clips/x.json', '/songs/Verse/instruments/Saw bass.celb', '/songs/Verse/song.json']);
    expect(got.wants).toEqual(['kit_808']);
    expect(got.left).toEqual(['1 of its 3 tracks of cells, those with the fewest notes: 2 play at once there', 'the processors on T1', 'the sounds and the tempo its scenes set']);
  });

  it('says what each track plays on, and how loud', () => {
    expect(songSound(tracks, split.song, 1)).toEqual({ route: 'CEL', channel: 1, instrument: 'Saw bass', label: 'Saw bass', level: 0.497, pan: -1 });
    expect(songSound(tracks, split.song, 2)).toMatchObject({ route: 'SAM', label: 'SAM2695', pan: 0 });
    expect(songSound(tracks, split.song, 3)).toEqual({ route: 'EXT', jack: 'bus-c', channel: 2, label: 'Bus C', level: 1, pan: 0 });
    expect(songSound(tracks, { ...split.song, controls: { 't1.route': 99 } }, 1)).toBeUndefined();
  });

  it('keeps on its play what its notes don’t hold, and puts it back on the track', () => {
    const set = songSettings(tracks, split.song);
    expect(set).toMatchObject({ 't1.cutoff': 90, 'sam.reverb_time': 30 });
    for (const k of ['t1.mute', 't1.swing', 't1.prob_bias', 't1.resonance', 'clock.swing', 'clock.bpm']) expect(set).not.toHaveProperty([k]);
    const kept = settingsKept(set);
    expect(kept.globals).toEqual({ 'sam.reverb_time': 30 });
    expect(settingsKept({ 't1.cutoff': 'x', 't1.mute': 1 }).track(1)).toEqual({});

    // unchanged here, each track is set as the song had it
    const was = songSound(tracks, split.song, 1)!;
    const now = trackControls(tracks, { on: 'cells' }, { ...was, channel: 1 });
    const of = (n: number) => Object.fromEntries(Object.entries(split.song.controls!).flatMap(([k, v]) => (k.startsWith(`t${n}.`) ? [[k.slice(3), v]] : [])));
    expect(backOnTrack(tracks, now, kept.track(1), { ...was, own: false })).toEqual(of(1));
    // its strip moved, a knob of its instrument turned: those as they are here
    const moved = backOnTrack(tracks, trackControls(tracks, { on: 'cells' }, { level: 1, pan: 0, channel: 1 }), kept.track(1), { level: 1, pan: 0, own: false, turned: true });
    expect(moved).toMatchObject({ volume: 105, pan: 64, cutoff: 90 });
    expect(moved).not.toHaveProperty('k2');
    // on another sound now: nothing of the old one
    const sam = trackControls(tracks, { on: 'sam', program: 1 }, plain);
    expect(backOnTrack(tracks, sam, kept.track(1), { ...plain, own: false })).toEqual(sam);
    // its synth's track, stood in for here: on its out again, with no control of a sound of the device's
    expect(backOnTrack(tracks, sam, kept.track(3), { level: 1, pan: 0, own: true })).toEqual(of(3));
  });

  it('knows the processors of a track by name from the songs kept of its card', () => {
    const song = { controls: { 't4.p1': 1, 't4.p2': 70, 't4.p3': 64 }, processors: { t4: [null, 'Echo', 'Arp'] } };
    const other = { controls: { 't4.p2': 70 }, processors: { t4: [null, 'Else'] } };
    expect(chainKept([song, other], 4, { p1: 1, p2: 70, p3: 64, volume: 70 })).toEqual([null, 'Echo', 'Arp']);
    expect(chainKept([other, song], 4, { p2: 70 })).toEqual([null, 'Else']);
    // another slot now, another track, nothing kept: only its control says
    for (const [track, controls] of [
      [4, { p2: 71 }],
      [1, { p2: 70 }],
      [4, { p2: 0 }],
    ] as const)
      expect(chainKept([song, null, {}], track, controls)).toBeUndefined();

    const notes = [{ at: 0, length: 1, key: 60, velocity: 100 }];
    const sent = splitPlay(
      { title: 'x', bar: 4, length: 4, loops: true, tempos: [], parts: [{ name: 'a', drums: false, controls: { p2: 70 }, processors: [null, 'Echo'], notes }] },
      8,
    );
    if ('problem' in sent) throw new Error(sent.problem);
    expect(sent.song.processors).toEqual({ t1: [null, 'Echo'] });
    expect([...songFiles('x', sent, new Map(), new Map([['Echo', new Uint8Array([1])]])).keys()]).toContain('/songs/x/processors/Echo.celb');
  });

  it('names a part for its track and what stands in for it', () => {
    expect([trackName(4, 'kit_808', 'Drum kit'), trackName(1, 'Saw bass')]).toEqual(['T4 kit_808 (Drum kit)', 'T1 Saw bass']);
    expect(trackNamed('T4 kit_808 (Drum kit)')).toEqual({ track: 4, label: 'kit_808', standIn: 'Drum kit' });
    expect([trackNamed('T1 Saw bass'), trackNamed('Bass')]).toEqual([{ track: 1, label: 'Saw bass' }, undefined]);
  });
});
