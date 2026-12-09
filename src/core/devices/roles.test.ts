import { describe, expect, it } from 'vitest';
import { driverOf } from './index';
import { driverRoles, rolesOf, type Role } from './roles';

const roles = (id: string) => driverRoles(driverOf(id)!).map((r) => r.role);

/**
 * The owner's roles for their devices (2026-12-08), against what each driver's facts show. Where they differ, a fact the
 * driver lacks (decision 102): a test names each, so a driver that gains it shows here.
 */
const OWNER: Record<string, readonly Role[]> = {
  'circuit-tracks': ['synthesizer', 'sampler', 'sequencer', 'effect', 'mixer', 'control'],
  'ep-133': ['sampler', 'sequencer', 'effect', 'control'],
  'zoom-livetrak-l6max': ['effect', 'mixer', 'interface', 'recorder', 'control'],
  'nts-1-mk2': ['synthesizer', 'sequencer', 'effect', 'control'],
};

describe("a device's roles (decision 102)", () => {
  it('finds each from a fact of its driver, and says which', () => {
    expect(driverRoles(driverOf('zoom-livetrak-l6max')!)).toEqual([
      { role: 'mixer', from: 'driver', why: 'its mixer, set over MIDI' },
      { role: 'interface', from: 'driver', why: 'its USB audio' },
      { role: 'control', from: 'driver', why: 'a MIDI out' },
    ]);
  });

  it("holds the owner's roles for their devices but those a driver's facts don't show yet", () => {
    const missing = Object.fromEntries(Object.entries(OWNER).map(([id, want]) => [id, want.filter((r) => !roles(id).includes(r))]));
    expect(missing).toEqual({
      // its mixer of eight tracks and its input is not declared as routing
      'circuit-tracks': ['mixer'],
      // its input's passage to its output is not declared
      'ep-133': ['effect'],
      // its EFX is not a passage, and its recording onboard is a capability, not a fact roles read
      'zoom-livetrak-l6max': ['effect', 'recorder'],
      // its jacks (cell-universe#206) and its clock are declared: all four of the owner's roles show
      'nts-1-mk2': [],
    });
    // and those its driver shows that the owner did not name
    const more = Object.fromEntries(Object.entries(OWNER).map(([id, want]) => [id, roles(id).filter((r) => !want.includes(r))]));
    expect(more).toEqual({ 'circuit-tracks': [], 'ep-133': ['interface'], 'zoom-livetrak-l6max': [], 'nts-1-mk2': [] });
  });

  it("adds the person's word and the probe's after the driver's, each once, in the roles' order", () => {
    expect(rolesOf(driverOf('nts-1-mk2'), ['recorder', 'synthesizer'], ['sampler', 'recorder']).map((r) => `${r.role}:${r.from}`)).toEqual([
      'synthesizer:driver',
      'sampler:probed',
      'sequencer:driver',
      'effect:driver',
      'recorder:said',
      'control:driver',
    ]);
    expect(rolesOf(undefined, ['mixer']).map((r) => r.role)).toEqual(['mixer']);
  });
});
