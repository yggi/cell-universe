import { describe, expect, it } from 'vitest';
import { audioInWords, audioPartName, audioPartsOf, silentScore, withAudioParts } from './audio-parts';
import { performanceFrontmatter, performanceOf, plainPerformance } from './performance';

describe('a play’s audio parts (decisions 185 step 7, 186)', () => {
  it('adds, names and keeps them among its other parts, written and read back as a play is', () => {
    let p = withAudioParts(plainPerformance([{ part: '0:0', to: 'saw' }]), [
      { name: 'Audio 1', audio: { recording: 'recordings/seed/breakbeat' }, features: ['processors/seed/tape-echo'], values: [{ delay: 0.25 }] },
    ]);
    expect(audioPartName(p)).toBe('Audio 2');
    p = withAudioParts(p, [...audioPartsOf(p), { name: 'Audio 2', audio: { input: [1, 2] }, features: [] }]);
    const back = performanceOf(performanceFrontmatter('X', '2026-12-20', 'scores/x', p));
    expect(audioPartsOf(back)).toEqual(audioPartsOf(p));
    expect(audioPartsOf(withAudioParts(back, []))).toEqual([]);
  });

  it('says what each plays', () => {
    expect(audioInWords({ recording: 'recordings/a' }, () => 'A loop')).toBe('A loop');
    expect(audioInWords({ input: [1, 2] }, String)).toBe('input 1+2');
  });

  it('keeps time with no score: bars of silence', () => {
    const f = silentScore(4, 120);
    expect(f.notes).toEqual([]);
    expect(f.end / f.ppq / 2).toBe(8); // (16 beats at 120 BPM, 8 s)
  });
});
