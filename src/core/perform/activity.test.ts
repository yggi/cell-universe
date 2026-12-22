import { describe, expect, it } from 'vitest';
import { activityOf } from './activity';

describe('what plays at a second, part by part', () => {
  const at = activityOf([
    { part: 'a', start: 0, end: 4 },
    { part: 'a', start: 1, end: 1.5 },
    { part: 'b', start: 2, end: 2.5 },
    { part: 'b', start: 3, end: 3.2 },
  ]);
  it('lights a part while a note of it sounds, a long one under short ones too', () => {
    expect([...at(0.5)]).toEqual(['a']);
    expect([...at(2.2)].sort()).toEqual(['a', 'b']);
    expect([...at(2.7)]).toEqual(['a']);
    expect([...at(4.5)]).toEqual([]);
  });
  it('asks nothing before its first note', () => {
    expect([...at(-1)]).toEqual([]);
    expect([...activityOf([])(1)]).toEqual([]);
  });
});
