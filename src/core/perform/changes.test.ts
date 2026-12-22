import { describe, expect, it } from 'vitest';
import { stageChanges } from './changes';
import { withStrip } from './mix';
import { plainPerformance as plain } from './performance';

describe('what changed on a stage', () => {
  const was = plain([
    { part: '0:1', to: 'cells/bass', events: ['processors/arp'] },
    { part: '0:2', to: 'cells/lead' },
  ]);
  it('says nothing where nothing changed', () => {
    expect([...stageChanges(was, was)]).toEqual([]);
  });
  it('marks each thing that changed where it stands', () => {
    const now = withStrip(
      {
        ...was,
        tempo: 1.2,
        voicings: [
          { part: '0:1', to: 'cells/bass', knobs: { cutoff: 0.6 }, events: ['processors/arp', 'processors/chord'], eventValues: [{ rate: 8 }] },
          { part: '0:2', to: 'cells/pad' },
        ],
      },
      '0:2',
      { level: 0.5 },
    );
    expect([...stageChanges(now, was)].sort()).toEqual(
      ['events:0:1:processors/arp', 'events:0:1:processors/chord', 'mix:0:2', 'part:0:2', 'transport', 'voice:0:1:cells/bass', 'voice:0:2:cells/pad'].sort(),
    );
  });
  it('marks a chain a stage was taken off', () => {
    const now = { ...was, voicings: [{ part: '0:1', to: 'cells/bass' }, was.voicings[1]!] };
    expect([...stageChanges(now, was)]).toEqual(['chain:events:0:1']);
  });
});
