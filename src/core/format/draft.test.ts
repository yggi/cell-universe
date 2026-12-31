import { describe, expect, it } from 'vitest';
import { diff } from '../changes';
import { playPath, playPlace } from '../perform/play-place';
import type { Performance } from '../perform/performance';
import { deletionOf } from '../library/pages';
import { movePlan } from '../library/organize';
import { isListed } from '../library/listed';
import { draftChanges, draftFile, draftKindOf, draftOf, draftText, draftedBy, overDraft, withBelow, type DraftKind } from './draft';
import { readLibrary } from './library';

const night = { name: 'plays/night', title: 'Night' };
const kept = (kind: DraftKind, saved: unknown, now: unknown, placeOf?: (p: string) => string) => draftChanges(kind, saved, now, diff(night.name, saved, now), placeOf);
const read = (text: string) => {
  const lib = readLibrary({
    'universe.md': '---\nformat: cell-universe/16\n---\n',
    'plays/night.md': '---\nkind: layer\ntitle: Night\nparts: []\n---\n',
    'plays/night/draft.md': text,
  });
  expect(lib.problems).toEqual([]);
  return lib;
};
const back = (text: string, kind: DraftKind) => draftOf(read(text).pages.get('plays/night/draft')!, night.name).get(kind) ?? [];

describe('a page’s draft (decision 211)', () => {
  const play = {
    voicings: [
      { part: '1:1', to: 'a', knobs: { cutoff: 0.4 } },
      { part: '2:1', to: 'b' },
    ],
    names: { '1:1': 'bass' },
    transpose: 0,
    tempo: 1,
    swing: 0.5,
    loop: false,
    mix: { strips: [{ part: '1:1', level: 0.5 }] },
  } as unknown as Performance;

  it('keeps a play’s changes at their addresses, a voice by its part, and gives them back', () => {
    const now = { ...play, tempo: 1.2, voicings: [{ part: '1:1', to: 'a', knobs: { cutoff: 0.6 } }, play.voicings[1]!] } as Performance;
    const text = draftText(night, new Map([['its stage', kept('its stage', play, now, (p) => playPlace(play, p))]]))!;
    expect(text).toBe(
      '---\nkind: layer\ntitle: Draft of Night\nset:\n  "[[plays/night]].parts.bass.knobs.cutoff": 0.6\n  "[[plays/night]].tempo": 1.2\nwas:\n  "[[plays/night]].parts.bass.knobs.cutoff": 0.4\n  "[[plays/night]].tempo": 1\n---\n',
    );
    expect(overDraft('its stage', play, back(text, 'its stage'), (p) => playPath(play, p))).toEqual(now);
  });

  it('keeps what was added, taken away and grown, and what an address can’t say as the whole that holds it', () => {
    const cases: [unknown, unknown][] = [
      [{ a: 1, b: { c: 2 } }, { b: { c: 2, d: [1, 2] } }],
      [{ knobs: { 'lpf.env': 1, res: 2 } }, { knobs: { 'lpf.env': 3, res: 2 } }],
      [{ list: [{ id: 'x' }] }, { list: [{ id: 'x' }, { id: 'y', text: 'two\nlines: "said"' }] }],
      [{ slots: { a: 'x' } }, { slots: { a: null } }],
      [{ events: ['x'] }, { events: ['x'], values: [{ '#panel': true }] }],
    ];
    for (const [saved, now] of cases) {
      const text = draftText(night, new Map([['its recipe', kept('its recipe', saved, now)]]))!;
      expect(overDraft('its recipe', saved, back(text, 'its recipe'))).toEqual(now);
    }
  });

  it('lays a change over a page saved anew since, and passes by one whose place is gone', () => {
    const saved = { tracks: [{ gain: 0 }, { gain: 0 }] };
    const changes = kept('its mix', saved, { tracks: [{ gain: 0 }, { gain: 3 }] });
    expect(changes).toEqual([{ page: night.name, path: 'mix.tracks.1.gain', value: 3, was: 0 }]);
    expect(overDraft('its mix', { tracks: [{ gain: -2 }, { gain: 0 }] }, changes)).toEqual({ tracks: [{ gain: -2 }, { gain: 3 }] });
    expect(overDraft('its mix', { tracks: [{ gain: 0 }] }, changes)).toEqual({ tracks: [{ gain: 0 }] });
  });

  it('is one a page: each kind written anew alone, what else it says kept, and none once nothing is open', () => {
    const recipe = kept('its recipe', { gain: 1 }, { gain: 2 });
    const audition = kept('its audition', {}, { knobs: { cutoff: 0.2 } });
    const both = draftText(
      night,
      new Map([
        ['its recipe', recipe],
        ['its audition', audition],
      ]),
    )!;
    const one = draftText(night, new Map([['its recipe', []]]), both)!;
    expect(back(one, 'its recipe')).toEqual([]);
    expect(back(one, 'its audition')).toEqual(audition);
    expect(draftText(night, new Map([['its audition', []]]), one)).toBeUndefined();
    expect(draftText(night, new Map([['its audition', []]]), one.replace('set:', 'mood: dark\nset:'))).toContain('mood: dark');
  });

  it('says which file a recipe’s edit was made on, and keeps no word of it once the edit is let go of', () => {
    const recipe = draftChanges('its recipe', {}, { start: 5 }, diff(night.name, {}, { start: 5 }), undefined, 'sha256:a');
    const text = draftText(night, new Map([['its recipe', recipe]]))!;
    expect(text).toContain('set:\n  "[[plays/night]].recipe.start": 5\nwas:\n  "[[plays/night]].hash": sha256:a\n');
    expect(back(text, 'its recipe')).toEqual(recipe);
    expect(draftFile(recipe)).toBe('sha256:a');
    expect(overDraft('its recipe', {}, recipe)).toEqual({ start: 5 });
    expect(draftText(night, new Map([['its recipe', []]]), text)).toBeUndefined();
  });

  it('tells what of its page each place is', () => {
    expect(['mix.tracks', 'mix.gain', 'mix.strips.0.level', 'mix', 'audition.over', 'controls.1.cc', 'recipe', 'tempo', 'controlsome'].map(draftKindOf)).toEqual([
      'its mix',
      'its mix',
      'its stage',
      'its stage',
      'its audition',
      'its controls',
      'its recipe',
      'its stage',
      'its stage',
    ]);
  });

  it('is in no list, and goes with its page when that is moved or deleted', () => {
    const text = draftText(night, new Map([['its stage', kept('its stage', play, { ...play, tempo: 2 })]]))!;
    const lib = read(text);
    const [page, draft] = [lib.pages.get(night.name)!, lib.pages.get('plays/night/draft')!];
    expect(draftedBy(draft)).toBe(night.name);
    expect(draftedBy(page)).toBeUndefined();
    expect(isListed(draft, { remote: () => undefined, crated: new Set() })).toBe(false);
    expect(withBelow(lib, [page])).toEqual([page, draft]);
    expect(deletionOf(lib, [page])).toMatchObject({ files: ['plays/night.md', 'plays/night/draft.md'], dangling: [] });
    const plan = movePlan(page, 'plays/day', { own: '', below: new Map([[draft.name, text]]), linking: new Map([[draft.name, text]]) }, () => false);
    if ('problem' in plan) throw new Error(plan.problem);
    expect(plan.write[1]).toMatchObject({ path: 'plays/day/draft.md', data: expect.stringContaining('"[[plays/day]].tempo": 2') });
    expect(plan.remove).toEqual(['plays/night.md', 'plays/night/draft.md']);
  });
});
