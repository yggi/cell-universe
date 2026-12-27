// A sequencer of cells played by the family's rules: its pattern moved to the keys, a score's notes as its keys.
import { describe, expect, it } from 'vitest';
import type { MidiFile } from '../midi/smf';
import { SEED_CELLS_PROCESSORS } from '../seed';
import { withFeatureValues } from './events';
import { sequenceOf, sequenceValues, setTo, withSequence, type Sequence } from './sequence';
import { patternOf, sequencedScore } from './sequencer';

const seed = (slug: string) => SEED_CELLS_PROCESSORS.find((p) => p.slug === slug)!.text;
const step = (note: number | null | readonly number[], over = {}) => ({
  notes: note === null ? [] : typeof note === 'number' ? [note] : note,
  velocity: 1,
  gate: 0.5,
  chance: 0,
  repeats: 1,
  ...over,
});
const LINE = withSequence(seed('sequencer'), { steps: [step(0), step(7, { velocity: 0.5 }), step(null), step(12, { repeats: 2 })] });

describe('a sequencer of cells by the rules every sequencer keeps', () => {
  it('finds the seed’s Sequencer a pattern, with nothing on its steps, and no other processor one', () => {
    const p = patternOf(seed('sequencer'))!;
    expect(p.loop).toBe(96);
    for (let place = 0; place < 96; place++) expect(p.notes({ place, over: { key: 60, velocity: 100 } })).toEqual([]);
    for (const slug of ['arpeggiator', 'euclid', 'chords', 'transpose']) expect(patternOf(seed(slug)), slug).toBeNull();
  });

  it('plays its steps over a key, at the tick each starts, as loud as the key is struck', () => {
    const p = patternOf(LINE)!;
    expect(p.loop).toBe(24);
    const heard = Array.from({ length: 48 }, (_, place) => p.notes({ place, over: { key: 48, velocity: 100 } }).map((n) => [place + Math.round(n.at), n.key, n.velocity])).flat();
    // (cells' levels squared: half as loud is .71 of the velocity)
    expect(heard).toEqual(
      [0, 24].flatMap((lap) => [
        [lap, 48, 100],
        [lap + 6, 55, 71],
        [lap + 18, 60, 100],
        [lap + 21, 60, 100],
      ]),
    );
  });

  it('is kept as the values of the feature it is used as, over its page’s own piece', () => {
    const text = seed('sequencer');
    const drawn = sequenceOf(LINE) as Sequence;
    const values = sequenceValues(text, setTo(drawn));
    expect(Object.keys(values).sort()).toEqual(['bar', 'chance', 'clock', 'gate', 'notes', 'ratchet', 'shift', 'velocity']);
    expect(values.notes).toBe('0*&ratchet? 7*&ratchet? ~*&ratchet? 12*&ratchet?'.replace('~*&ratchet?', '~'));
    expect(sequenceOf(withFeatureValues(text, { ...values, run: 'gate' }))).toMatchObject({ steps: drawn.steps, rate: 4 });
    expect((sequenceOf(withFeatureValues(text, { ...values, shift: -12 })) as Sequence).params.find((p) => p.label === 'transpose')?.value).toBe(-12);
  });

  const file = (notes: [key: number, tick: number, ticks: number][], end: number): MidiFile =>
    ({
      format: 0,
      ppq: 480,
      end,
      tempos: [{ tick: 0, micros: 500000 }],
      meters: [],
      keys: [],
      tracks: [],
      controls: [],
      notes: notes.map(([key, tick, ticks]) => ({ track: 1, channel: 2, key, velocity: 100, tick, ticks })),
    }) as unknown as MidiFile;
  const played = (f: MidiFile) => f.notes.map((n) => [n.tick, n.key]);

  it('takes a score’s notes as its keys: started with each, moved by the bass of a chord, silent where none is held', () => {
    const p = patternOf(LINE)!;
    const f = file(
      [
        [67, 480, 240],
        [60, 480, 240],
        [48, 1440, 120],
      ],
      1920,
    );
    expect(played(sequencedScore(p, f, { run: 'trigger', transpose: 'beat' }))).toEqual([
      [480, 60],
      [600, 67],
      [1440, 48],
    ]);
    // (with the transport it plays on, over C4 before and between them)
    const on = played(sequencedScore(p, f, { run: 'transport', transpose: 'beat' }));
    expect(on.filter(([t]) => t! % 480 === 0)).toEqual([
      [0, 60],
      [480, 60],
      [960, 60],
      [1440, 48],
    ]);
    expect(sequencedScore(p, file([], 960), { run: 'transport' }).notes).toHaveLength(8);
    expect(sequencedScore(p, file([], 960), { run: 'gate' }).notes).toHaveLength(0);
  });
});
