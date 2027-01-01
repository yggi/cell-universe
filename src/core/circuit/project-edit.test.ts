// A Circuit Tracks project's patterns and scenes taken and put (decision 225), on a project saved by a device:
// `1scene3to5.ncs` of namirsab/circuit-tracks-tools `example-projects-ncs` @ f064cee (MIT), its one scene every track's
// patterns 3 to 6.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readMidi, writeMidi } from '../midi/smf';
import { emptyPattern, patternBlock, patternLoop, patternsOf, projectTempo, putPattern, putScene, readScenes, scenesMidi, songOf } from './project-edit';
import { PROJECT_BYTES } from './pack';
import { patternAt, readPatterns, type Pattern } from './project';

const PROJECT = new Uint8Array(gunzipSync(readFileSync(join(import.meta.dirname, '../../../fixtures/circuit/scene-3-to-6.ncs.gz'))));
const patterns = (ncs: Uint8Array): readonly Pattern[] => {
  const all = readPatterns(ncs);
  if ('problem' in all) throw new Error(all.problem);
  return all;
};
const midi = (m: Parameters<typeof writeMidi>[0]) => {
  const read = readMidi(writeMidi(m));
  if ('problem' in read) throw new Error(read.problem);
  return read;
};
/** A score of notes, each a key at a step of a sixteenth, as long as given. */
const score = (notes: readonly [step: number, key: number, steps?: number, channel?: number][], steps: number) =>
  midi({ ppq: 480, notes: notes.map(([s, key, long = 1, channel = 0]) => ({ channel, key, velocity: 100, tick: s * 120, ticks: long * 120 })), end: steps * 120 });
const made = (x: ReturnType<typeof patternsOf>) => {
  if ('problem' in x) throw new Error(x.problem);
  return x;
};
const put = (x: ReturnType<typeof putScene>) => {
  if ('problem' in x) throw new Error(x.problem);
  return x;
};

describe('a project’s parts', () => {
  it('an empty pattern is the one the device makes', () => {
    expect(PROJECT).toHaveLength(PROJECT_BYTES);
    for (let track = 0; track < 8; track++) expect([...patternBlock(PROJECT, track, 7)], `track ${track}`).toEqual([...emptyPattern(track)]);
  });

  it('reads the scene the device saved: every track’s patterns 3 to 6', () => {
    const scenes = readScenes(PROJECT);
    expect(scenes).toHaveLength(16);
    expect(scenes.filter((s) => s.used).map((s) => s.index)).toEqual([0]);
    expect(scenes[0]!.chains).toEqual(Array.from({ length: 8 }, () => ({ first: 2, last: 5 })));
    expect(songOf(PROJECT)).toEqual({ first: 0, last: 0 });
    expect(projectTempo(PROJECT)).toBe(120);
  });

  it('puts a pattern in the place of another and leaves every other byte, its project’s own settings bytes too', () => {
    const source = made(patternsOf(score([[0, 60]], 16), 0)).blocks[0]!;
    source.fill(0xaa, 0x380 + 8, 0x380 + 40);
    const out = putPattern(PROJECT, 1, 3, source);
    const at = patternAt(1, 3);
    const moved = [...out].flatMap((x, i) => (x === PROJECT[i] ? [] : [i - at]));
    expect(moved.every((i) => i >= 0 && i < 0x380)).toBe(true);
    expect(patterns(out)[8 + 3]!.notes).toEqual([{ step: 0, key: 60, velocity: 100, micro: 0, gate: 6 }]);
    expect(() => putPattern(PROJECT, 4, 0, source)).toThrow('Drum 1 takes another kind');
  });
});

describe('a score as patterns', () => {
  it('comes back as it was: a pattern saved as a score and put again has the same notes', () => {
    const notes = score(
      [
        [0, 60, 2],
        [0, 64, 2],
        [5, 67],
        [31, 72],
      ],
      32,
    );
    const { blocks, left } = made(patternsOf(notes, 0));
    expect(left).toEqual([]);
    const ncs = putPattern(PROJECT, 0, 0, blocks[0]!);
    const p = patterns(ncs)[0]!;
    expect([p.first, p.last, p.rate]).toEqual([0, 31, 3]);
    const again = made(patternsOf(midi(patternLoop(ncs, p)), 0));
    expect([...again.blocks[0]!]).toEqual([...blocks[0]!]);
  });

  it('goes on in the next patterns past 32 steps, and says what has no room', () => {
    const notes = score([[0, 60], [33, 62], [70, 64], [40, 65, 20], ...Array.from({ length: 7 }, (_, i): [number, number] => [50, 70 + i])], 72);
    const two = made(patternsOf(notes, 2, 2));
    expect(two.blocks).toHaveLength(2);
    expect(two.left).toEqual(['1 note past its 64 steps', '1 note more than a step holds', '1 note cut to 16 steps']);
    expect(made(patternsOf(notes, 2)).blocks.map((b) => b[0x380]! + 1)).toEqual([32, 32, 8]);
    expect(patternsOf(score([], 16), 0)).toEqual({ problem: 'it has no notes' });
  });

  it('puts a drum’s own hits on its track, on their sixths of a step, and any score’s where it has none of them', () => {
    const kit = score(
      [
        [0, 60, 1, 9],
        [4, 62, 1, 9],
        [2, 48, 1, 0],
      ],
      16,
    );
    const hits = (track: number, m = kit) => patterns(putPattern(PROJECT, track, 0, made(patternsOf(m, track)).blocks[0]!))[8 * track]!.notes.map((n) => [n.step, n.micro]);
    expect(hits(4)).toEqual([[0, 0]]);
    expect(hits(5)).toEqual([[4, 0]]);
    const loose = midi({ ppq: 480, notes: [{ channel: 0, key: 40, velocity: 90, tick: 300, ticks: 20 }], end: 1920 });
    expect(hits(7, loose)).toEqual([[2, 3]]);
  });
});

describe('a scene', () => {
  // a project whose scene 2 plays Synth 1's patterns 1 and 2 with notes in them, Drum 1's one, the rest empty
  const block = (track: number, key: number, steps = 16) => made(patternsOf(score([[0, key]], steps), track)).blocks[0]!;
  const empty = PROJECT.slice();
  empty.fill(0, 0x40, 0x2c0);
  let source = putPattern(putPattern(putPattern(empty, 0, 0, block(0, 60)), 0, 1, block(0, 62)), 4, 0, block(4, 60));
  source = source.slice();
  source.set([0, 1], 0x40 + 40);
  source[0x40 + 40 + 32] = 1;
  source[0x40 + 40 + 36] = 9;

  it('goes where the project has nothing, its patterns with it, at their own numbers', () => {
    const { ncs, chains } = put(putScene(empty, 4, source, 1));
    expect(chains[0]).toEqual({ track: 0, first: 0, last: 1, there: false });
    expect(chains[1]).toEqual({ track: 1, first: 0, last: 0, there: true });
    expect(readScenes(ncs)[4]).toEqual({ index: 4, used: true, chains: readScenes(source)[1]!.chains });
    // the bytes of it this doesn't read go with it
    expect(ncs[0x40 + 4 * 40 + 36]).toBe(9);
    expect(patterns(ncs)[1]!.notes.map((n) => n.key)).toEqual([62]);
  });

  it('writes over no pattern: it takes the next ones free, and the same ones where they are there', () => {
    const busy = putPattern(empty, 0, 1, block(0, 72));
    const first = put(putScene(busy, 0, source, 1));
    expect(first.chains[0]).toMatchObject({ first: 2, last: 3, there: false });
    expect(patterns(first.ncs)[1]!.notes.map((n) => n.key)).toEqual([72]);
    const second = put(putScene(first.ncs, 1, source, 1));
    expect(second.chains.every((c) => c.there)).toBe(true);
    expect(second.chains[0]).toMatchObject({ first: 2, last: 3 });
  });

  it('says which track has no room, and takes no empty pattern another scene plays', () => {
    let full: Uint8Array = empty;
    for (const i of [1, 3, 5, 7]) full = putPattern(full, 0, i, block(0, 50 + i));
    expect(putScene(full, 0, source, 1)).toEqual({ problem: 'Synth 1 has no 2 empty patterns in a row left for it' });
    const played = empty.slice();
    for (let t = 0; t < 8; t++) played.set([0, 7], 0x40 + 4 * t);
    played[0x40 + 32] = 1;
    expect(putScene(played, 1, source, 1)).toEqual({ problem: 'Synth 1 has no 2 empty patterns in a row left for it' });
    // (in the place of that scene itself, they are free)
    expect('problem' in putScene(played, 0, source, 1)).toBe(false);
  });

  it('is a MIDI file as long as its longest chain, the shorter ones again; the song its scenes in a row, at the project’s tempo', () => {
    const at = source.slice();
    at[0x34] = 100;
    const m = scenesMidi(at, [readScenes(at)[1]!], 'Scene 2');
    if ('problem' in m) throw new Error(m.problem);
    expect([m.end, m.micros]).toEqual([2 * 16 * 120, 600000]);
    expect(m.notes.map((n) => [n.channel, n.key, n.tick])).toEqual([
      [0, 60, 0],
      [9, 60, 0],
      [0, 62, 1920],
      [9, 60, 1920],
    ]);
    const twice = scenesMidi(at, [readScenes(at)[1]!, readScenes(at)[1]!], 'Song');
    expect('end' in twice && twice.end).toBe(4 * 1920);
  });
});
