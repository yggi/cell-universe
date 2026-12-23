import { describe, expect, it } from 'vitest';
import { REST, type Step } from './steps';
import { StepWriter, stillToCome, type Writing } from './step-writer';

const rests = (n: number): Step[] => Array.from({ length: n }, () => REST);
const at = (steps: readonly Step[], place?: number, transpose = 0): Writing => ({ steps, every: 6, transpose, place });
const notes = (steps: readonly Step[]) => steps.map((s) => s.notes);

describe('keys written into steps', () => {
  it('puts a key on the step nearest to where it was struck, round the end, as hard as it was', () => {
    const w = new StepWriter();
    let steps: readonly Step[] = rests(4);
    steps = w.strike(63, 50, at(steps, 8))!;
    expect(notes(steps)).toEqual([[], [3], [], []]);
    expect(steps[1]!.velocity).toBe(0.5);
    // (just before the step after, and just before the pattern comes round)
    steps = w.strike(67, 127, at(steps, 10))!;
    steps = w.strike(60, 100, at(steps, 4 * 6 * 3 - 1))!;
    expect(notes(steps)).toEqual([[0], [3], [7], []]);
    expect(steps[2]!.velocity).toBe(1);
  });

  it('adds to a step, the hardest counting, and a note there already changes nothing as it plays', () => {
    const w = new StepWriter();
    w.toggles = true;
    let steps: readonly Step[] = w.strike(60, 80, at(rests(2), 0))!;
    steps = w.strike(64, 40, at(steps, 1))!;
    expect(steps[0]).toMatchObject({ notes: [0, 4], velocity: 0.8 });
    expect(w.strike(60, 100, at(steps, 12))).toBeUndefined();
  });

  it('holds a note over the steps its key is held through, a short one as its step has it', () => {
    const w = new StepWriter();
    const steps = w.strike(60, 100, at(rests(8), 12))!;
    expect(w.letGo(60, at(steps, 18))).toBeUndefined();
    const again = w.strike(62, 100, at(steps, 24))!;
    expect(w.letGo(62, at(again, 24 + 17))![4]).toMatchObject({ notes: [2], gate: 3 });
  });

  it('writes on the step chosen while it stands, and chooses the next once every key is up', () => {
    const w = new StepWriter();
    w.chosen = 1;
    let steps: readonly Step[] = w.strike(60, 100, at(rests(2)))!;
    steps = w.strike(64, 100, at(steps))!;
    w.letGo(60, at(steps));
    expect(w.chosen).toBe(1);
    w.letGo(64, at(steps));
    expect(w.chosen).toBe(0);
    expect(notes(steps)).toEqual([[], [0, 4]]);
  });

  it('takes a note off by its key where keys toggle, and stays on the step', () => {
    const w = new StepWriter();
    const steps = w.strike(60, 100, at(rests(2)))!;
    w.letGo(60, at(steps));
    w.chosen = 0;
    w.toggles = true;
    expect(notes(w.strike(60, 100, at(steps))!)).toEqual([[], []]);
    w.letGo(60, at(steps));
    expect(w.chosen).toBe(0);
  });

  it('counts from C4 less the pattern’s own transposition, and leaves out what is too far', () => {
    const w = new StepWriter();
    expect(notes(w.strike(65, 100, at(rests(1), undefined, 5))!)).toEqual([[0]]);
    expect(w.strike(127, 100, at(rests(1)))).toBeUndefined();
  });

  it('says how long a note written ahead is still to be struck by the pattern', () => {
    expect(stillToCome({ every: 6, place: 10 })).toBe(5);
    expect(stillToCome({ every: 6, place: 14 })).toBe(1);
    expect(stillToCome({ every: 6, place: undefined })).toBe(0);
  });
});
