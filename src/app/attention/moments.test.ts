import { describe, expect, it } from 'vitest';
import type { Attention } from '../contrib/types';
import { momentsBetween } from './moments';

const online = (name: string): Attention => ({
  key: `online:${name}`,
  subject: name,
  domain: 'status',
  tone: 'normal',
  says: `${name} online`,
  began: `${name} came online`,
  ended: `${name} went offline`,
  lamp: 'midi',
});
const quiet: Attention = { key: 'missing', domain: 'status', tone: 'look', says: 'not here' };

describe('the moments of attention (decision 175)', () => {
  it('says what began and what ended, in its own words', () => {
    const ms = momentsBetween([online('a')], [online('b')], 10_000);
    expect(ms.map((m) => [m.how, m.says])).toEqual([
      ['began', 'b came online'],
      ['ended', 'a went offline'],
    ]);
    expect(ms[0]).toMatchObject({ subject: 'b', lamp: 'midi', at: 10_000 });
  });
  it('keeps the role it is about, for a device’s page to light its column (decision 177)', () => {
    const transport: Attention = { key: 'transport:a', subject: 'a', domain: 'status', tone: 'live', says: 'runs', began: 'a started (Start)', role: 'sequencer' };
    expect(momentsBetween([], [transport], 0)[0]).toMatchObject({ subject: 'a', role: 'sequencer' });
    expect(momentsBetween([], [online('b')], 0)[0]).not.toHaveProperty('role');
  });
  it('says nothing of a condition without words, nor of one that holds', () => {
    expect(momentsBetween([online('a')], [online('a'), quiet], 0)).toEqual([]);
  });
  it('says one moment a subject a second at most', () => {
    const clock: Attention = { key: 'clock:a', subject: 'a', domain: 'status', tone: 'live', says: 'runs', began: 'a started its clock' };
    expect(momentsBetween([], [online('a'), clock], 5000)).toHaveLength(1);
    expect(momentsBetween([], [online('a')], 5000, new Map([['a', 4500]]))).toEqual([]);
    expect(momentsBetween([], [online('a')], 5000, new Map([['a', 3000]]))).toHaveLength(1);
  });
});
