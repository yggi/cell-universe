import { describe, expect, it } from 'vitest';
import { stageColumns, featuresIn, treeOf, voicesIn } from './groups';
import type { GraphPart, StageGraphIn } from './stage-graph';

const feature = (name: string) => ({ name, title: name });
const voice = (title: string) => ({ title, heard: true });
const part = (id: string, more: Partial<GraphPart> = {}): GraphPart => ({
  id,
  label: `Part ${id}`,
  colour: '#111',
  from: { kind: 'score' },
  events: [],
  voices: [voice(`lead ${id}`)],
  audio: [],
  ...more,
});
const play: StageGraphIn = {
  every: [feature('transpose')],
  parts: [part('1', { audio: [feature('echo')] }), part('2', { events: [feature('chords')], voices: [voice('pad'), voice('piano')] })],
  mixed: true,
  main: [feature('compressor')],
};

describe('a play as a tree of groups', () => {
  it('is the group of its parts joined by the mixer, its own processors on each, its main chain', () => {
    const t = treeOf(play);
    expect(t.each).toMatchObject([{ kind: 'feature', signal: 'events', at: { chain: 'every', index: 0 } }]);
    expect(t.group).toMatchObject({ by: 'part', join: 'mixer', parts: [{ id: '1' }, { id: '2' }] });
    expect(t.after).toMatchObject([{ kind: 'feature', signal: 'audio', at: { chain: 'main', index: 0 } }]);
  });

  it('holds a part’s chain in the order its notes go, each feature with its place', () => {
    const [one, two] = treeOf(play).group.parts;
    expect(one!.steps.map((s) => s.kind)).toEqual(['voice', 'feature']);
    expect(featuresIn(one!.steps, 'audio')).toMatchObject([{ feature: { name: 'echo' }, at: { chain: 'audio', part: '1', index: 0 } }]);
    expect(featuresIn(two!.steps, 'events')).toMatchObject([{ feature: { name: 'chords' }, at: { chain: 'events', part: '2', index: 0 } }]);
  });

  it('reads a part on several voices as a group of its own, its notes copied to each', () => {
    const steps = treeOf(play).group.parts[1]!.steps;
    expect(steps[1]).toMatchObject({ kind: 'group', group: { by: 'copy', join: 'mixer', parts: [{ id: '2/0' }, { id: '2/1' }] } });
    expect(voicesIn(steps).map((v) => v.title)).toEqual(['pad', 'piano']);
  });

  it('has no join where its parts are mixed elsewhere', () => {
    expect(treeOf({ ...play, mixed: false }).group.join).toBeUndefined();
  });
});

describe('a play’s parts as columns', () => {
  it('are the score’s, then the audio ones, then the live ones, each a colour of its own', () => {
    const c = stageColumns(
      [
        { id: '0:0', label: 'Bass' },
        { id: '0:1', label: 'Lead' },
      ],
      ['Guitar'],
      ['Keys'],
    );
    expect(c.map((x) => [x.id, x.label, x.at])).toEqual([
      ['0:0', 'Bass', 0],
      ['0:1', 'Lead', 1],
      ['audio:Guitar', 'Guitar', 2],
      ['live:Keys', 'Keys', 3],
    ]);
    expect(new Set(c.map((x) => x.colour)).size).toBe(4);
  });

  it('draws a score of one part in the accent', () => {
    expect(stageColumns([{ id: '0:0', label: 'Lead' }], [], ['Keys']).map((x) => x.colour === 'var(--accent)')).toEqual([true, false]);
  });
});
