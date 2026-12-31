import { describe, expect, it } from 'vitest';
import { codeShifts, compileSource, pieceMidi, writeMidi } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { sectionsIn } from '../cells/sections';
import { pieceText } from '../seed/pieces';
import { notesOfPart, scorePartsOf } from '../midi/parts';
import { readMidi, secondsAt } from '../midi/smf';
import { notesProblems } from './song';
import { songNotes, splitPlay, type SplitNote, type SplitPart, type SplitPlay, type SplitSong } from './song-split';

const part = (name: string, notes: readonly SplitNote[], more: Partial<SplitPart> = {}): SplitPart => ({ name, drums: false, controls: { route: 0, volume: 100 }, notes, ...more });
const note = (at: number, key: number, length = 0.2, velocity = 100): SplitNote => ({ at, length, key, velocity });
const play = (parts: readonly SplitPart[], more: Partial<SplitPlay> = {}): SplitPlay => ({
  title: 'A song',
  bar: 4,
  length: 16,
  loops: true,
  tempos: [{ at: 0, bpm: 120 }],
  parts,
  ...more,
});
const split = (p: SplitPlay, tracks = 8): SplitSong => {
  const r = splitPlay(p, tracks);
  if ('problem' in r) throw new Error(r.problem);
  return r;
};
/** One bar of four quarters at bar `b`. */
const bar = (b: number, key: number) => [0, 1, 2, 3].map((q) => note(b * 4 + q, key));

describe('a play split into a song (decision 222)', () => {
  it('cuts it at its sections, what comes round kept once and what is the same one clip', () => {
    const bass = part(
      'Bass',
      [0, 1, 2, 3, 4, 5].flatMap((b) => bar(b, 36)),
    );
    const hook = part(
      'Hook',
      [2, 3].flatMap((b) => bar(b, 60 + b)),
    );
    const { song, clips, left } = split(
      play([bass, hook], {
        length: 24,
        sections: [
          { at: 0, label: 'Verse' },
          { at: 8, label: 'Chorus' },
          { at: 16, label: 'Verse again' },
        ],
      }),
    );
    expect(left).toEqual([]);
    expect(song.scenes).toEqual({ verse: { bars: 2, play: { t1: 'bass-1' } }, chorus: { bars: 2, play: { t1: 'bass-1', t2: 'hook-1' } } });
    expect(song.order).toEqual(['verse', 'chorus', 'verse']);
    expect(song.controls).toEqual({ 'clock.bpm': 120, 't1.route': 0, 't1.volume': 100, 't2.route': 0, 't2.volume': 100 });
    expect(Object.keys(clips)).toEqual(['bass-1', 'hook-1']);
    expect(clips['bass-1']).toMatchObject({ format: 'microcell-pattern', length: 16, rate: 2, steps: [{ i: 0, on: true, notes: [[36, 100]] }, { i: 4 }, { i: 8 }, { i: 12 }] });
    expect(clips['hook-1']).toMatchObject({ length: 32 });
    expect(song.laps).toBeUndefined();
    expect(split(play([bass], { loops: false })).song.laps).toBe(1);
  });

  it('is steps only where steps sound the same: else its notes', () => {
    const kind = (notes: readonly SplitNote[]) => Object.values(split(play([part('x', notes)], { length: 4 })).clips)[0]!;
    expect(kind([note(0, 60, 2), note(2, 62, 1.5)])).toMatchObject({
      steps: [
        { i: 0, tie: 8, gate: 99 },
        { i: 8, tie: 6 },
      ],
    });
    expect(kind([note(0, 60), note(1 / 3, 62), note(2 / 3, 64)])).toMatchObject({ rate: 4, length: 12 });
    expect(kind([note(0.07, 60)]).format).toBe('microcell-notes'); // off every grid
    expect(kind([note(0, 60, 2), note(1, 62)]).format).toBe('microcell-notes'); // held under another
    expect(kind([note(0, 60), note(0, 64, 1)]).format).toBe('microcell-notes'); // a chord let go one by one
    expect(kind([60, 62, 64, 65, 67].map((k) => note(0, k))).format).toBe('microcell-notes');
  });

  it('with no sections is cut where its bars repeat, and is one scene where none do', () => {
    const verse = (b: number) => [0, 1, 2, 3].flatMap((i) => bar(b + i, 40 + i));
    const chorus = (b: number) => [0, 1, 2, 3].flatMap((i) => bar(b + i, 60 + i * i));
    const { song } = split(play([part('x', [...verse(0), ...chorus(4), ...verse(8), ...chorus(12)])], { length: 64 }));
    expect([song.order, Object.keys(song.scenes)]).toEqual([
      ['a', 'b', 'a', 'b'],
      ['a', 'b'],
    ]);
    const through = split(
      play(
        [
          part(
            'x',
            Array.from({ length: 64 }, (_, i) => note(i, 30 + i)),
          ),
        ],
        { length: 64 },
      ),
    );
    expect(through.song.order).toEqual(['a']);
  });

  it('sets a tempo that changes scene by scene, and one past the clock’s at half', () => {
    const p = part(
      'x',
      [0, 1, 2, 3].flatMap((b) => bar(b, 60)),
    );
    const { song } = split(
      play([p], {
        tempos: [
          { at: 0, bpm: 100 },
          { at: 8, bpm: 140 },
        ],
      }),
    );
    expect([song.controls!['clock.bpm'], song.scenes, song.order]).toEqual([
      100,
      { a: { bars: 2, play: { t1: 'x-1' } }, b: { bars: 2, play: { t1: 'x-1' }, set: { 'clock.bpm': 140 } } },
      ['a', 'b'],
    ]);
    const fast = split(play([p], { tempos: [{ at: 0, bpm: 300 }] }));
    expect([fast.song.beats, fast.song.controls!['clock.bpm']]).toEqual([2, 150]);
    expect(
      songNotes(fast)
        ['t1']!.map((n) => n[0])
        .slice(0, 5),
    ).toEqual([0, 12, 24, 36, 48]);
  });

  it('counts a bar of half beats two at a time', () => {
    const { song } = split(play([part('x', [note(0, 60), note(3.5, 60)])], { bar: 3.5, length: 7 }));
    expect([song.beats, song.scenes]).toEqual([7, { a: { bars: 1, play: { t1: 'x-1' } } }]);
  });

  it('puts drums of one sound on one track, joins others only where there are too many, then leaves the least out', () => {
    const kit = ['bd', 'sd'].map((n, i) => part(n, bar(0, 36 + i), { drums: true, controls: { route: 5 } }));
    expect(Object.keys(split(play([...kit, part('a', bar(0, 60)), part('b', bar(0, 64))])).song.scenes.a!.play!)).toEqual(['t1', 't2', 't3']);
    const two = split(play([...kit, part('a', bar(0, 60)), part('b', bar(0, 64))]), 2);
    expect(
      songNotes(two)
        ['t2']!.slice(0, 2)
        .map((n) => n[2]),
    ).toEqual([60, 64]);
    const least = split(play([part('a', bar(0, 60)), part('b', [note(0, 60)], { controls: { route: 1 } })]), 1);
    expect(least.left).toEqual(['b (it has 1 tracks)']);
    expect(splitPlay(play([part('a', [])]), 8)).toEqual({ problem: 'nothing of it is heard' });
  });

  it('says a note held past its scene', () => {
    const p = part('x', [note(6, 60, 4), note(8, 62), note(12, 62)]);
    expect(
      split(
        play([p], {
          sections: [
            { at: 0, label: '1' },
            { at: 8, label: '2' },
          ],
        }),
      ).left,
    ).toEqual(['the end of 1 note held past a scene']);
    expect(
      Object.keys(
        split(
          play([p], {
            sections: [
              { at: 0, label: '1' },
              { at: 8, label: '2' },
            ],
          }),
        ).song.scenes,
      ),
    ).toEqual(['part-1', 'part-2']);
  });

  it('plays cells’ own pieces as they are written, from far fewer notes', () => {
    const sizes: Record<string, number[]> = {};
    for (const key of ['pop', 'korobeiniki', 'brothers', 'onemore', 'zell', 'bwv847']) {
      const compiled = compileSource(pieceText(key), undefined, { resolve: resolverOf(EMPTY_LAYER) });
      const file = readMidi(writeMidi(pieceMidi(compiled, codeShifts(compiled), compiled.off, key).smf));
      if ('problem' in file) throw new Error(file.problem);
      const m = file.meters[0] ?? { numerator: 4, denominator: 4 };
      const quarters = (seconds: number) => {
        let [lo, hi] = [0, file.end];
        for (let i = 0; i < 40; i++) secondsAt(file, (lo + hi) / 2) < seconds ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
        return hi / file.ppq;
      };
      const parts = scorePartsOf(file).map((p) =>
        part(
          p.label,
          notesOfPart(file.notes, p).map((n) => ({ at: n.tick / file.ppq, length: n.ticks / file.ppq, key: n.key, velocity: n.velocity })),
          { drums: p.drums },
        ),
      );
      const said = sectionsIn(pieceText(key), { resolve: resolverOf(EMPTY_LAYER) });
      const s = split(
        play(parts, {
          bar: (m.numerator * 4) / m.denominator,
          length: file.end / file.ppq,
          tempos: file.tempos.map((t) => ({ at: t.tick / file.ppq, bpm: 6e7 / t.micros })),
          sections: said.map((x) => ({ at: quarters(x.at), label: x.label })),
        }),
        64,
      );
      for (const c of Object.values(s.clips)) if (c.format === 'microcell-notes') expect(notesProblems(c), key).toEqual([]);
      const ordered = (list: readonly (readonly number[])[]) => [...list].sort((a, b) => Math.round(a[0]!) - Math.round(b[0]!) || a[2]! - b[2]! || a[3]! - b[3]!);
      const drums = parts.filter((p) => p.drums).flatMap((p) => p.notes);
      const wanted: SplitNote[][] = [];
      for (const p of parts)
        if (!p.drums) wanted.push([...p.notes]);
        else if (drums.length && !wanted.includes(drums)) wanted.push(drums);
      const heard = songNotes(s);
      sizes[key] = [
        wanted.flat().length,
        Object.values(s.clips).reduce((n, c) => n + (c.format === 'microcell-notes' ? c.notes.length : c.steps.flatMap((x) => x.notes).length), 0),
        Object.keys(s.clips).length,
        Object.keys(s.song.scenes).length,
      ];
      for (const [t, w] of wanted.entries()) {
        const mine = ordered(heard[`t${t + 1}`] ?? []);
        const theirs = ordered(w.map((n) => [n.at * 24, n.length * 24, n.key, n.velocity]));
        expect(mine.length, `${key} t${t + 1}`).toBe(theirs.length);
        const off = mine.filter((n, i) => Math.abs(n[0]! - theirs[i]![0]!) > 1 || n[2] !== theirs[i]![2] || n[3] !== theirs[i]![3]).length;
        const short = mine.filter((n, i) => Math.abs(n[1]! - Math.max(1, theirs[i]![1]!)) > 1.6).length;
        expect([off, short > 0 && !s.left.length], `${key} t${t + 1}`).toEqual([0, false]);
      }
    }
    // played, kept, clips, scenes
    expect(sizes).toEqual({
      pop: [1502, 174, 6, 6],
      korobeiniki: [685, 196, 8, 4],
      brothers: [1726, 127, 7, 7],
      onemore: [1893, 469, 5, 4],
      zell: [1952, 228, 5, 6],
      bwv847: [1765, 1765, 11, 7],
    });
  });
});
