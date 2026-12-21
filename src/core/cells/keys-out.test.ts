// A processor of cells over the keys held, its notes played out (decision 188).
import { describe, expect, it } from 'vitest';
import { SEED_CELLS_PROCESSORS } from '../seed';
import { keysPieceOf, keysPlan, notesOut, takeover } from './keys-out';

// (the seed's arpeggio of the keys held up to seed 16, through cells' `held_arp`)
const HELD_ARP = '&bar meter("4/4") step=120bpm\n&held ~\n&arp from held_arp &held\n&lead s=saw loop=C4\n&out map=sample [&arp * &lead * .25]';
const seed = (slug: string) => (slug === 'keys-arpeggio' ? HELD_ARP : SEED_CELLS_PROCESSORS.find((p) => p.slug === slug)!.text);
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
  it('plays cells’ Chords on the key held, the key’s seventh struck once and held while the key is, its shared tones tied and led (cells#1234, #1243, #1244)', () => {
    const piece = keysPieceOf(seed('chords'))!;
    const plan = (keys: number[], at: number) => {
      const p = keysPlan(
        piece,
        keys,
        keys.map(() => 100),
        at,
      );
      if ('problem' in p) throw new Error(p.problem);
      return p;
    };
    const a = takeover(null, plan([57], 0.5), 0.5);
    expect(a.strike.map((n) => n.key).sort((x, y) => x - y)).toEqual([57, 60, 64, 67]);
    expect(notesOut(a.plan, 0.5, 2)).toEqual([]);
    // (a key added that keeps the chord: nothing struck, nothing let go)
    const b = takeover(a.plan, plan([57, 64], 1), 1);
    expect([b.strike, b.release]).toEqual([[], []]);
    expect(b.keep.sort((x, y) => x - y)).toEqual([57, 60, 64, 67]);
    // (D held: D minor's seventh, A and C held on, the rest moved the least)
    const c = takeover(b.plan, plan([62], 1.5), 1.5);
    expect(c.keep.sort((x, y) => x - y)).toEqual([57, 60]);
    expect(c.strike.length).toBe(2);
    expect(c.release.length).toBe(2);
    // (cells takes some 400 ms to lay each held chord, cells#1274: three plans here)
  }, 30_000);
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
