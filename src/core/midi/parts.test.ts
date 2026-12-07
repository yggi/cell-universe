import { describe, expect, it } from 'vitest';
import type { MidiNote } from './smf';
import { notesOfPart, scorePartsOf } from './parts';

const n = (track: number, channel: number, key: number): MidiNote => ({ track, channel, key, velocity: 100, tick: 0, ticks: 24 });

describe('a score’s parts (decision 069)', () => {
  it('parts a file of one track by channel, drums said', () => {
    const p = scorePartsOf({ tracks: [{ name: 'The file’s title', notes: 3 }], notes: [n(0, 0, 60), n(0, 9, 36), n(0, 0, 64)] });
    expect(p.map((x) => [x.id, x.label, x.drums, x.notes, x.range])).toEqual([
      ['0:0', 'Channel 1', false, 2, [60, 64]],
      ['0:9', 'Drums', true, 1, [36, 36]],
    ]);
  });

  it('names a part by its track, its channel added where a track has more than one', () => {
    expect(scorePartsOf({ tracks: [{ notes: 0 }, { name: 'Bass', notes: 1 }, { name: 'Keys', notes: 1 }], notes: [n(1, 1, 40), n(2, 0, 60)] }).map((x) => x.label)).toEqual([
      'Bass',
      'Keys',
    ]);
    expect(scorePartsOf({ tracks: [{ name: 'All', notes: 2 }, { notes: 1 }], notes: [n(0, 0, 60), n(0, 9, 36), n(1, 2, 50)] }).map((x) => x.label)).toEqual([
      'All, channel 1',
      'All, drums',
      'Track 2, channel 3',
    ]);
  });

  it('gives a part’s notes', () => {
    expect(notesOfPart([n(0, 0, 60), n(0, 9, 36), n(1, 0, 61)], { track: 0, channel: 0 }).map((x) => x.key)).toEqual([60]);
  });
});
