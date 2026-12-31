import { describe, expect, it } from 'vitest';
import { setupAbsentOf, setupRangesOf } from '../format/library';
import { setupFrontmatter } from './setup';

const linked = (t: string) => /^\[\[(.+)\]\]$/.exec(t)?.[1];

describe("a setup's base, absences and ranges as written (decision 168)", () => {
  it('reads what it can and passes the rest by', () => {
    expect(
      setupAbsentOf(
        [
          { device: '[[devices/monitors]]' },
          { route: { from: '[[devices/l6]]', to: '[[devices/l6]]', signal: 'audio' } },
          { route: { from: 'x' } },
          'nonsense',
          { device: '[[devices/monitors]]' },
        ],
        linked,
      ),
    ).toEqual([{ device: 'devices/monitors' }, { route: { from: 'devices/l6', to: 'devices/l6', signal: 'audio' } }]);
    expect(
      setupRangesOf(
        [
          { device: '[[devices/l6]]', parameter: 'aux1-ch3', max: 0, act: 'limit' },
          { device: '[[devices/ct]]', parameter: 'synth1-resonance', min: 100, max: 20 },
          { device: '[[devices/ct]]', between: ['[[presets/calm]]', '[[presets/loud]]'] },
          { device: '[[devices/ct]]', parameter: 'nothing' },
        ],
        linked,
      ),
    ).toEqual([
      { device: 'devices/l6', parameter: 'aux1-ch3', max: 0, act: 'limit' },
      { device: 'devices/ct', parameter: 'synth1-resonance', min: 20, max: 100, act: 'warn' },
      { device: 'devices/ct', between: ['presets/calm', 'presets/loud'], act: 'warn' },
    ]);
  });

  it('writes them back as it reads them', () => {
    const yaml = setupFrontmatter(
      'Phones',
      '',
      {
        devices: [],
        routes: [],
        layers: ['setups/studio'],
        absent: [{ device: 'devices/monitors' }, { route: { from: 'computer', to: 'devices/l6', signal: 'midi' } }],
        ranges: [{ device: 'devices/ct', between: ['presets/calm', 'presets/loud'], act: 'warn' }],
      },
      () => 'setup',
    );
    expect(yaml.base).toBe('[[setups/studio]]');
    expect(setupAbsentOf(yaml.absent, linked)).toEqual([{ device: 'devices/monitors' }, { route: { from: 'computer', to: 'devices/l6', signal: 'midi' } }]);
    expect(setupRangesOf(yaml.ranges, linked)).toEqual([{ device: 'devices/ct', between: ['presets/calm', 'presets/loud'], act: 'warn' }]);
  });
});
