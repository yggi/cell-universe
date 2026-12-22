import { decodeCore, encodeCore } from '@yggi/cells';
import { describe, expect, it } from 'vitest';
import { SEQUENCER_CORE as SEQUENCER } from '../devices/microcell';
import { sequenceOf, stepAt, stepsLong, withSequence, type Sequence } from './sequence';

const read = (text: string): Sequence => {
  const s = sequenceOf(text);
  if ('problem' in s) throw new Error(s.problem);
  return s;
};

describe('a sequencer of cells as steps', () => {
  it('reads cells’ own, its core’s names gone', () => {
    const s = read(SEQUENCER);
    expect(s.steps.map((x) => x.note)).toEqual([0, 0, 12, 0, 3, null, 7, 0, 0, 12, null, 10, 0, 7, 12, 3]);
    expect(s.steps[0]).toEqual({ note: 0, velocity: 1, gate: 0.5, chance: 0, repeats: 1 });
    expect(s.steps[1]!.velocity).toBe(0.5);
    expect(s.rate).toBe(4);
    expect(s.params.map((p) => [p.label, p.value])).toEqual([
      ['swing', 0.5],
      ['rate', 4],
      ['transpose', -24],
    ]);
  });
  it('writes a step’s five and its controls, the rest of the piece as it was, and is encoded as before', () => {
    const was = read(SEQUENCER);
    const steps = was.steps.map((s, i) => (i === 3 ? { note: -5, velocity: 0.8, gate: 0.25, chance: 0.4, repeats: 3 } : i === 0 ? { ...s, note: null } : s));
    const rate = was.params.find((p) => p.label === 'rate')!;
    const text = withSequence(SEQUENCER, { steps, params: { [rate.name]: 2 } });
    const now = read(text);
    expect(now.steps).toEqual(steps);
    expect(now.rate).toBe(2);
    expect(decodeCore(encodeCore(text))).toBe(text);
    const changed = text.split('\n').filter((l, i) => l !== SEQUENCER.split('\n')[i]);
    expect(changed).toHaveLength(6);
    expect(withSequence(SEQUENCER, {})).toBe(SEQUENCER);
  });
  it('is made longer by coming round again, and shorter from its end', () => {
    const { steps } = read(SEQUENCER);
    expect(read(withSequence(SEQUENCER, { steps: stepsLong(steps, 20) })).steps).toEqual([...steps, ...steps.slice(0, 4)]);
    expect(read(withSequence(SEQUENCER, { steps: stepsLong(steps, 3) })).steps).toHaveLength(3);
    expect(stepsLong(steps, 99)).toHaveLength(32);
  });
  it('knows the step heard from the clock', () => {
    const s = read(SEQUENCER);
    expect([0, 5, 6, 95, 96, undefined].map((t) => stepAt(s, t))).toEqual([0, 0, 1, 15, 0, undefined]);
  });
  it('says why another piece has none', () => {
    expect(sequenceOf('&bar meter("4/4") step=120bpm\n&a step=4n 0 2 4\n&keys map=midi [&a * &v]\n&v loop=C4')).toEqual({ problem: expect.stringContaining('no steps') });
    expect(sequenceOf(SEQUENCER.replace('12*&k? 0*&k? 3*&k?', '[12*&k?,3] 0*&k? 3*&k?'))).toHaveProperty('problem');
  });
});
