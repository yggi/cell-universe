import { describe, expect, it } from 'vitest';
import { chordName, insideOf, keysAt, keyWord, type KeyNote } from './inside';

const chord = (keys: readonly number[], start: number, end: number): KeyNote[] => keys.map((key) => ({ key, start, end }));
const held = [...chord([57, 60, 64], 0, 2), ...chord([53, 57, 60], 2, 4)];

describe('what a processor holds, by its notes in and out', () => {
  it('shows an arpeggiator the notes given to it', () => {
    const run = Array.from({ length: 16 }, (_, i) => ({ key: held[i % 3]!.key, start: i / 4, end: i / 4 + 0.25 }));
    expect(insideOf(held, run)).toBe('held');
    // (over a line of single notes, its octaves struck more often than they are given)
    expect(insideOf(chord([57], 0, 4), run)).toBe('held');
  });

  it('shows a processor of chords the chord it gives, over one note or over as many', () => {
    expect(insideOf(chord([57], 0, 2), chord([57, 60, 64, 67], 0, 2))).toBe('chord');
    expect(insideOf(held, [...chord([57, 60, 65], 0, 2), ...chord([53, 57, 62], 2, 4)])).toBe('chord');
  });

  it('shows nothing of one that passes the notes on, moved or not', () => {
    expect(insideOf(held, held)).toBeUndefined();
    expect(
      insideOf(
        held,
        held.map((n) => ({ ...n, key: n.key + 5 })),
      ),
    ).toBeUndefined();
    expect(insideOf([], held)).toBeUndefined();
    expect(insideOf(held, [])).toBeUndefined();
  });

  it('says the keys sounding at a second, low to high', () => {
    const at = keysAt([...held, { key: 40, start: 0, end: 4 }]);
    expect(at(1)).toEqual([40, 57, 60, 64]);
    expect(at(2)).toEqual([40, 53, 57, 60]);
    expect(at(4)).toEqual([]);
  });

  it('names a chord as a chart does, its bass where that is not its root', () => {
    expect(chordName([57, 60, 64])).toBe('Am');
    expect(chordName([57, 60, 64, 67])).toBe('Am7');
    expect(chordName([48, 52, 55])).toBe('C');
    expect(chordName([52, 55, 60])).toBe('C/E');
    expect(chordName([48, 55])).toBeUndefined();
    expect(chordName([48, 49, 50])).toBeUndefined();
    expect(keyWord(58)).toBe('B♭3');
  });
});
