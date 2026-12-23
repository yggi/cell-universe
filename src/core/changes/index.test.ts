import { describe, expect, it } from 'vitest';
import { apply, changeId, diff, overlaid, pathOfText, pathText, unapply, valueAt, valueWords } from '.';

const saved = { tempo: 1, loop: true, voicings: [{ part: 'a', knobs: { cutoff: 0.6 } }, { part: 'b' }], notes: [1, 2] };
const now = { tempo: 1.1, voicings: [{ part: 'a', knobs: { cutoff: 0.4, echo: 0.3 } }, { part: 'b' }], notes: [1, 2, 3] };

describe('open changes', () => {
  it('finds each change at its path, a grown list as one', () => {
    const cs = diff('melody', saved, now);
    expect(cs.map(changeId)).toEqual(['melody#tempo', 'melody#loop', 'melody#voicings.0.knobs.cutoff', 'melody#voicings.0.knobs.echo', 'melody#notes']);
    expect(cs.find((c) => c.path.join() === 'loop')).toMatchObject({ was: true, now: undefined });
  });
  it('finds nothing where nothing moved', () => expect(diff('p', saved, structuredClone(saved))).toEqual([]));
  it('keeps only the picked, and every change brings now back', () => {
    const cs = diff('melody', saved, now);
    const kept = apply(
      saved,
      cs.filter((c) => c.path[0] === 'tempo'),
    );
    expect(kept).toEqual({ ...saved, tempo: 1.1 });
    expect(apply(saved, cs)).toEqual(now);
    expect(saved.tempo).toBe(1);
  });
  it('reverts only the picked', () => {
    const cs = diff('melody', saved, now);
    const back = unapply(
      now,
      cs.filter((c) => c.path[0] === 'voicings'),
    );
    expect(back.voicings).toEqual(saved.voicings);
    expect(back.tempo).toBe(1.1);
    expect(unapply(now, cs)).toEqual(saved);
  });
  it('takes an item named anew as one change, said by its name', () => {
    const cs = diff('p', { v: [{ part: 'a', to: 'x', level: 1 }] }, { v: [{ part: 'b', to: 'y', level: 1 }] });
    expect(cs.map(changeId)).toEqual(['p#v.0']);
    expect(valueWords(cs[0]!.now)).toBe('y');
  });
  it('stops at its depth', () => expect(diff('p', { a: { b: { c: 1 } } }, { a: { b: { c: 2 } } }, 1).map(changeId)).toEqual(['p#a']));
});

describe('a layer’s changes (decision 201)', () => {
  it('reads its values over a page’s, by page and what of it, its paths written as text', () => {
    const changes = [
      { page: 'melody', of: 'its stage', path: 'voicings.0.knobs.cutoff', value: 0.4 },
      { page: 'melody', of: 'its mix', path: 'level', value: 0.5 },
      { page: 'bass', of: 'its stage', path: 'tempo', value: 2 },
    ];
    const over = overlaid(saved, changes, 'melody', 'its stage');
    expect(over.voicings[0]!.knobs).toEqual({ cutoff: 0.4 });
    expect(over.tempo).toBe(1);
    expect(overlaid(saved, [], 'melody', 'its stage')).toBe(saved);
    expect(pathOfText(pathText(['voicings', 0, 'knobs']))).toEqual(['voicings', 0, 'knobs']);
    expect(valueAt(saved, ['voicings', 0, 'knobs', 'cutoff'])).toBe(0.6);
    expect(valueAt(saved, ['nope', 3])).toBeUndefined();
  });
});
