import { describe, expect, it } from 'vitest';
import { deletionOf } from '../library/pages';
import { withBelow } from './draft';
import { movePlan } from '../library/organize';
import { relationsOf } from '../library/relations';
import { auditionFor, auditionOf, auditionsAsPages, auditionText, auditionYaml, sameAudition } from './audition';
import { readLibrary } from './library';
import { readPage, writePage } from './page';

describe('an audition kept on its page (decision 190 step 4)', () => {
  it('reads back as written, its pages as links', () => {
    const a = {
      over: 'scores/seed/bassline',
      with: { voice: 'cells:instruments/seed/drum-kit', score: 'scores/seed/drums-breakbeat' },
      along: true as const,
      knobs: { cutoff: 0.6 },
      level: 0.8,
    };
    const text = writePage({ frontmatter: { title: 'Saw bass', audition: auditionYaml(a)! }, body: '' });
    expect(text).toContain('over: "[[scores/seed/bassline]]"');
    const page = readPage(text);
    if ('problems' in page) throw new Error(page.problems[0]!.message);
    expect(auditionOf(page.frontmatter)).toEqual(a);
  });
  it('keeps nothing that is empty, at rest or unreadable', () => {
    expect(auditionYaml({ level: 1, knobs: {} })).toBeUndefined();
    expect(auditionOf({ audition: { level: 'loud', with: { score: '[[x]]' } } })).toBeUndefined();
    expect(auditionOf({})).toBeUndefined();
  });
  it('compares as written', () => {
    expect(sameAudition({ knobs: { a: 0.1, b: 0.2 } }, { knobs: { b: 0.2, a: 0.1004 } })).toBe(true);
    expect(sameAudition(undefined, { level: 1 })).toBe(true);
    expect(sameAudition({ over: 'x' }, {})).toBe(false);
  });
});

describe('an audition as a page of its own (decision 210)', () => {
  const BASS = '---\nkind: instrument\ntitle: Saw bass\nengine: cells\n---\n\nWarm.\n';
  const texts = {
    'universe.md': '---\nformat: cell-universe/15\n---\n',
    'scores/line.md': '---\nkind: score\ntitle: Line\n---\n',
    'instruments/saw.md': BASS.replace('---\n\nWarm', 'audition:\n  over: "[[scores/line]]"\n  knobs:\n    cutoff: 0.6\n    in lpf: 0.2\n  level: 0.8\n---\n\nWarm'),
  };
  const a = { over: 'scores/line', knobs: { cutoff: 0.6, 'in lpf': 0.2 }, level: 0.8 };
  const upgraded: Record<string, string> = { ...texts, ...Object.fromEntries(auditionsAsPages(texts).map((f) => [f.path, f.data])) };
  const lib = readLibrary(upgraded);
  const pageOf = (n: string) => lib.pages.get(n);
  const saw = pageOf('instruments/saw')!;

  it('is written below its page by the upgrade, and says the same', () => {
    expect(lib.problems).toEqual([]);
    expect(upgraded['instruments/saw.md']).toBe(BASS);
    expect(pageOf('instruments/saw/audition')).toMatchObject({
      kind: 'layer',
      title: 'Audition of Saw bass',
      set: [
        { page: 'instruments/saw', at: 'cutoff', value: 0.6 },
        { page: 'instruments/saw', at: 'in lpf', value: 0.2 },
      ],
    });
    expect(auditionFor(saw, pageOf)).toEqual(a);
    expect(auditionsAsPages(upgraded)).toEqual([]);
  });

  it('wins over a key its page still has', () => {
    const page = readLibrary({ ...upgraded, 'instruments/saw.md': texts['instruments/saw.md'].replace('0.6', '0.1') });
    expect(auditionFor(page.pages.get('instruments/saw')!, (n) => page.pages.get(n))).toEqual(a);
  });

  it('keeps what else its page says as it is kept again, and is no page once it says nothing', () => {
    const more = upgraded['instruments/saw/audition.md']!.replace('set:\n', 'set:\n  "[[scores/line]].tempo": 90\n').replace('level:', 'mood: dark\nlevel:');
    const text = auditionText(saw, { knobs: { cutoff: 0.3 } }, more)!;
    expect(readPage(text)).toMatchObject({
      frontmatter: { kind: 'layer', title: 'Audition of Saw bass', mood: 'dark', set: { '[[scores/line]].tempo': 90, '[[instruments/saw]].cutoff': 0.3 } },
    });
    expect(text).not.toContain('over:');
    expect(auditionText(saw, {}, upgraded['instruments/saw/audition.md'])).toBeUndefined();
  });

  it('stands under its page, and goes with it when it is moved or deleted', () => {
    expect(relationsOf(lib).from('instruments/saw/audition')).toEqual([
      { from: 'instruments/saw/audition', key: 'auditions', to: 'instruments/saw', derived: true },
      { from: 'instruments/saw/audition', key: 'over', to: 'scores/line' },
    ]);
    expect(withBelow(lib, [saw]).map((p) => p.name)).toEqual(['instruments/saw', 'instruments/saw/audition']);
    expect(deletionOf(lib, [saw])).toMatchObject({ files: ['instruments/saw.md', 'instruments/saw/audition.md'], dangling: [] });
    const audition = upgraded['instruments/saw/audition.md']!;
    const plan = movePlan(
      saw,
      'bass/saw',
      { own: BASS, below: new Map([['instruments/saw/audition', audition]]), linking: new Map([['instruments/saw/audition', audition]]) },
      () => false,
    );
    if ('problem' in plan) throw new Error(plan.problem);
    expect(plan.write.map((w) => w.path)).toEqual(['bass/saw.md', 'bass/saw/audition.md']);
    expect(plan.write[1]!.data).toContain('"[[bass/saw]].cutoff": 0.6');
    expect(plan.remove).toEqual(['instruments/saw.md', 'instruments/saw/audition.md']);
  });
});
