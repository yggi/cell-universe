// The autochord on the event processor contract (decision 183): a key in, a chord of the scale out, live and over a score alike.
import { describe, expect, it } from 'vitest';
import type { MidiNote } from '../midi/smf';
import { AUTOCHORD, chordOf, overNotes, parametersOf, SCALES } from './processors';

const C_MAJOR = { tonic: 0, scale: SCALES.major!, tones: 3 };

describe('the autochord (decision 183)', () => {
  it('stacks the scale’s thirds on a key, the key its lowest, a key off the scale moved down onto it', () => {
    expect(chordOf(60, C_MAJOR)).toEqual([60, 64, 67]); // C
    expect(chordOf(62, C_MAJOR)).toEqual([62, 65, 69]); // Dm
    expect(chordOf(71, C_MAJOR)).toEqual([71, 74, 77]); // B°
    expect(chordOf(61, C_MAJOR)).toEqual([60, 64, 67]); // C#, off the scale: C
    expect(chordOf(67, { ...C_MAJOR, tones: 4 })).toEqual([67, 71, 74, 77]); // G7
    expect(chordOf(57, { tonic: 9, scale: SCALES.minor!, tones: 3 })).toEqual([57, 60, 64]); // Am in A minor
    expect(chordOf(60, { ...C_MAJOR, open: true })).toEqual([60, 67, 76]);
  });

  it('plays a chord for each key held, a tone two chords share sounding until both are let go', () => {
    const live = AUTOCHORD.live!(parametersOf(AUTOCHORD, {}));
    expect(live.take({ note: 60, velocity: 100, on: true })).toEqual([60, 64, 67].map((note) => ({ note, velocity: 100, on: true })));
    // A minor over C: A C E an octave up, none held
    expect(live.take({ note: 69, velocity: 90, on: true }).map((n) => n.note)).toEqual([69, 72, 76]);
    expect(live.take({ note: 64, velocity: 80, on: true }).map((n) => n.note)).toEqual([71]); // Em: E and G held already
    expect(live.take({ note: 60, velocity: 0, on: false }).map((n) => n.note)).toEqual([60]); // E and G stay for Em
    expect(live.take({ note: 64, velocity: 0, on: false }).map((n) => n.note)).toEqual([64, 67, 71]);
  });

  it('runs over a score as over keys: each note a chord as long as it', () => {
    const n = (key: number, tick: number, ticks: number): MidiNote => ({ track: 0, channel: 0, key, velocity: 100, tick, ticks });
    const out = overNotes(() => AUTOCHORD.live!(parametersOf(AUTOCHORD, { parameters: { chord: 'seventh' } })), [n(60, 0, 480), n(65, 480, 480)]);
    expect(out.map((m) => [m.key, m.tick, m.ticks])).toEqual([
      [60, 0, 480],
      [64, 0, 480],
      [67, 0, 480],
      [71, 0, 480],
      [65, 480, 480],
      [69, 480, 480],
      [72, 480, 480],
      [76, 480, 480],
    ]);
  });
});
