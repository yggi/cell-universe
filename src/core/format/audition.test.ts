import { describe, expect, it } from 'vitest';
import { auditionOf, auditionYaml, sameAudition } from './audition';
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
