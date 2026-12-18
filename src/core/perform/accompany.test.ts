import { describe, expect, it } from 'vitest';
import type { MidiFile, MidiNote } from '../midi/smf';
import { accompanied } from './accompany';
import type { Performance } from './performance';

const note = (track: number, channel: number, key: number, tick: number): MidiNote => ({ track, channel, key, velocity: 100, tick, ticks: 10 });
const file = (notes: MidiNote[], tracks = 1): MidiFile => ({
  format: 1,
  ppq: 96,
  tracks: Array.from({ length: tracks }, () => ({ notes: 0 })),
  notes,
  tempos: [{ tick: 0, micros: 500000 }],
  meters: [{ tick: 0, numerator: 4, denominator: 4 }],
  end: Math.max(...notes.map((n) => n.tick + n.ticks)),
});
const play = (others: Performance['others']): Performance => ({ voicings: [{ part: '0:0', to: 'cells:bass' }], transpose: 0, tempo: 1, swing: 0.5, loop: true, others });
const lead = file([note(0, 0, 40, 0), note(0, 0, 43, 400)]);
const beat = file([note(0, 9, 36, 0), note(0, 9, 38, 96)]);

describe('a play’s parts of other scores (#350 step 5)', () => {
  it('lays the other score beside the play’s and voices its parts past the split', () => {
    const p = play([{ part: '0:9', score: 'beat', chain: { events: [], instrument: { to: 'cells:kit' }, audio: [] } }]);
    const a = accompanied(lead, p, (n) => (n === 'beat' ? beat : undefined));
    expect(a.file.notes.filter((n) => n.channel === 9).every((n) => n.track === 1)).toBe(true);
    expect(a.file.end).toBe(768);
    expect(a.performance.voicings).toEqual([
      { part: '0:0', to: 'cells:bass' },
      { part: '1:9', to: 'cells:kit' },
    ]);
  });

  it('voices each layer of an other part’s chain', () => {
    const layers = [
      { events: [], instrument: { to: 'cells:kit' }, audio: [] },
      { events: [], instrument: { to: 'ep133', voice: 'A' }, audio: [] },
    ];
    const a = accompanied(lead, play([{ part: '0:9', score: 'beat', chain: { events: [], layers, audio: [] } }]), () => beat);
    expect(a.performance.voicings.slice(1).map((v) => v.part)).toEqual(['1:9', '1:9']);
  });

  it('passes by a score it can’t have, and live parts', () => {
    const p = play([
      { part: '0:9', score: 'gone', chain: { events: [], instrument: { to: 'cells:kit' }, audio: [] } },
      { from: 'computer', chain: { events: [], instrument: { to: 'cells:lead' }, audio: [] } },
    ]);
    const a = accompanied(lead, p, () => undefined);
    expect(a.file).toBe(lead);
    expect(a.performance.voicings).toHaveLength(1);
  });
});
