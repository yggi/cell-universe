import { describe, expect, it } from 'vitest';
import { changedSince, keptOf, sizeOf, touched, undoing } from './changes';

describe('a change undone', () => {
  it('writes back what each path held and removes what the change made', () => {
    const r = undoing([
      { path: 'a.md', data: 'was' },
      { path: 'b.wav', data: new Uint8Array([1, 2]) },
      { path: 'new.md', data: null },
    ]);
    expect(r.write.map((f) => f.path)).toEqual(['a.md', 'b.wav']);
    expect(r.remove).toEqual(['new.md']);
  });

  it('names what changed since it was made: a different digest, a file gone, a file back', () => {
    const left = [
      { path: 'a.md', digest: 'x' },
      { path: 'b.md', digest: 'y' },
      { path: 'gone.md', digest: null },
    ];
    expect(
      changedSince(left, [
        { path: 'a.md', digest: 'x' },
        { path: 'b.md', digest: 'z' },
        { path: 'gone.md', digest: null },
      ]),
    ).toEqual(['b.md']);
    expect(
      changedSince(left, [
        { path: 'a.md', digest: 'x' },
        { path: 'gone.md', digest: 'back' },
      ]),
    ).toEqual(['b.md', 'gone.md']);
  });

  it('touches each path once, what it writes first', () => {
    expect(
      touched(
        [
          { path: 'a.md', data: '' },
          { path: 'a.md', data: '' },
        ],
        ['b.md', 'a.md'],
      ),
    ).toEqual(['a.md', 'b.md']);
  });
});

describe('the history kept', () => {
  it('keeps the newest within a count and within the bytes they hold, the newest always', () => {
    expect(keptOf([1, 1, 1], 2, 100)).toBe(2);
    expect(keptOf([60, 30, 20], 10, 100)).toBe(2);
    expect(keptOf([500, 1], 10, 100)).toBe(1);
    expect(keptOf([], 10, 100)).toBe(0);
  });

  it('counts a text as two bytes a character and nothing for a path that held nothing', () => {
    expect(
      sizeOf([
        { path: 'a', data: 'ab' },
        { path: 'b', data: new Uint8Array(3) },
        { path: 'c', data: null },
      ]),
    ).toBe(7);
  });
});
