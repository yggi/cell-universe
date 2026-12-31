import { describe, expect, it } from 'vitest';
import { deviceFeatures, deviceGraph, driverOf, rolesOf, voicesOf } from './index';

const of = (id: string) => {
  const d = driverOf(id)!;
  return deviceFeatures(
    deviceGraph(d),
    rolesOf(d, [], []).map((r) => r.role),
    voicesOf(d.remoteControl),
  );
};

describe('what a device has (decision 215)', () => {
  it('a Circuit Tracks’: its nodes in their order, its synths and its drums apart, then the roles none of them shows', () => {
    expect(of('circuit-tracks').map((f) => [f.id, f.is, f.roles])).toEqual([
      ['sequencer', 'sequencer', ['sequencer']],
      ['synths', 'instrument', ['synthesizer']],
      ['sampler', 'instrument', ['sampler']],
      ['mixer', 'mixer', ['mixer']],
      ['role:effect', 'effect', ['effect']],
      ['role:control', 'control', ['control']],
    ]);
    expect(of('circuit-tracks').find((f) => f.id === 'synths')).toMatchObject({ places: ['Synth 1', 'Synth 2'], parts: ['synth1', 'synth2'], node: 'synths' });
  });

  it('one instrument alone is every role that sounds, a router is none', () => {
    const ep = of('ep-133');
    expect(ep.some((f) => f.id === 'channels')).toBe(false);
    expect(ep.find((f) => f.is === 'instrument')?.roles).toEqual(expect.arrayContaining(['sampler']));
  });

  it('a device whose driver tells no inside has a feature a role', () => {
    expect(deviceFeatures(undefined, ['interface', 'mixer'], [], (r) => r.toUpperCase()).map((f) => [f.label, f.node])).toEqual([
      ['INTERFACE', undefined],
      ['MIXER', undefined],
    ]);
  });
});
