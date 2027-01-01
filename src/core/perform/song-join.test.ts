import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { codeShifts, compileSource, pieceMidi, plan, writeMidi } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { notesOf } from '@yggi/cells/midi';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { sectionsIn } from '../cells/sections';
import { pieceText } from '../seed/pieces';
import { joinSong, type JoinedSong } from './song-join';
import type { Song } from './song';
import { songNotes, splitPlay, type SplitSong } from './song-split';
import { notesOfPart, scorePartsOf } from '../midi/parts';
import { readMidi, secondsAt } from '../midi/smf';

const resolve = resolverOf(EMPTY_LAYER);
const join = (song: Song, clips: Readonly<Record<string, unknown>>): JoinedSong => {
  const r = joinSong(song, clips);
  if ('problem' in r) throw new Error(r.problem);
  return r;
};
/** What a text plays, as [voice, start, length, key, velocity] in seconds. */
function played(text: string, seconds: number) {
  const r = compileSource(text, undefined, { resolve });
  expect(r.diagnostics.map((d) => `${d.span?.line}: ${d.message}\n${text}`)).toEqual([]);
  return notesOf(plan(r, codeShifts(r), r.off), { to: seconds - 1e-6 }).map((n) => [n.voice, n.at, n.end - n.at, n.note, n.velocity] as const);
}
const song = (more: Partial<Song>): Song => ({ format: 'microcell-song', version: 1, controls: { 'clock.bpm': 120 }, scenes: {}, order: [], ...more });
const steps = (list: readonly object[], more: object = {}) => ({
  format: 'microcell-pattern',
  version: 1,
  name: 'x',
  drums: false,
  length: 16,
  rate: 2,
  steps: list.map((s) => ({ on: true, ...s })),
  ...more,
});

/** A piece of cells split into a song as it is sent. */
function split(key: string): SplitSong & { readonly bpm: number } {
  const text = pieceText(key);
  const r = compileSource(text, undefined, { resolve });
  const file = readMidi(writeMidi(pieceMidi(r, codeShifts(r), r.off, key).smf));
  if ('problem' in file) throw new Error(file.problem);
  const q = (t: number) => t / file.ppq;
  const tempos = (file.tempos.length ? file.tempos : [{ tick: 0, micros: 500000 }]).map((t) => ({ at: q(t.tick), bpm: 6e7 / t.micros }));
  const quarterAt = (s: number) => {
    const last = file.tempos.filter((t) => secondsAt(file, t.tick) <= s + 1e-9).at(-1)!;
    return (last.tick + ((s - secondsAt(file, last.tick)) * 1e6 * file.ppq) / last.micros) / file.ppq;
  };
  const meter = file.meters[0] ?? { numerator: 4, denominator: 4 };
  const got = splitPlay(
    {
      title: key,
      bar: (meter.numerator * 4) / meter.denominator,
      length: q(file.end),
      loops: false,
      tempos,
      sections: sectionsIn(text, { resolve }).map((s) => ({ at: quarterAt(s.at), label: s.label })),
      parts: scorePartsOf(file).map((p) => ({
        name: p.label,
        drums: p.drums,
        controls: { route: 0, channel: p.drums ? 10 : 1 },
        notes: notesOfPart(file.notes, p).map((n) => ({ at: q(n.tick), length: q(n.ticks), key: n.key, velocity: n.velocity })),
      })),
    },
    8,
  );
  if ('problem' in got) throw new Error(got.problem);
  return { ...got, bpm: got.song.controls!['clock.bpm']! };
}

describe('a song joined into a score of cells (decision 223)', () => {
  it.each(['pop', 'korobeiniki', 'brothers', 'onemore', 'zell'])('%s, split and joined again, plays each note of the song', (key) => {
    const s = split(key);
    const j = join(s.song, s.clips);
    expect(j.left).toEqual([]);
    const want = Object.values(songNotes(s))
      .flat()
      .map(([at, lasts, k, v]) => [at, lasts, k, v] as const)
      .sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[3] - b[3] || a[1] - b[1]);
    const tick = 60 / s.bpm / 24;
    const got = played(j.text, j.seconds)
      .map(([, at, long, k, v]) => [at / tick, long / tick, k, v] as const)
      .sort((a, b) => Math.round(a[0] * 10) - Math.round(b[0] * 10) || a[2] - b[2] || a[3] - b[3] || a[1] - b[1]);
    expect(got.length).toBe(want.length);
    const off = want.filter((w, i) => Math.abs(w[0] - got[i]![0]) > 0.1 || w[2] !== got[i]![2] || Math.abs(w[3] - got[i]![3]) > 1 || Math.abs(w[1] - got[i]![1]) > 0.55);
    expect(off.slice(0, 5)).toEqual([]);
  });

  it('a song made on fifth plays what fifth plays of it: swing, ratchets, ties, Euclid lanes, clips that go on and run free, a muted track', () => {
    const { song, clips, heard } = JSON.parse(readFileSync('fixtures/microcell/song-heard.json', 'utf8')) as { song: Song; clips: Record<string, unknown>; heard: number[][] };
    const j = join(song, clips);
    expect(j.left).toEqual([]);
    // (each scene at its tempo: a second is so many ticks of the bar it is in)
    const bars = song.order
      .flatMap((e) => (typeof e === 'string' ? [e] : [e[0], e[0]]))
      .flatMap((s) => Array.from({ length: song.scenes[s]!.bars }, () => song.scenes[s]!.set?.['clock.bpm'] ?? 120));
    const tickAt = (s: number) => {
      let from = 0;
      for (const [b, bpm] of bars.entries()) {
        const long = 240 / bpm;
        if (s < from + long - 1e-4) return { tick: b * 96 + ((s - from) / long) * 96, each: long / 96 };
        from += long;
      }
      return { tick: bars.length * 96, each: 1 };
    };
    const got = played(j.text, j.seconds)
      .map(([voice, at, long, k, v]) => {
        const { tick, each } = tickAt(at);
        return [Math.round(tick), voice === 't1' ? 1 : voice === 't2' ? 2 : 10, k, v, long / each] as [number, number, number, number, number];
      })
      .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
    const start = (n: readonly number[]) => n.slice(0, 4).join(' ');
    expect(got.map(start)).toEqual(heard.map(start));
    // (fifth lets a key go where it is struck again; cells sounds both, as its MIDI out sends them)
    const lasts = got.map((g, i) => Math.min(g[4], ...got.filter((x, k) => k > i && x[1] === g[1] && x[2] === g[2]).map((x) => x[0] - g[0])));
    expect(got.filter((_, i) => Math.abs(lasts[i]! - heard[i]![4]!) > 1.01)).toEqual([]);
  });

  it('writes what it is: a section a clip, the order by the scenes’ names, chance and one of several in cells’ own words', () => {
    const s = song({
      clips: { 'bass-1': { kind: 'steps' }, beat: { kind: 'steps', restart: 'free' }, clap: { kind: 'steps' } },
      scenes: {
        intro: { bars: 2, play: { t1: 'bass-1' } },
        verse: { bars: 4, play: { t1: 'bass-1', t3: 'beat', t4: 'clap' }, set: { 'clock.bpm': 90, 't1.cutoff': 20 } },
        rest: { bars: 2 },
      },
      order: ['intro', ['verse', 2], 'rest'],
      controls: { 'clock.bpm': 120, 't1.cutoff': 64, 't3.channel': 10, 't4.channel': 10, 't1.p1': 65 },
    });
    const clips = {
      'bass-1': steps(
        [
          { i: 0, notes: [[36, 127]], gate: 50 },
          { i: 8, notes: [[36, 127]], gate: 50, prob: 40 },
        ],
        { lanes: [{ i: 0, steps: 16, pulses: 4, rate: 5, arp: 4, notes: [48, 55], vel: 107, mutate: 3 }] },
      ),
      beat: steps([
        { i: 0, notes: [[36, 127]] },
        { i: 8, notes: [[38, 90]], ratchet: 2, cutoff: 3 },
      ]),
      clap: steps([{ i: 4, notes: [[39, 127], [3, 100]] }]), // prettier-ignore
    };
    const j = join(s, clips);
    expect(j.text).toBe(`&bar meter("4/4") step=&tempo
&tempo step=40..240bpm * &pace
&pace hold step=1m/2 .4 .25@4 .4

&sections step=4n &bass1Bar &beatBar &clapBar
&bass1Bar restart=restart
&beatBar restart=free
&clapBar restart=restart
&song over=&sections step=1m/2 label="intro · verse · verse · verse · verse · rest" [0] [0,1,2]@2 [0,1,2]@2 ~

&bass1 step=&bass1Bar legato=.13 -24 ~ -24?.6 ~
&bass1b step=&bass1Bar legato=.13 [-12|-5] [-12|-5] [-12|-5] [-12|-5]
&bass1bLevel step=&bass1Bar map=amp 1 .7098@3
&beat step=&beatBar*4 legato=.67 &bd ~@7 [&sd:0:.5022 &sd:0:.5022] ~@7
&clap step=&clapBar legato=.17 ~ &t4cp ~@2

&t1 loop=C4 from ensemble_bass
&bd, &sd from gm_kit
&t4cp=cp from gm_kit

&out map=sample [&bass1 * &t1, &bass1b * &t1 * &bass1bLevel, &beat, &clap]`);
    expect(j.left).toEqual([
      'what its scenes set besides the tempo (t1.cutoff)',
      'the processors on T1',
      'Euclid lanes’ drift',
      'sound set step by step',
      'drums outside General MIDI’s',
    ]);
    expect(j.tracks.map((t) => [t.track, t.drums, t.voices])).toEqual([[1, false, ['t1']], [3, true, ['bd', 'sd']], [4, true, ['t4cp']]]); // prettier-ignore
    expect([j.loops, j.seconds]).toEqual([true, 4 + (8 * 4 * 60) / 90 + 4]);
    expect(played(j.text, 4).every((n) => n[3] === 36 || n[3] === 48 || n[3] === 55)).toBe(true);
  });

  it.each([
    ['restart', 0],
    ['resume', 16],
    ['free', 48],
  ] as const)('a clip keeps each note’s velocity in one line, its levels going as it does when it comes on again: %s', (restart, from) => {
    // (20 steps, each of a velocity of its own, on for 16, off for 32 and on again)
    const velocity = (i: number) => 20 + (i % 20) * 4;
    const s = song({
      clips: { a: { kind: 'steps', restart }, b: { kind: 'steps' } },
      scenes: { on: { bars: 1, play: { t1: 'a' } }, off: { bars: 2, play: { t2: 'b' } } },
      order: ['on', 'off', 'on'],
    });
    const long = Array.from({ length: 20 }, (_, i) => ({ i, notes: [[36, velocity(i)]], gate: 50 }));
    const j = join(s, { a: steps(long, { length: 20 }), b: steps([{ i: 0, notes: [[60, 100]] }]) });
    expect(j.left).toEqual([]);
    const got = played(j.text, j.seconds).filter((n) => n[0] === 't1');
    expect(new Set(got.map((n) => n[3]))).toEqual(new Set([36]));
    expect(got.map((n) => n[4])).toEqual([0, from].flatMap((top) => Array.from({ length: 16 }, (_, i) => velocity(top + i))));
  });

  it('says why a song is none', () => {
    const s = song({ clips: { a: { kind: 'steps' } }, scenes: { a: { bars: 1, play: { t1: 'a' } } }, order: ['a'] });
    expect(joinSong(s, {})).toEqual({ problem: 'its clip a is missing' });
    expect(joinSong(s, { a: steps([]) })).toEqual({ problem: 'it has no notes yet' });
    expect(joinSong({ ...s, order: [] }, {})).toEqual({ problem: 'order is 1 to 256 entries' });
  });
});
