// A processor of cells over the keys held, its notes played out (decision 188).
import { describe, expect, it } from 'vitest';
import { SEED_CELLS_PROCESSORS, SEED_KEYS_PROCESSORS } from '../seed';
import { keysPieceOf, keysPlan, notesOut } from './keys-out';

const seed = (slug: string) => [...SEED_CELLS_PROCESSORS, ...SEED_KEYS_PROCESSORS].find((p) => p.slug === slug)!.text;
const out = (slug: string, keys: number[], at: number, to = at + 1) => {
  const piece = keysPieceOf(seed(slug));
  if (!piece) throw new Error('no keys piece');
  const p = keysPlan(
    piece,
    keys,
    keys.map(() => 100),
    at,
  );
  if ('problem' in p) throw new Error(p.problem);
  return notesOut(p, at, to);
};

describe('a processor of cells played out from the keys held (decision 188)', () => {
  it('plays cells’ arpeggiator over the keys as MIDI keys, begun again at the next step after a key is struck', () => {
    const notes = out('arpeggiator', [60, 64, 67], 1.3);
    expect(notes.slice(0, 6).map((n) => n.key)).toEqual([60, 64, 67, 72, 76, 79]);
    // (four notes a beat at 120 bpm: a step each eighth of a second, the first after the key struck)
    expect(notes[0]!.at).toBeCloseTo(1.375, 3);
    expect(notes[1]!.at - notes[0]!.at).toBeCloseTo(0.125, 3);
    expect(notes.every((n) => n.velocity === 100 && n.dur > 0 && n.dur < 0.125)).toBe(true);
    // (another chord struck: the figure from its first note again)
    expect(
      out('arpeggiator', [62, 65, 69], 2.1)
        .slice(0, 3)
        .map((n) => n.key),
    ).toEqual([62, 65, 69]);
  });
  it('plays the sequencer under the lowest key held, and nothing where no key is held', () => {
    expect(
      out('sequencer', [57, 60, 64], 0)
        .slice(0, 4)
        .map((n) => n.key),
    ).toEqual([33, 33, 45, 33]);
    expect(out('sequencer', [], 0)).toEqual([]);
  });
  it('plays an older piece over `&held` through its fragment, and reads neither a score’s notes nor a piece with no input', () => {
    expect(
      out('keys-arpeggio', [57, 60, 64], 0)
        .slice(0, 4)
        .map((n) => n.key),
    ).toEqual([57, 60, 64, 57]);
    expect(keysPieceOf('&lead s=saw loop=C4')).toBeNull();
    expect(keysPieceOf('&inNotes [&a]\n&out map=sample [&inNotes]')).toBeNull();
  });
});
