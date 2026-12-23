import { describe, expect, it } from 'vitest';
import { readPiece } from '@yggi/cells';
import { SEED_CELLS_PROCESSORS } from '../seed';
import { PATTERN_TAG, patternPage } from './pattern';
import { sequenceOf, withSequence, type Sequence } from './sequence';

const text = SEED_CELLS_PROCESSORS.find((p) => p.slug === 'sequencer')!.text;
const read = (t: string): Sequence => {
  const s = sequenceOf(t);
  if ('problem' in s) throw new Error(s.problem);
  return s;
};

describe('a pattern kept', () => {
  it('is a processor of cells with the steps, the rate and the transposition it was kept with, under a free name', () => {
    const empty = read(text);
    const of = (label: string) => empty.params.find((p) => p.label === label)!.name;
    const steps = [0, 7, 12].map((n, i) => ({ notes: i === 1 ? [] : [n, n + 4], velocity: 0.5, gate: i ? 0.5 : 1.5, chance: 0.25 * i, repeats: i + 1 }));
    const sequence = read(withSequence(text, { steps, params: { [of('rate')]: 2, [of('transpose')]: -5 } }));
    const { name, file } = patternPage('Band, Bass, bars 1 to 2', sequence, { taken: (n) => n === 'processors/band-bass-bars-1-to-2', source: 'scores/seed/band' });
    expect(name).toBe('processors/band-bass-bars-1-to-2-2');
    const piece = readPiece(typeof file.data === 'string' ? file.data : new TextDecoder().decode(file.data));
    if (!('text' in piece)) throw new Error('no piece');
    expect(piece.frontmatter).toMatchObject({ kind: 'processor', engine: 'cells', stream: 'events', source: '[[scores/seed/band]]' });
    expect(piece.frontmatter.tags).toContain(PATTERN_TAG);
    const back = read(piece.text);
    expect(back.steps).toEqual(sequence.steps);
    expect(back.params.map((p) => [p.label, p.value])).toEqual(sequence.params.map((p) => [p.label, p.value]));
  });
});
