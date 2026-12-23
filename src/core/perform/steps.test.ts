import { describe, expect, it } from 'vitest';
import { cleared, heldTo, laneWith, laneWords, noteAdded, noteOff, notesMoved, noteUnder, REST, type Step } from './steps';

const steps: Step[] = Array.from({ length: 4 }, () => REST);
const notes = (all: readonly Step[]) => all.map((s) => s.notes);

describe('a sequence drawn on', () => {
  it('takes notes beside each other, each once, the lowest first, six at most', () => {
    const chord = [7, 0, 4, 4].reduce((all, n) => noteAdded(all, 1, n), steps);
    expect(notes(chord)).toEqual([[], [0, 4, 7], [], []]);
    expect(notes(noteOff(chord, 1, 4))[1]).toEqual([0, 7]);
    expect(notes(notesMoved(chord, 1, 12))[1]).toEqual([12, 16, 19]);
    const full = [1, 2, 3, 5, 6].reduce((all, n) => noteAdded(all, 1, n), chord);
    expect(full[1]!.notes).toEqual([0, 1, 2, 3, 4, 7]);
    expect(cleared(chord)).toEqual(steps);
  });
  it('holds a note over the steps after, to the last at most, and lets it end within its own again', () => {
    const held = heldTo(noteAdded(steps, 1, 0), 1, 2);
    expect([held[1]!.gate, laneWords(held[1]!, 'gate')]).toEqual([2, 'held 2 steps']);
    expect(heldTo(held, 1, 9)[1]!.gate).toBe(3);
    expect(heldTo(held, 1, 0)[1]!.gate).toBe(1);
    expect(laneWith(held, 1, 'gate', 0.5)[1]!.gate).toBe(0.5);
  });
  it('finds the note under a hand, where it is held as well as where it is struck', () => {
    const held = heldTo(noteAdded(noteAdded(steps, 0, 0), 0, 7), 0, 2);
    expect(noteUnder(held, 0, 1)).toEqual({ step: 0, note: 0 });
    expect(noteUnder(held, 2, 7)).toEqual({ step: 0, note: 7 });
    expect(noteUnder(held, 3, 7)).toBeUndefined();
    expect(noteUnder(held, 0, 4)).toBeUndefined();
    expect(noteUnder(noteAdded(held, 1, 8), 1, 7)).toEqual({ step: 1, note: 8 });
  });
});
