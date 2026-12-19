import { describe, expect, it } from 'vitest';
import { plainPerformance } from './performance';
import { eventsOfVoicing, rigOf } from './rig';

const knows = {
  title: (p: string) => ({ 'processors/arp': 'Arp', 'processors/chord': 'Chord', 'processors/seq': 'Seq', 'processors/echo': 'Echo', 'scores/x': 'X' })[p],
  isEvents: (p: string) => ['processors/arp', 'processors/chord', 'processors/seq'].includes(p),
};

describe('a play’s rig', () => {
  it('runs a part through every event processor of its chain, in order', () => {
    const r = rigOf(plainPerformance([{ part: '0:1', to: 'browser', through: 'processors/chord', events: ['processors/chord', 'processors/arp'] }]), knows);
    expect(r.lanes[0]).toEqual({ at: 0, part: '0:1', events: ['processors/chord', 'processors/arp'], to: 'browser', audio: [] });
    expect(r.problems).toEqual([]);
    expect(eventsOfVoicing({ part: '0:1', to: 'browser', through: 'processors/arp' })).toEqual(['processors/arp']);
    expect(eventsOfVoicing({ part: '0:1', to: 'browser' })).toEqual([]);
  });

  it('leaves out what can’t run and says why, once', () => {
    const r = rigOf(
      plainPerformance([
        { part: '0:1', to: 'browser', events: ['processors/gone', 'scores/x', 'processors/arp', 'processors/seq'] },
        { part: '0:2', to: 'browser', audio: ['processors/echo'] },
        { part: '0:3', to: 'browser', audio: ['processors/echo'] },
      ]),
      knows,
    );
    expect(r.lanes[0]!.events).toEqual(['processors/arp']);
    expect(r.problems).toEqual([
      '0:1 names 4 processors of events: the first 3 play',
      'processors/gone is not in the library: 0:1 plays without it',
      'X is no processor of events: 0:1 plays without it',
      "Echo: a part's processors of audio are kept, not played yet",
    ]);
    expect(r.lanes[1]!.audio).toEqual(['processors/echo']);
  });
});
