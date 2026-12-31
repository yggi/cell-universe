import { describe, expect, it } from 'vitest';
import contract from './song.vectors.json';
import { CLIP_KINDS, Conductor, notesProblems, SONG_STEP_TICKS, SONG_TICKS_PER_BEAT, songProblems, type Song } from './song';

interface Vector {
  readonly kind: string;
  readonly name: string;
  readonly song: Song;
  readonly clip: unknown;
  readonly ticks: number;
  readonly events: readonly { readonly after: number; readonly go?: number; readonly hold?: boolean; readonly ready?: boolean }[];
  readonly heard: readonly unknown[];
  readonly problems: readonly string[];
}
const vectors = contract.vectors as unknown as Vector[];

describe('a song a device plays by itself', () => {
  it('is the family’s contract, version 1', () => {
    expect([contract.contract, contract.version, contract.vectors.length]).toEqual(['song', 1, 53]);
    expect([contract.ticksPerBeat, contract.stepTicks, contract.kinds]).toEqual([SONG_TICKS_PER_BEAT, SONG_STEP_TICKS, CLIP_KINDS]);
  });

  it('is conducted as the contract says at every bar line', () => {
    for (const v of vectors.filter((x) => x.kind === 'heard')) {
      const conductor = new Conductor(v.song);
      const bar = (v.song.beats ?? 4) * SONG_TICKS_PER_BEAT;
      const heard: unknown[] = [];
      for (let tick = 0; tick < v.ticks; tick += bar) {
        for (const e of v.events.filter((x) => x.after >= tick - bar && x.after < tick)) {
          if (e.hold !== undefined) conductor.hold(e.hold);
          if (e.ready !== undefined) conductor.ready(e.ready);
          if (e.go !== undefined) conductor.go(e.go);
        }
        const line = conductor.bar();
        heard.push(line ? [tick, line.entry, line.time, line.plays, ...(Object.keys(line.set).length ? [line.set] : [])] : [tick, null]);
        if (!line) break;
      }
      expect(heard, v.name).toEqual(v.heard);
    }
  });

  it('says what is wrong with a song and a notes clip in the contract’s words', () => {
    for (const v of vectors.filter((x) => x.kind === 'song')) expect(songProblems(v.song)).toEqual(v.problems);
    for (const v of vectors.filter((x) => x.kind === 'notes')) expect(notesProblems(v.clip)).toEqual(v.problems);
  });

  it('is refused by a device without its clips’ kind', () => {
    const { song } = vectors.find((v) => v.kind === 'song' && !v.problems.length)!;
    expect(songProblems(song, ['steps'])).toEqual(['clip drone: no kind notes here', 'clip walk: no kind notes here']);
  });

  it('says which scene to make ready next, and nothing once it ends', () => {
    const conductor = new Conductor({ format: 'microcell-song', version: 1, laps: 1, scenes: { a: { bars: 1 }, b: { bars: 1 } }, order: ['a', 'b'] });
    conductor.bar();
    expect(conductor.next()).toBe(1);
    conductor.bar();
    expect(conductor.next()).toBeNull();
    conductor.go(0);
    conductor.go(7); // no such entry
    expect(conductor.next()).toBe(0);
    conductor.bar();
    conductor.bar();
    expect([conductor.bar(), conductor.bar()]).toEqual([null, null]);
  });
});
