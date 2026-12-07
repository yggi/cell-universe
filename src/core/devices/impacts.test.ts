import { describe, expect, it } from 'vitest';
import { learnedClasses, learnedControls, controlsValue } from '../midi/controls';
import type { YamlValue } from '../format/yaml';
import { ALLOWANCES, IMPACTS, kindImpact, messageImpact, verdictOf } from './impacts';

describe('what an action does, and who may do it (decision 073)', () => {
  it('gives a message its kind’s impact unless a class or its control says otherwise', () => {
    expect(kindImpact([0x90, 60, 100])).toBe('toggle');
    expect(kindImpact([0xb0, 74, 1])).toBe('parameter');
    expect(kindImpact([0xc0, 3])).toBe('parameter');
    expect(kindImpact([0xf0, 0x7e, 0xf7])).toBe('experimental');
    const pads = { id: 'pads', impact: 'trigger' as const, says: 'plays a one-shot', matches: (d: ArrayLike<number>) => (d[0]! & 0xf0) === 0x90 };
    expect(messageImpact([0x90, 60, 100], [pads])).toMatchObject({ impact: 'trigger' });
    expect(messageImpact([0xb0, 74, 1], [pads], { impact: 'persistent' })).toMatchObject({ impact: 'persistent', classes: [] });
  });

  it('does, asks or refuses by the allowance, a read always done and an asked line below the free counting as it', () => {
    const agent = ALLOWANCES.agent;
    expect(IMPACTS.map((e) => verdictOf(e, agent))).toEqual(['do', 'do', 'do', 'do', 'ask', 'never', 'never', 'never']);
    expect(IMPACTS.map((e) => verdictOf(e, ALLOWANCES.person))).toEqual(['do', 'do', 'do', 'do', 'ask', 'ask', 'ask', 'ask']);
    expect(verdictOf('read', { free: 'read', asked: 'read' })).toBe('do');
    expect(verdictOf('trigger', { free: 'read', asked: 'read' })).toBe('never');
    expect(verdictOf('toggle', { free: 'toggle', asked: 'read' })).toBe('do');
  });

  it('classifies the person’s learned controls as they said, experimental until they say', () => {
    const page: { readonly [key: string]: YamlValue } = {
      controls: [
        { name: 'Cutoff', channel: 2, cc: 74, impact: 'parameter' },
        { name: 'Save', channel: 2, cc: 119, impact: 'persistent' },
        { name: 'Mystery', channel: 2, cc: 90 },
        { name: 'Pad', channel: 10, note: 36, impact: 'trigger' },
        { name: 'Odd', channel: 2, cc: 3, impact: 'nonsense' },
      ],
    };
    const learned = learnedControls(page);
    expect(learned.map((c) => c.impact)).toEqual(['parameter', 'persistent', undefined, 'trigger', undefined]);
    expect(learnedControls({ controls: controlsValue(learned) })).toEqual(learned);
    const classes = learnedClasses(learned);
    expect(messageImpact([0xb1, 74, 0], classes).impact).toBe('parameter');
    expect(messageImpact([0xb1, 119, 127], classes).impact).toBe('persistent');
    expect(messageImpact([0xb1, 90, 1], classes).impact).toBe('experimental');
    expect(messageImpact([0x89, 36, 0], classes).impact).toBe('trigger');
    expect(messageImpact([0xb2, 74, 0], classes).impact).toBe('parameter'); // another channel: its kind's
  });
});
