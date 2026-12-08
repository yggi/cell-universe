import { describe, expect, it } from 'vitest';
import { readEntry } from '../format/library';
import { writePage } from '../format/page';
import { intervalName, performanceFrontmatter, performanceOf, plainPerformance, samePerformance } from './performance';

describe('a performance (decision 069)', () => {
  const p = {
    ...plainPerformance([
      { part: '0:0', to: 'devices/circuit-tracks#synth1' },
      { part: '0:0', to: 'instruments/seed/soft-pad', transpose: 12, knobs: { cutoff: 0.25, attack: 1 } },
      { part: '0:9', to: 'devices/ep-133#ep133:A' },
    ]),
    transpose: -5,
    tempo: 1.25,
    loop: true,
  };

  it('is kept as a processor page of engine perform, its source the score, and read back as it was', () => {
    const text = writePage({ frontmatter: performanceFrontmatter('Band, live', '2026-12-07T12:00:00Z', 'scores/seed/band-a-minor', p), body: '' });
    const read = readEntry('processors/band-live', text);
    if (!('page' in read)) throw new Error('not a page');
    expect(read.page).toMatchObject({ kind: 'processor', engine: 'perform', stream: 'events', tags: ['performance'], source: { page: 'scores/seed/band-a-minor' } });
    expect(performanceOf(read.page.meta)).toEqual(p);
    expect(samePerformance(performanceOf(read.page.meta), p)).toBe(true);
  });

  it('passes by what is no voicing, and keeps numbers in range', () => {
    const got = performanceOf({
      parameters: {
        transpose: 99,
        tempo: 'fast',
        swing: 0.9,
        voices: [
          { part: 'x', to: 'browser' },
          { part: '1:2', to: '' },
          { part: '1:2', to: 'browser', transpose: 3.4 },
        ],
      },
    });
    expect(got).toEqual({ voicings: [{ part: '1:2', to: 'browser', transpose: 3 }], transpose: 48, tempo: 1, swing: 0.75, loop: false });
  });

  it('keeps a voice’s knobs as shares from 0 to 1 by a word, and passes by what isn’t one (decision 105)', () => {
    const got = performanceOf({
      parameters: {
        voices: [
          { part: '0:1', to: 'instruments/seed/saw-bass', knobs: { cutoff: 1.5, res: -1, 'no way': 0.5, echo: 'x', tone: 0.12345 } },
          { part: '0:2', to: 'browser', knobs: [1] },
        ],
      },
    });
    expect(got.voicings).toEqual([
      { part: '0:1', to: 'instruments/seed/saw-bass', knobs: { cutoff: 1, res: 0, tone: 0.123 } },
      { part: '0:2', to: 'browser' },
    ]);
  });

  it('names a transposition', () => {
    expect([0, 7, -5, 12, -12, 16, 24, -1].map(intervalName)).toEqual([
      'as written',
      'a fifth up',
      'a fourth down',
      'an octave up',
      'an octave down',
      'an octave and a major third up',
      'two octaves up',
      'a minor second down',
    ]);
  });
});
