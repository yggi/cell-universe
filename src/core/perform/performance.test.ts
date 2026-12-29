import { describe, expect, it } from 'vitest';
import { readEntry } from '../format/library';
import { readPage, writePage } from '../format/page';
import { onPanel, PANEL_KEY } from '../format/play';
import { intervalName, performanceFrontmatter, performanceOf, performanceParameters, plainPerformance, samePerformance } from './performance';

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

  it('is kept as a play, its source the score, a part on two voices its layers, and read back as it was (decision 184)', () => {
    const text = writePage({ frontmatter: performanceFrontmatter('Band, live', '2026-12-07T12:00:00Z', 'scores/seed/band-a-minor', p), body: '' });
    const read = readEntry('processors/band-live', text);
    if (!('page' in read)) throw new Error('not a page');
    expect(read.page).toMatchObject({ kind: 'play', tags: ['performance'], source: { page: 'scores/seed/band-a-minor' } });
    expect(read.page.meta.parts).toEqual([
      {
        part: '0:0',
        chain: {
          layers: [
            { instrument: { to: '[[devices/circuit-tracks]]', voice: 'synth1' } },
            // (its transposition a feature of its chain, decision 186)
            { events: [{ page: '[[processors/seed/transpose]]', values: { shift: 12 } }], instrument: { to: '[[instruments/seed/soft-pad]]', knobs: { cutoff: 0.25, attack: 1 } } },
          ],
        },
      },
      { part: '0:9', chain: { instrument: { to: '[[devices/ep-133]]', voice: 'ep133:A' } } },
    ]);
    // the whole play's transposition the first of its own features, run on each part (decision 186)
    expect(read.page.meta.events).toEqual([{ page: '[[processors/seed/transpose]]', values: { shift: -5 } }]);
    expect(read.page.meta.transpose).toBeUndefined();
    // version 7's page reads the same
    expect(performanceOf({ parameters: performanceParameters(p) })).toEqual(p);
    expect(performanceOf(read.page.meta)).toEqual(p);
    expect(samePerformance(performanceOf(read.page.meta), p)).toBe(true);
  });

  it('names the setup it is performed with, as a link, and passes by one that is no link (decision 129)', () => {
    const q = { ...p, setup: 'setups/studio' };
    const fm = performanceFrontmatter('Band, live', '2026-12-09T12:00:00Z', 'scores/seed/band-a-minor', q);
    expect(fm.setup).toBe('[[setups/studio]]');
    expect(performanceOf(fm)).toEqual(q);
    expect(samePerformance(performanceOf(fm), p)).toBe(false);
    expect(performanceOf({ parameters: { setup: 'studio' } }).setup).toBeUndefined();
  });

  it('names a processor a part goes through, as a link, and passes by one that is no link (#272)', () => {
    const q = { ...p, voicings: [{ part: '0:0', to: 'instruments/seed/saw-bass', through: 'processors/seed/arpeggio-in-cells' }] };
    const fm = performanceFrontmatter('Band, arpeggiated', '2026-12-13T12:00:00Z', 'scores/seed/band-a-minor', q);
    expect((fm.parts as { chain: { events: string[] } }[])[0]!.chain.events).toEqual(['[[processors/seed/arpeggio-in-cells]]']);
    expect(performanceOf(fm)).toEqual(q);
    expect(samePerformance(performanceOf(fm), { ...q, voicings: [{ part: '0:0', to: 'instruments/seed/saw-bass' }] })).toBe(false);
    expect(performanceOf({ parameters: { voices: [{ part: '0:0', to: 'x', through: 'arp' }] } }).voicings[0]!.through).toBeUndefined();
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

  it('keeps a device voice’s choices as the device labels them, a number where the label is one (decision 119)', () => {
    const meta = {
      parameters: {
        voices: [
          {
            part: '0:2',
            to: 'devices/circuit-tracks#synth2',
            knobs: { synth2_cutoff: 0.4 },
            chosen: { synth2_patch: 6, osc_type: 'saw', named: '12', 'no way': 3, half: 1.5, empty: ' ' },
          },
        ],
      },
    };
    const got = performanceOf(meta);
    expect(got.voicings[0]!.chosen).toEqual({ synth2_patch: 6, osc_type: 'saw', named: 12 });
    // written as it was read
    const written = performanceFrontmatter('A', '2026-12-09', 'scores/a', got);
    expect((written.parts as { chain: { instrument: { chosen?: unknown } } }[])[0]!.chain.instrument.chosen).toEqual({ synth2_patch: 6, osc_type: 'saw', named: 12 });
    expect(performanceOf(written)).toEqual(got);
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

describe('a play’s features on the front panel (decision 190 step 6, format 11)', () => {
  it('keeps each toggle through its page and back', () => {
    const p = {
      ...plainPerformance([
        {
          part: '0:0',
          to: 'instruments/seed/saw-bass',
          through: 'processors/seed/arpeggiator',
          eventValues: [{ [PANEL_KEY]: true }],
          audio: ['processors/seed/tape-echo'],
          audioValues: [{ time: 0.3, [PANEL_KEY]: true }],
        },
      ]),
      events: ['processors/seed/chords'],
      eventValues: [{ [PANEL_KEY]: true }],
    };
    const fm = performanceFrontmatter('A', '2026-12-21T00:00:00Z', 'scores/a', p);
    const text = writePage({ frontmatter: fm, body: '' });
    expect(text.match(/panel: true/g)?.length).toBe(3);
    const page = readPage(text);
    if ('problems' in page) throw new Error('unread');
    const back = performanceOf(page.frontmatter);
    expect(onPanel(back.eventValues?.[0])).toBe(true);
    expect(onPanel(back.voicings[0]!.eventValues?.[0])).toBe(true);
    expect(back.voicings[0]!.audioValues?.[0]).toEqual({ time: 0.3, [PANEL_KEY]: true });
  });
});
