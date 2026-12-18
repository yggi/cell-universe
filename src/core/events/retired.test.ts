import { describe, expect, it } from 'vitest';
import type { MidiFile, MidiNote } from '../midi/smf';
import { readMidi, writeMidi } from '../midi/smf';
import { runCellsProcessor } from '../cells/events';
import { ARPEGGIATOR, STEP_SEQUENCER, engineCells, eventEngineOf, parametersOf, type EventEngine } from './processors';
import { RETIRED_ARPEGGIATOR, RETIRED_STEP_SEQUENCER, runRetired, stepTicks, type RetiredEngine } from './retired';

// The retired engines (decision 066), each case run by the engine as it was and by its cells translation, which plays
// the same notes at the same ticks unless the case says why not.
const RETIRED = new Map<EventEngine, RetiredEngine>([
  [ARPEGGIATOR, RETIRED_ARPEGGIATOR],
  [STEP_SEQUENCER, RETIRED_STEP_SEQUENCER],
]);
function processEvents(f: MidiFile, engine: EventEngine, values: Record<string, unknown>, differs?: string): MidiFile {
  const was = runRetired(f, RETIRED.get(engine)!, values as never);
  // (a random order is drawn otherwise: cells' pick(n) from seed= at each step, the same each time)
  if (values.mode === 'random' || differs) return was;
  const translated = runCellsProcessor(writeMidi({ ppq: f.ppq, notes: f.notes, end: f.end }), engineCells(engine, { parameters: values as never })!, f);
  if ('problem' in translated) throw new Error(translated.problem);
  expect(
    translated.notes.map((n) => `${n.key}@${n.tick}`),
    'its cells translation',
  ).toEqual(was.notes.map((n) => `${n.key}@${n.tick}`));
  return was;
}

const note = (tick: number, ticks: number, key: number, velocity = 100): MidiNote => ({ track: 0, channel: 0, key, velocity, tick, ticks });
const file = (notes: MidiNote[]): MidiFile => ({
  format: 0,
  ppq: 96,
  tracks: [{ notes: notes.length }],
  notes,
  tempos: [{ tick: 0, micros: 500000 }],
  meters: [],
  end: Math.max(...notes.map((n) => n.tick + n.ticks)),
});
const keys = (f: MidiFile) => f.notes.map((n) => n.key);
const C = [note(0, 96, 60), note(0, 96, 64), note(0, 96, 67)]; // C major, a quarter

describe('a rate', () => {
  it('is ticks a step', () => {
    expect(stepTicks('1/16', 96)).toBe(24);
    expect(stepTicks('1/8t', 96)).toBe(32);
    expect(stepTicks('1/4', 480)).toBe(480);
    expect(stepTicks('fast', 96)).toBeUndefined();
  });
});

describe('the arpeggiator', () => {
  const run = (notes: MidiNote[], v: Record<string, unknown>, differs?: string) =>
    processEvents(file(notes), ARPEGGIATOR, { ...parametersOf(ARPEGGIATOR, {}), ...v } as never, differs);

  it('plays a chord up in sixteenths, over octaves, each note a part of its step', () => {
    const out = run(C, { octaves: 2, gate: 0.5 });
    expect(keys(out)).toEqual([60, 64, 67, 72]);
    expect(out.notes.map((n) => n.tick)).toEqual([0, 24, 48, 72]);
    expect(out.notes.every((n) => n.ticks === 12)).toBe(true);
  });

  it('plays down, up and down, and as played', () => {
    const long = [note(0, 192, 60), note(0, 192, 64), note(0, 192, 67)];
    expect(keys(run(long, { mode: 'down' }))).toEqual([67, 64, 60, 67, 64, 60, 67, 64]);
    expect(keys(run(long, { mode: 'updown' }))).toEqual([60, 64, 67, 64, 60, 64, 67, 64]);
    // (cells' import hears a note struck 10 ticks later on its sixteenths' grid as struck with the first: one stack, 67 then 60)
    expect(keys(run([note(0, 96, 67), note(10, 86, 60)], { mode: 'played', rate: '1/8' }, 'the import’s grid'))).toEqual([67, 67]);
    expect(keys(run([note(0, 192, 67), note(0, 192, 60)], { mode: 'played', rate: '1/8' }))).toEqual([60, 67, 60, 67]);
  });

  it('starts its order again on a new chord, and rests where nothing is held', () => {
    const notes = [note(0, 48, 60), note(0, 48, 64), note(96, 48, 62), note(96, 48, 65)];
    expect(keys(run(notes, {}))).toEqual([60, 64, 62, 65]);
    expect(run(notes, {}).notes.map((n) => n.tick)).toEqual([0, 24, 96, 120]);
  });

  it('plays a seeded random order the same each time', () => {
    const long = [note(0, 384, 60), note(0, 384, 64), note(0, 384, 67)];
    const a = keys(run(long, { mode: 'random', seed: 3 }));
    expect(a).toEqual(keys(run(long, { mode: 'random', seed: 3 })));
    expect(a).not.toEqual(keys(run(long, { mode: 'random', seed: 4 })));
    expect(new Set(a)).toEqual(new Set([60, 64, 67]));
  });

  it('keeps a note’s velocity unless told one', () => {
    expect(run([note(0, 24, 60, 33)], {}).notes[0]!.velocity).toBe(33);
    expect(run([note(0, 24, 60, 33)], { velocity: 90 }).notes[0]!.velocity).toBe(90);
  });
});

describe('the step sequencer', () => {
  const run = (notes: MidiNote[], v: Record<string, unknown>) => processEvents(file(notes), STEP_SEQUENCER, { ...parametersOf(STEP_SEQUENCER, {}), ...v } as never);

  it('plays its steps over the lowest note held, a rest for null', () => {
    const out = run([note(0, 96, 48), note(0, 96, 55)], { steps: [0, 12, null, 7] });
    expect(keys(out)).toEqual([48, 60, 55]);
    expect(out.notes.map((n) => n.tick)).toEqual([0, 24, 72]);
  });

  it('is transposed by what is played, its pattern running on from bar to bar', () => {
    const out = run([note(0, 48, 48), note(48, 48, 50)], { steps: [0, 7, 12] });
    expect(keys(out)).toEqual([48, 55, 62, 50]);
  });

  it('moves by octaves, accents its steps, and plays on latched', () => {
    const out = run([note(0, 48, 48)], { steps: [0, 0, 0, 0], octave: -1, accents: [2], latch: true });
    expect(keys(out)).toEqual([36, 36]);
    expect(out.notes.map((n) => n.velocity)).toEqual([90, 127]);
    const latched = processEvents({ ...file([note(0, 24, 48), note(72, 24, 52)]) }, STEP_SEQUENCER, { ...parametersOf(STEP_SEQUENCER, {}), steps: [0], latch: true });
    expect(keys(latched)).toEqual([48, 48, 48, 52]);
  });
});

describe('a processor page', () => {
  it('names its engine, its parameters over the defaults', () => {
    const e = eventEngineOf('arpeggiator')!;
    expect(parametersOf(e, { parameters: { rate: '1/8' } })).toMatchObject({ mode: 'up', rate: '1/8', octaves: 1 });
    expect(eventEngineOf('dx7')).toBeUndefined();
  });

  it('gives a file that writes and reads back as itself', () => {
    const out = processEvents(file(C), ARPEGGIATOR, parametersOf(ARPEGGIATOR, {}));
    const back = readMidi(writeMidi({ ppq: out.ppq, notes: out.notes, end: out.end }));
    if ('problem' in back) throw new Error(back.problem);
    expect(back.notes.map(({ key, tick, ticks, velocity }) => ({ key, tick, ticks, velocity }))).toEqual(
      out.notes.map(({ key, tick, ticks, velocity }) => ({ key, tick, ticks, velocity })),
    );
  });
});
