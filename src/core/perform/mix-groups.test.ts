import { describe, expect, it } from 'vitest';
import { CROSSOVER_FEATURE, newSoundGroup, soundGroupValues, withBand, withBandEdge, type SoundGroup } from '../audio/crossover';
import type { MixGroup } from '../format/play';
import { stageColumns } from './groups';
import { mixed, silentIn, withStrip } from './mix';
import {
  canGroup,
  groupTakes,
  groupTogether,
  groupedOrder,
  groupsAround,
  mixGroupsOf,
  mixShape,
  putInGroup,
  renameGroup,
  withGroupAudio,
  withGroupStrip,
  withMix,
  withoutGroup,
} from './mix-groups';
import { performanceFrontmatter, performanceOf, performanceParameters, type Performance } from './performance';

const play: Performance = {
  voicings: [
    { part: '0:0', to: 'instruments/kick' },
    { part: '1:1', to: 'instruments/bass' },
    { part: '2:2', to: 'instruments/hats' },
    { part: '3:3', to: 'browser' },
  ],
  transpose: 0,
  tempo: 1,
  swing: 0.5,
  loop: true,
  names: { '0:0': 'Kick' },
};
const NAMES = ['Kick', '1:1', '2:2', '3:3'];
const bus = groupTogether(play, 'Kick', '2:2', NAMES, 'Drum bus');

describe('parts mixed in groups (decision 193 step 5)', () => {
  it('is made of two parts, and read back from the page it is written on', () => {
    expect(mixGroupsOf(bus)).toEqual([{ name: 'Drum bus', parts: ['Kick', '2:2'], audio: [] }]);
    const p = withGroupAudio(withGroupStrip(bus, 'Drum bus', { level: 0.7, pan: -0.25 }), 'Drum bus', ['processors/seed/compressor'], [{ amount: 3 }]);
    expect(performanceFrontmatter('t', '', 'scores/x', p).mix).toEqual({
      groups: [{ name: 'Drum bus', parts: ['Kick', '2:2'], level: 0.7, pan: -0.25, audio: [{ page: '[[processors/seed/compressor]]', values: { amount: 3 } }] }],
    });
    expect(performanceOf(performanceFrontmatter('t', '', 'scores/x', p)).mix?.groups).toEqual(mixGroupsOf(p));
    expect(performanceOf({ parameters: performanceParameters(p) }).mix?.groups).toEqual(mixGroupsOf(p));
  });

  it('takes a part in and out, and is gone when one is left', () => {
    const three = putInGroup(bus, '1:1', 'Drum bus');
    expect(mixGroupsOf(three)[0]!.parts).toEqual(['Kick', '2:2', '1:1']);
    expect(mixGroupsOf(putInGroup(three, 'Kick', undefined))[0]!.parts).toEqual(['2:2', '1:1']);
    expect(putInGroup(bus, 'Kick', undefined).mix).toBeUndefined();
  });

  it('stands in another, no deeper than groups go and never in itself', () => {
    const outer = groupTogether(bus, 'Drum bus', '1:1', NAMES);
    expect(groupsAround(mixGroupsOf(outer), 'Kick').map((g) => g.name)).toEqual(['Drum bus', 'Group']);
    expect(groupTakes(outer, 'Drum bus', 'Group')).toBe(false);
    expect(canGroup(outer, 'Kick', '3:3')).toBe(false);
    // (the one within taken away: its parts to the one around)
    expect(mixGroupsOf(withoutGroup(outer, 'Drum bus')).map((g) => g.parts)).toEqual([['Kick', '2:2', '1:1']]);
    expect(mixGroupsOf(renameGroup(outer, 'Drum bus', 'Beat', NAMES)).map((g) => g.parts)).toEqual([
      ['Kick', '2:2'],
      ['Beat', '1:1'],
    ]);
    expect(renameGroup(outer, 'Drum bus', 'Kick', NAMES)).toBe(outer);
  });

  it('passes by groups on a page that hold themselves, share a part or hold one alone', () => {
    const read = (groups: unknown) => performanceOf({ kind: 'play', parts: [], mix: { groups } } as never).mix?.groups?.map((g: MixGroup) => [g.name, g.parts]);
    expect(
      read([
        { name: 'A', parts: ['B', 'x'] },
        { name: 'B', parts: ['A', 'y'] },
      ])?.length ?? 0,
    ).toBeLessThan(2);
    expect(
      read([
        { name: 'A', parts: ['x', 'y'] },
        { name: 'B', parts: ['y', 'z'] },
      ]),
    ).toEqual([['A', ['x', 'y']]]);
  });

  it('is silent where muted, keeps its parts heard where soloed, and lays its level on this browser’s voices alone', () => {
    expect(silentIn(withGroupStrip(bus, 'Drum bus', { mute: true }), 'Kick')).toBe(true);
    const solo = withGroupStrip(bus, 'Drum bus', { solo: true });
    expect(NAMES.map((n) => silentIn(solo, n))).toEqual([false, true, false, true]);
    const p = withGroupStrip(withStrip(putInGroup(bus, '3:3', 'Drum bus'), '3:3', { level: 0.5 }), 'Drum bus', { level: 0.5 });
    expect(mixed(p).voicings.map((v) => v.level)).toEqual([undefined, undefined, undefined, 0.25]);
    expect(mixed(p, true).voicings.map((v) => v.level)).toEqual([0.5, undefined, 0.5, 0.25]);
  });

  it('keeps its groups as a strip moves or the main chain changes, and says when it must play again', () => {
    const p = withMix(withStrip(bus, '1:1', { level: 0.4 }), { main: ['processors/x'] });
    expect(mixGroupsOf(p)).toEqual(mixGroupsOf(bus));
    expect(mixShape(withStrip(bus, '1:1', { level: 0.4 }))).toBe(mixShape(withGroupStrip(bus, 'Drum bus', { level: 0.2 })));
    expect(mixShape(p)).not.toBe(mixShape(bus));
  });

  it('brings its parts together where the first stands, in the colours they had', () => {
    expect(groupedOrder(NAMES, (x) => x, mixGroupsOf(bus))).toEqual(['Kick', '2:2', '1:1', '3:3']);
    const outer = groupTogether(bus, 'Drum bus', '3:3', NAMES);
    expect(groupedOrder(NAMES, (x) => x, mixGroupsOf(outer))).toEqual(['Kick', '2:2', '3:3', '1:1']);
    const scored = NAMES.map((id) => ({ id, label: id }));
    const was = stageColumns(scored);
    const now = stageColumns(scored, [], [], mixGroupsOf(bus), (id) => id);
    expect(now.map((c) => [c.id, c.at])).toEqual([
      ['Kick', 0],
      ['2:2', 1],
      ['1:1', 2],
      ['3:3', 3],
    ]);
    for (const c of now) expect(c.colour).toBe(was.find((x) => x.id === c.id)!.colour);
  });
  it('has a Crossover’s parts in the shape of a mix, not where its edges stand', () => {
    const main = (g: SoundGroup) => mixShape(withMix(play, { main: [CROSSOVER_FEATURE], mainValues: [soundGroupValues(g)] }));
    const g = newSoundGroup();
    expect(main(withBandEdge(g, 0, 900))).toBe(main(g));
    expect(main(withBand(g))).not.toBe(main(g));
  });
});
