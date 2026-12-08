import { describe, expect, it } from 'vitest';
import type { Features } from '../audio/features';
import { cleanTitle, soundWord, suggestFor, suggestNames, tagsOfTitle, uniqueTitle } from './naming';

const f = (o: Partial<Features>): Features => ({
  seconds: 1,
  peakDb: -3,
  loudnessDb: -12,
  attackMs: 100,
  fallDb: 3,
  tailDb: -10,
  sustain: 0.8,
  centroidHz: 1000,
  flatness: 0.1,
  lowShare: 0.1,
  clarity: 0.5,
  slopeDb: -3,
  clips: 0,
  ...o,
});
const kick = f({ attackMs: 2, fallDb: 40, tailDb: -60, seconds: 0.4, lowShare: 0.7, centroidHz: 120, sustain: 0.1 });

describe('names and tags suggested (decision 084)', () => {
  it('names a sound by its role and its note', () => {
    expect(soundWord(kick)?.word).toBe('kick');
    expect(soundWord(f({ pitchHz: 110, lowShare: 0.6 }))?.word).toBe('bass a2');
    expect(soundWord(f({ pitchHz: 440, seconds: 3 }))?.word).toBe('pad a4');
    expect(soundWord(f({ pitchHz: 440, attackMs: 3, fallDb: 30, flatness: 0.02 }))?.word).toBe('pluck a4');
    expect(soundWord(f({ flatness: 0.01 }))).toBeUndefined();
  });

  it("cleans a file's name and makes a title unique", () => {
    expect(cleanTitle('Kick_01-final.wav')).toBe('Kick 01 final');
    expect(cleanTitle('TRACK05_ST_01.WAV')).toBe('TRACK05 ST 01');
    expect(uniqueTitle('beat', ['Beat', 'beat 2'])).toBe('beat 3');
  });

  it("finds the tags a name's words mean, and a tempo", () => {
    expect(tagsOfTitle('BD_808 Loop 120bpm').map((s) => s.tag)).toEqual(['bpm/120', 'kick', 'drum', 'bass', 'loop']);
    expect(tagsOfTitle('hh2 open').map((s) => s.tag)).toEqual(['hat', 'drum']);
    expect(tagsOfTitle('Rehearsal')).toEqual([]);
  });

  it('suggests titles from what a page is part of, its sound and its name, the likeliest first', () => {
    expect(suggestNames(kick, { base: 'beat', index: 2, taken: ['kick'] }).map((s) => s.title)).toEqual(['beat 2 kick', 'kick 2', 'beat 2']);
    expect(suggestNames(kick, { title: 'take 12:01:02' }).map((s) => s.title)).toEqual(['kick']);
    expect(suggestNames(undefined, { title: 'Snare_Tight.wav' }).map((s) => s.title)).toEqual(['Snare Tight']);
    const both = suggestFor(kick, { title: 'kick hard.wav' });
    expect(both.names.map((s) => s.title)).toEqual(['kick', 'kick hard']);
    expect(both.tags.filter((t) => t.tag === 'kick')).toHaveLength(1);
  });
});
