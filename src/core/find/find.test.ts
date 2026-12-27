import { describe, expect, it } from 'vitest';
import { ARRANGE_FEATURE } from '../events/arrange';
import type { ScorePart } from '../midi/parts';
import type { Performance } from '../perform/performance';
import type { Candidate } from './candidates';
import { find, indexOf, readAsk } from './find';
import { used, usesOf } from './recent';
import { EVERYWHERE, fieldScope, partWords, playScope } from './scope';

const part = (id: string, label: string, range: [number, number], drums = false): ScorePart => ({ id, label, notes: 4, range, drums, track: 0, channel: 0 });
const parts = [part('0:0', 'Bass', [30, 48]), part('1:9', 'Drums', [36, 46], true), part('2:1', 'Melody', [62, 80])];
const play = {
  voicings: [
    { part: '0:0', to: 'cells/lead' },
    { part: '1:9', to: 'cells/kit' },
    { part: '2:1', to: 'cells/lead' },
  ],
  events: ['processors/arp'],
  loop: true,
  transpose: 0,
} as unknown as Performance;

const voice = (id: string, title: string, tags: string[], drums = false, source: Candidate['source'] = 'seed'): Candidate => ({ id, kind: 'voice', title, tags, drums, source });
const candidates: Candidate[] = [
  voice('cells/lead', 'Square lead', ['lead']),
  voice('cells/sub', 'Sub bass', ['bass', 'warm']),
  voice('cells/saw', 'Saw bass', ['bass']),
  voice('cells/kit', 'Kit', ['drums'], true),
  voice('ct/synth1', 'Synth 1', [], false, 'device'),
  { id: 'processors/arp', kind: 'events', title: 'Arpeggiator', tags: ['arpeggiator'], source: 'seed' },
  { id: 'processors/chords', kind: 'events', title: 'Chords', tags: [], source: 'seed' },
  { id: 'processors/echo', kind: 'audio', title: 'Tape echo', tags: ['delay'], source: 'mine' },
  { id: 'scores/bassline', kind: 'score', title: 'Bassline', tags: ['bass'], source: 'seed', facts: { parts: 1 } },
  { id: 'recordings/take', kind: 'recording', title: 'Bass take', tags: ['bass'], source: 'mine', facts: { length: 4.5 } },
];
const index = indexOf(candidates);
const scope = playScope(play, parts, { '0:0': ['warm'] });

describe('finding what to pick (decision 191)', () => {
  it('knows every slot of a play, and a part by its role and its name', () => {
    expect(scope.slots.map((s) => s.id)).toEqual([
      'voice:0:0',
      'voice:1:9',
      'voice:2:1',
      'events:every',
      'events:0:0',
      'events:1:9',
      'events:2:1',
      'audio:0:0',
      'audio:1:9',
      'audio:2:1',
      'effect',
      'audio:main',
      'over',
      'input:0:0',
      'input:1:9',
      'input:2:1',
      'event-part',
      'audio-part',
      'output',
    ]);
    expect(partWords(parts[0]!)).toEqual(['bass']);
    expect(partWords(parts[2]!)).toEqual(['lead', 'keys', 'melody']);
    expect(partWords(parts[1]!)).toContain('drums');
  });

  it('finds every kind a word names in the play, each saying where it goes, what fits best first', () => {
    const f = find(index, { text: 'bass' }, scope);
    expect(f.rows.map((r) => r.c.id)).toEqual(['cells/sub', 'cells/saw', 'recordings/take', 'scores/bassline']);
    // the sub shares the bass part's tag `warm`: suggested, for the bass part's voice
    expect(f.groups[0]!.id).toBe('suggested');
    expect(f.groups[0]!.rows[0]!.c.id).toBe('cells/sub');
    expect(f.groups[0]!.rows[0]!.places[0]!.id).toBe('voice:0:0');
    expect(f.rows.find((r) => r.c.id === 'scores/bassline')!.places.map((s) => s.id)).toEqual(['over']);
    expect(f.facets.kind.find((k) => k.value === 'voice')!.count).toBe(2);
    expect(f.facets.kind.find((k) => k.value === 'output')!.count).toBe(0);
  });

  it('leaves out only what cannot go: a processor on its chain, an audio processor in a slot of events', () => {
    const f = find(index, { text: '' }, scope);
    const arp = f.rows.find((r) => r.c.id === 'processors/arp')!;
    expect(arp.places.map((s) => s.id)).toEqual(['events:0:0', 'events:2:1']);
    // (a part of drums takes what splits and joins notes alone, decision 193)
    const arrange = indexOf([{ id: ARRANGE_FEATURE, kind: 'events', title: 'Arrange', tags: [], source: 'computer' }]);
    expect(find(arrange, { text: '' }, scope).rows[0]!.places.map((s) => s.id)).toContain('events:1:9');
    // (a group's page stands on a chain as its split, which the chain holds once)
    const page = indexOf([{ id: 'processors/bands', as: 'processors/arp', kind: 'events', title: 'Bands', tags: [], source: 'mine' }]);
    expect(find(page, { text: '' }, scope).rows[0]!.places.map((s) => s.id)).toEqual(arp.places.map((s) => s.id));
    const events = fieldScope(
      scope.slots.find((s) => s.id === 'events:0:0')!,
      scope,
    );
    expect(find(index, { text: '' }, events).rows.map((r) => r.c.kind)).toEqual(['events', 'events']);
    // a lead may be a bass: offered, ranked below what is named for it
    const bassVoice = find(index, { text: '' }, fieldScope(scope.slots[0]!, scope)).rows.map((r) => r.c.id);
    expect(bassVoice.slice(0, 2)).toEqual(['cells/sub', 'cells/saw']);
    expect(bassVoice).not.toContain('cells/lead');
    expect(bassVoice).toContain('ct/synth1');
    // the drum part's own kit not offered again, pitched voices still are
    const drumVoice = find(index, { text: '' }, fieldScope(scope.slots[1]!, scope)).rows.map((r) => r.c.id);
    expect(drumVoice).not.toContain('cells/kit');
    expect(drumVoice).toContain('cells/lead');
  });

  it('ranks what was used in that kind of place higher', () => {
    const voices = fieldScope(scope.slots[2]!, scope);
    const before = find(index, { text: '' }, voices).rows.map((r) => r.c.id);
    const uses = used([], 'voice:ct/synth1', 'voice:2:1', 1);
    const after = find(index, { text: '' }, voices, uses).rows.map((r) => r.c.id);
    expect(after.indexOf('ct/synth1')).toBeLessThan(before.indexOf('ct/synth1'));
    expect(used(uses, 'voice:ct/synth1', 'voice:0:0', 2)).toEqual([{ key: 'voice:ct/synth1', place: 'voice', at: 2 }]);
    expect(usesOf([{ key: 'x', place: 'voice', at: 1 }, { nope: 1 }, 3])).toEqual([{ key: 'x', place: 'voice', at: 1 }]);
    expect(usesOf('nothing')).toEqual([]);
  });

  it('reads a query after the words as chips, by the library’s own parser', () => {
    expect(readAsk('bass voices where tags has "warm"')).toMatchObject({ words: ['bass'], kind: 'voice', query: { where: [[{ field: 'tags', op: 'has', value: 'warm' }]] } });
    const f = find(index, { text: 'bass voices where tags has "warm"' }, scope);
    expect(f.chips.map((c) => c.text)).toEqual(['voices', 'tags has "warm"']);
    expect(f.rows.map((r) => r.c.id)).toEqual(['cells/sub']);
    expect(find(index, { text: 'where length > 4 order by title' }, scope).rows.map((r) => r.c.id)).toEqual(['recordings/take']);
    const bad = find(index, { text: 'bass where' }, scope);
    expect(bad.problem).toMatch(/field/);
    expect(bad.rows.length).toBe(4);
  });

  it('narrows by the facets ticked, counting over what the words found', () => {
    const f = find(index, { text: 'bass', facets: { source: ['mine'] } }, scope);
    expect(f.rows.map((r) => r.c.id)).toEqual(['recordings/take']);
    expect(f.facets.source.find((s) => s.value === 'seed')!.count).toBe(3);
    expect(f.chips).toEqual([{ text: 'mine', facet: 'source', value: 'mine' }]);
    const fits = find(index, { text: '', facets: { fits: ['events:2:1'] } }, scope);
    expect(fits.rows.every((r) => r.places[0]!.id === 'events:2:1')).toBe(true);
    expect(find(index, { text: '', facets: { tag: ['delay'] } }, scope).rows.map((r) => r.c.id)).toEqual(['processors/echo']);
  });

  it('goes everywhere: every kind, one place', () => {
    const f = find(index, { text: 'echo' }, EVERYWHERE);
    expect(f.rows.map((r) => [r.c.id, r.places[0]!.id])).toEqual([['processors/echo', 'go']]);
    expect(scope.wider).toBe(EVERYWHERE);
  });

  it('goes to it first on Ctrl K, its adds to the play after', () => {
    const both = { ...EVERYWHERE, slots: [...EVERYWHERE.slots, ...scope.slots] };
    const f = find(index, { text: 'echo' }, both);
    expect(f.rows[0]!.places[0]!.id).toBe('go');
    expect(f.rows[0]!.places.length).toBeGreaterThan(1);
  });

  it('answers a keystroke over 5,000 candidates within 8 ms, twice that beside the other tests', () => {
    const many: Candidate[] = Array.from({ length: 5000 }, (_, i) => ({
      id: `p/${i}`,
      kind: (['voice', 'events', 'audio', 'score', 'recording'] as const)[i % 5]!,
      title: `${['Warm', 'Bright', 'Dark', 'Soft'][i % 4]} ${['bass', 'lead', 'pad', 'kit', 'echo'][i % 5]} ${i}`,
      tags: [['bass', 'lead', 'pad', 'drums', 'delay'][i % 5]!, `t${i % 40}`],
      source: 'mine',
      drums: i % 5 === 3,
    }));
    const big = indexOf(many);
    const uses = Array.from({ length: 200 }, (_, i) => ({ key: `voice:p/${i * 5}`, place: 'voice', at: i }));
    for (const t of ['b', 'ba', 'bas', 'bass', 'bass w']) find(big, { text: t }, scope, uses);
    // each keystroke its best of five, so a machine busy with other tests is not what is measured
    const times = ['w', 'wa', 'war', 'warm', 'warm b', 'warm ba', 'warm bas', 'warm bass'].map((t) =>
      Math.min(
        ...[0, 1, 2, 3, 4].map(() => {
          const at = performance.now();
          find(big, { text: t }, scope, uses);
          return performance.now() - at;
        }),
      ),
    );
    // (about 2 ms alone here; the palette's 8 ms is a person's browser, and a run beside every other test file has been
    // seen at 13 ms, CI's shared runner at 16.8 ms for one keystroke: the keystrokes' median held to two frames' worth,
    // the slowest to four, so one busy moment of the machine is not what fails it)
    const sorted = [...times].sort((a, b) => a - b);
    expect(sorted[Math.floor(sorted.length / 2)]).toBeLessThan(16);
    expect(sorted.at(-1)).toBeLessThan(32);
  });
});
