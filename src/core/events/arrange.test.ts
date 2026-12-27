import { describe, expect, it } from 'vitest';
import { chainFeaturesOf, featuresYaml, GROUP_KEY, onPanel } from '../format/play';
import { linkedPage, linkTo } from '../format/library';
import type { MidiNote } from '../midi/smf';
import { performanceFrontmatter, performanceOf, performanceParameters, plainPerformance } from '../perform/performance';
import { addInSlot } from '../perform/use-in-play';
import { rigOf } from '../perform/rig';
import {
  ARRANGE_FEATURE,
  arrangeNotes,
  edgesFor,
  groupBy,
  groupOf,
  groupOfPage,
  groupPage,
  groupValues,
  mergeNotes,
  newGroup,
  pagesOfGroup,
  takesWords,
  withDrum,
  withEdge,
  withoutPart,
  withPart,
  withPartFeatures,
} from './arrange';
import { MERGE_EVENTS, overNotes } from './processors';

const note = (key: number, tick: number, ticks = 10, velocity = 100): MidiNote => ({ track: 0, channel: 0, key, velocity, tick, ticks });
const plain = (ns: readonly MidiNote[]) => ns.map((n) => [n.key, n.tick, n.ticks, n.velocity]);
const LINKED = (t: string) => linkedPage(t);

/** A chain's feature as a page writes a group. */
const WRITTEN = {
  split: { engine: 'arrange', values: { by: 'range', at: [60] } },
  parts: [{}, { events: ['[[processors/arp]]', { engine: 'merge', values: { atOnce: 'newest' } }] }],
  join: { engine: 'merge', values: { same: 'once', atOnce: 'all' } },
};

describe('Arrange (decision 193 step 4)', () => {
  const notes = [note(36, 0), note(59, 0, 10, 40), note(60, 5), note(84, 9, 10, 120)];
  it('gives every note to exactly one part, an edge the first key of the part above it', () => {
    const g = newGroup();
    expect(arrangeNotes(g, notes).map((p) => p.map((n) => n.key))).toEqual([
      [36, 59],
      [60, 84],
    ]);
    const three = withPart(g);
    expect(three.at).toEqual([60, 94]);
    expect(arrangeNotes(three, notes).flat()).toHaveLength(notes.length);
  });
  it('splits by how hard a note is struck, and copies every note to every part', () => {
    expect(arrangeNotes(groupBy(newGroup(), 'velocity'), notes).map((p) => p.map((n) => n.key))).toEqual([[59], [36, 60, 84]]);
    expect(arrangeNotes(groupBy(newGroup(), 'copy'), notes)).toEqual([notes, notes]);
  });
  it('splits by drum, the last part taking every drum no other names', () => {
    const g = withDrum(withDrum(newGroup(true), 36, 0), 38, 0);
    expect(arrangeNotes(g, [note(36, 0), note(42, 0), note(38, 5)]).map((p) => p.map((n) => n.key))).toEqual([[36, 38], [42]]);
    // (given to the last part: no other names it)
    expect(withDrum(g, 36, 1).drums).toEqual([[38]]);
  });
  it('keeps its edges rising, one fewer than its parts, whatever a page says', () => {
    expect(edgesFor([], 2)).toEqual([60]);
    expect(edgesFor([90, 30, 30, 200, 0], 3)).toEqual([30, 90]);
    for (const given of [[127], [126, 127], [1]]) {
      const all = edgesFor(given, 8);
      expect(all).toHaveLength(7);
      expect(all.every((x, i) => x > (all[i - 1] ?? 0) && x < 128)).toBe(true);
    }
    const g = withPart(newGroup());
    expect(withEdge(g, 0, 127).at).toEqual([93, 94]);
    expect(withoutPart(g, 0).at).toEqual([94]);
    expect(withoutPart(g, 2).at).toEqual([60]);
    expect(withoutPart(newGroup(), 0).parts).toHaveLength(2);
  });
  it('says what each part takes', () => {
    const name = (n: number) => `k${n}`;
    expect([0, 1, 2].map((i) => takesWords(withPart(newGroup()), i, name, name))).toEqual(['below k60', 'k60 to k93', 'k94 and up']);
    expect(takesWords(withDrum(newGroup(true), 36, 0), 0, name, () => 'kick')).toBe('kick');
  });
});

describe('Merge', () => {
  it('strikes a key once that two parts strike together, as long and as hard as the most of them', () => {
    expect(plain(mergeNotes([[note(60, 0, 10, 50)], [note(60, 0, 20, 40)]], { same: 'once', atOnce: 'all' }))).toEqual([[60, 0, 20, 50]]);
    expect(mergeNotes([[note(60, 0)], [note(60, 0)]], { same: 'both', atOnce: 'all' })).toHaveLength(2);
  });
  it('strikes a key again while it sounds: the first ends there, and nothing hangs past the longest', () => {
    expect(plain(mergeNotes([[note(60, 0, 40)], [note(60, 10, 5)]], { same: 'once', atOnce: 'all' }))).toEqual([
      [60, 0, 10, 100],
      [60, 10, 30, 100],
    ]);
  });
  it('lets the newest note alone sound, the highest of those struck together', () => {
    expect(plain(mergeNotes([[note(48, 0, 40), note(55, 0, 40)], [note(60, 10, 5)]], { same: 'once', atOnce: 'newest' }))).toEqual([
      [55, 0, 10, 100],
      [60, 10, 5, 100],
    ]);
  });
  it('plays keys live by the same rules: nothing is left sounding', () => {
    for (const values of [{}, { same: 'both' }, { atOnce: 'newest' }] as Record<string, string>[]) {
      const out = overNotes(() => MERGE_EVENTS.live!(values), [note(60, 0, 40), note(60, 10, 5), note(64, 12, 10)]);
      expect(Math.max(...out.map((n) => n.tick + n.ticks))).toBeLessThanOrEqual(40);
      expect(out.length).toBeGreaterThan(1);
    }
  });
});

describe('a group on a chain (format 12)', () => {
  it('is read from `split`, `parts` and `join`, and written back as it was', () => {
    const st = chainFeaturesOf([WRITTEN, '[[processors/seq]]'], LINKED);
    expect(st.features).toEqual([ARRANGE_FEATURE, 'processors/seq']);
    const g = groupOf(st.values![0]);
    expect(g.parts.map((p) => p.features)).toEqual([[], ['processors/arp', 'engine:merge']]);
    expect(pagesOfGroup(g)).toEqual(['processors/arp']);
    expect(featuresYaml(st.features, st.values)).toEqual([WRITTEN, '[[processors/seq]]']);
    expect(groupValues(g, st.values![0])).toEqual(st.values![0]);
  });
  it('keeps its place on the front panel beside its parts, and holds a group in a part', () => {
    const st = chainFeaturesOf([{ ...WRITTEN, parts: [{ events: [WRITTEN] }, {}], panel: true }], LINKED);
    expect(onPanel(st.values![0])).toBe(true);
    expect(pagesOfGroup(groupOf(st.values![0]))).toEqual(['processors/arp']);
    expect(featuresYaml(st.features, st.values)).toEqual([{ ...WRITTEN, parts: [{ events: [WRITTEN] }, {}], panel: true }]);
  });
  it('is passed by where it can’t be read: one part, another split, too deep', () => {
    expect(chainFeaturesOf([{ ...WRITTEN, parts: [{}] }], LINKED).features).toEqual([]);
    expect(chainFeaturesOf([{ ...WRITTEN, split: { engine: 'stems' } }], LINKED).features).toEqual([]);
    let deep: (typeof WRITTEN)['parts'][number] | object = {};
    for (let i = 0; i < 6; i++) deep = { events: [{ ...WRITTEN, parts: [deep, {}] }] };
    const count = (x: unknown): number => (JSON.stringify(x).match(/"split"/g) ?? []).length;
    expect(count(featuresYaml(chainFeaturesOf((deep as { events: unknown }).events, LINKED).features, chainFeaturesOf((deep as { events: unknown }).events, LINKED).values))).toBe(
      4,
    );
  });
  it('stands on a page of its own as its parameters, parts and join', () => {
    const g = withPartFeatures(newGroup(), 1, ['processors/arp']);
    expect(groupOfPage(JSON.parse(JSON.stringify(groupPage(g))))).toEqual(g);
  });

  const play = addInSlot(
    { ...plainPerformance([{ part: '0:0', to: 'instruments/a' }]) },
    'events:0:0',
    ARRANGE_FEATURE,
    groupValues(withPartFeatures(newGroup(), 1, ['processors/arp', 'gone'])),
  );
  it('goes with a play as it is kept, and as this browser keeps the last one', () => {
    const back = performanceOf(performanceFrontmatter('t', '2026-12-22', 'scores/x', play));
    expect(back.voicings).toEqual(play.voicings);
    expect(performanceOf({ parameters: performanceParameters(play) }).voicings).toEqual(play.voicings);
    expect(JSON.stringify(performanceFrontmatter('t', '', 's', play))).not.toContain(GROUP_KEY);
  });
  it('is checked by the rig to its last part: a page not here left out and said, a group’s page run as one', () => {
    const page = groupValues(withPartFeatures(newGroup(), 0, ['processors/arp', 'processors/self']));
    const knows = {
      title: (n: string) => (n === 'gone' ? undefined : linkTo(n)),
      isEvents: () => true,
      group: (n: string) => (n === 'processors/self' ? page : undefined),
    };
    const rig = rigOf(play, knows);
    expect(groupOf(rig.lanes[0]!.values[0]).parts.map((p) => p.features)).toEqual([[], ['processors/arp']]);
    expect(rig.problems).toEqual(['gone is not in the library: 0:0 plays without it']);
    const own = rigOf({ ...play, voicings: [{ part: '0:0', to: 'instruments/a', through: 'processors/self' }] }, knows);
    expect(own.lanes[0]!.events).toEqual([ARRANGE_FEATURE]);
    expect(groupOf(own.lanes[0]!.values[0]).parts[0]!.features).toEqual(['processors/arp']);
    expect(own.problems[0]).toContain('is a part of itself');
  });
});
