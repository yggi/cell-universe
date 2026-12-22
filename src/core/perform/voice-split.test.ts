import { describe, expect, it } from 'vitest';
import type { MidiNote } from '../midi/smf';
import { withEdge } from '../events/arrange';
import { performanceFrontmatter, performanceOf, performanceParameters, type Performance } from './performance';
import { rigOf } from './rig';
import { notesForVoice, settledSplits, splitVoicesBy, voiceSplitOf, withVoiceSplit } from './voice-split';

const note = (key: number): MidiNote => ({ tick: 0, ticks: 10, key, velocity: 100, channel: 0, track: 0 });
const notes = [36, 59, 60, 84].map(note);
const play: Performance = {
  voicings: [
    { part: '0:0', to: 'instruments/bass', through: 'processors/arp' },
    { part: '0:0', to: 'instruments/piano', through: 'processors/arp', transpose: 12 },
    { part: '1:1', to: 'browser' },
  ],
  transpose: 0,
  tempo: 1,
  swing: 0.5,
  loop: false,
};
const split = splitVoicesBy(play, '0:0', 'range');
const keys = (p: Performance) => p.voicings.map((v) => notesForVoice(p, v, notes).map((n) => n.key));

describe('a part’s notes split over its voices (decision 193 step 5)', () => {
  it('copies them to each until it is split, then gives each its own', () => {
    expect(keys(play)).toEqual([
      [36, 59, 60, 84],
      [36, 59, 60, 84],
      [36, 59, 60, 84],
    ]);
    expect(keys(split)).toEqual([
      [36, 59],
      [60, 84],
      [36, 59, 60, 84],
    ]);
    expect(keys(splitVoicesBy(split, '0:0', 'copy'))).toEqual(keys(play));
  });

  it('is written as its chain’s split over its layers, and read back', () => {
    const fm = performanceFrontmatter('t', '', 'scores/x', split);
    expect((fm.parts as { chain: unknown }[])[0]!.chain).toEqual({
      events: ['[[processors/arp]]'],
      split: { engine: 'arrange', values: { by: 'range', at: [60] } },
      layers: [
        { instrument: { to: '[[instruments/bass]]' } },
        { events: [{ page: '[[processors/seed/transpose]]', values: { shift: 12 } }], instrument: { to: '[[instruments/piano]]' } },
      ],
    });
    expect(performanceOf(fm).voicings).toEqual(split.voicings);
    expect(performanceOf(fm).splits).toEqual(split.splits);
    const kept = performanceOf({ parameters: performanceParameters(split) });
    expect([kept.voicings, kept.splits]).toEqual([split.voicings, split.splits]);
  });

  it('keeps what a page runs before the split apart from what a layer runs after it', () => {
    const p = performanceOf({
      kind: 'play',
      parts: [
        {
          part: '0:0',
          chain: {
            events: ['[[processors/a]]'],
            split: { engine: 'arrange', values: { by: 'range', at: [60] } },
            layers: [{ events: ['[[processors/b]]'], instrument: { to: 'computer' } }, { instrument: { to: '[[instruments/piano]]' } }],
          },
        },
      ],
    } as never);
    expect(p.voicings.map((v) => [v.events ?? v.through, v.zone, v.splitAfter])).toEqual([
      [['processors/a', 'processors/b'], 0, 1],
      ['processors/a', 1, undefined],
    ]);
    const lanes = rigOf({ ...p, events: ['processors/own'] }, { title: (x) => (x === 'processors/own' ? undefined : x), isEvents: () => true }).lanes;
    expect(lanes.map((l) => [l.events, l.splitAfter])).toEqual([
      [['processors/a', 'processors/b'], 1],
      [['processors/a'], undefined],
    ]);
  });

  it('fits the voices as they come and go', () => {
    const moved = withVoiceSplit(split, '0:0', withEdge(voiceSplitOf(split, '0:0')!, 0, 50));
    const three = settledSplits({ ...moved, voicings: [...moved.voicings, { part: '0:0', to: 'browser' }] });
    expect(three.voicings.filter((v) => v.part === '0:0').map((v) => v.zone)).toEqual([0, 1, 2]);
    expect(voiceSplitOf(three, '0:0')!.at[0]).toBe(50);
    // (the lowest gone: the next takes the bottom, the edge above it kept)
    const two = settledSplits({ ...three, voicings: three.voicings.slice(1) });
    expect(two.voicings.filter((v) => v.part === '0:0').map((v) => v.zone)).toEqual([0, 1]);
    expect(voiceSplitOf(two, '0:0')!.at).toEqual([voiceSplitOf(three, '0:0')!.at[1]]);
    const one = settledSplits({ ...split, voicings: split.voicings.slice(1) });
    expect(one.splits).toBeUndefined();
    expect(one.voicings[0]!.zone).toBeUndefined();
  });
});
