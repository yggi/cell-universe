import { describe, expect, it } from 'vitest';
import type { MidiFile, MidiNote } from '../midi/smf';
import { scorePartsOf } from '../midi/parts';
import { auditionStage, barsLength, duet, isAccompaniment } from './duet';

const note = (track: number, channel: number, key: number, tick: number, ticks = 10): MidiNote => ({ track, channel, key, velocity: 100, tick, ticks });
const file = (ppq: number, notes: MidiNote[], tracks = 1): MidiFile => ({
  format: 1,
  ppq,
  tracks: Array.from({ length: tracks }, () => ({ notes: 0 })),
  notes,
  tempos: [{ tick: 0, micros: 500000 }],
  meters: [{ tick: 0, numerator: 4, denominator: 4 }],
  end: Math.max(...notes.map((n) => n.tick + n.ticks)),
});

describe('an audition as a duet (decision 160)', () => {
  it('rounds a score up to its bars', () => {
    expect(barsLength(file(96, [note(0, 0, 40, 0, 96)]))).toBe(384);
    expect(barsLength(file(96, [note(0, 0, 40, 380, 10)]))).toBe(768);
  });

  it('repeats a one-bar beat under a two-bar bassline, at the lead’s resolution', () => {
    const bass = file(96, [note(0, 0, 40, 0), note(0, 0, 43, 400)]);
    const beat = file(48, [note(0, 9, 36, 0), note(0, 9, 38, 96)]);
    const d = duet(bass, beat);
    expect(d.file.end).toBe(768);
    expect(d.file.ppq).toBe(96);
    const drums = d.file.notes.filter((n) => n.channel === 9);
    expect(drums.map((n) => n.tick)).toEqual([0, 192, 384, 576]);
    expect(drums.every((n) => n.track === 1)).toBe(true);
    expect(d.file.notes.filter((n) => n.channel === 0).map((n) => n.tick)).toEqual([0, 400]);
  });

  it('repeats the lead too where the accompaniment is longer', () => {
    const lead = file(96, [note(0, 9, 36, 0)]);
    const other = file(96, [note(0, 0, 40, 0), note(0, 0, 40, 700)]);
    expect(
      duet(lead, other)
        .file.notes.filter((n) => n.channel === 9)
        .map((n) => n.tick),
    ).toEqual([0, 384]);
  });

  it('tells its parts apart by track', () => {
    const d = duet(file(96, [note(0, 0, 40, 0), note(1, 1, 60, 0)], 2), file(96, [note(0, 9, 36, 0)]));
    const parts = scorePartsOf(d.file).map((p) => [p.id, isAccompaniment(d, p.id)]);
    expect(parts).toEqual(
      expect.arrayContaining([
        ['0:0', false],
        ['1:1', false],
        ['2:9', true],
      ]),
    );
  });
});

describe('an audition as a stage (decision 185 step 6)', () => {
  const bass = file(96, [note(0, 0, 40, 0), note(0, 0, 43, 400)]);
  const beat = file(48, [note(0, 9, 36, 0), note(0, 9, 38, 96)]);

  it('puts every part of the lead on the instrument, its knobs with it, pinned', () => {
    const s = auditionStage(bass, 'saw', { knobs: { cutoff: 0.8 } });
    expect(s.performance.voicings).toEqual([{ part: '0:0', to: 'saw', knobs: { cutoff: 0.8 } }]);
    expect(s.pinned).toEqual({ '0:0': 'saw' });
    expect(s.lead).toEqual(['0:0']);
    expect(s.performance.loop).toBe(true);
  });

  it('lays the accompaniment beside it on its own voice, and leaves the lead to a hand when played along', () => {
    const s = auditionStage(bass, 'saw', { other: { file: beat, voice: 'kit' } });
    expect(s.performance.voicings).toEqual([
      { part: '0:0', to: 'saw' },
      { part: '1:9', to: 'kit' },
    ]);
    expect(s.pinned).toEqual({ '0:0': 'saw', '1:9': 'kit' });
    expect(s.lead).toEqual(['0:0']);
    expect(auditionStage(bass, 'saw', { other: { file: beat, voice: 'kit' }, along: true }).performance.voicings).toEqual([{ part: '1:9', to: 'kit' }]);
  });
});
