import { describe, expect, it } from 'vitest';
import { DRIVERS, driverOf } from './index';
import { flowControls, RECORDS_INTO_LIBRARY } from './flows';
import { anchorsOf } from './jacks';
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
  // the owner's MS-70CDR, an effect in their setup (cell-universe#207)
  'zoom-ms-70cdr': ['effect'],
};

describe('light (decision 164)', () => {
  it('makes a device visual where its driver says it renders light', () => {
    expect(roles('microcell-chromafield')).toEqual(['control', 'visual']);
    expect(roles('microcell-soundpal')).toContain('visual');
    expect(roles('microcell-chipcell')).not.toContain('visual');
  });
});

describe("a device's roles (decision 102)", () => {
  it('finds each from a fact of its driver, and says which', () => {
    expect(driverRoles(driverOf('zoom-livetrak-l6max')!)).toEqual([
      { role: 'effect', from: 'driver', why: 'its EFX, an audio input through it to an output' },
      { role: 'mixer', from: 'driver', why: 'its mixer, set over MIDI' },
      { role: 'interface', from: 'driver', why: 'its USB audio' },
      { role: 'recorder', from: 'driver', why: 'it records 14 tracks onto its microSD' },
      { role: 'control', from: 'driver', why: 'a MIDI out' },
    ]);
  });

  it("holds the owner's roles for their devices but those a driver's facts don't show yet", () => {
    const missing = Object.fromEntries(Object.entries(OWNER).map(([id, want]) => [id, want.filter((r) => !roles(id).includes(r))]));
    // each of the owner's roles shows: the Circuit Tracks' mix, the EP-133's and L6max's effects and the L6max's recorder
    // declared from their manuals (cell-universe#221, decision 142), the NTS-1's jacks (cell-universe#206) and clock
    expect(missing).toEqual({ 'circuit-tracks': [], 'ep-133': [], 'zoom-livetrak-l6max': [], 'nts-1-mk2': [], 'zoom-ms-70cdr': [] });
    // and those its driver shows that the owner did not name
    const more = Object.fromEntries(Object.entries(OWNER).map(([id, want]) => [id, roles(id).filter((r) => !want.includes(r))]));
    expect(more).toEqual({ 'circuit-tracks': [], 'ep-133': ['interface'], 'zoom-livetrak-l6max': [], 'nts-1-mk2': [], 'zoom-ms-70cdr': ['control'] });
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

  it('turns each fact of #221 into its role, with why', () => {
    const why = (id: string, role: Role) => driverRoles(driverOf(id)!).find((r) => r.role === role)?.why;
    expect(why('circuit-tracks', 'mixer')).toBe('its mix of 8 tracks to its outputs');
    expect(why('ep-133', 'effect')).toBe('its FX, an audio input through it to an output');
    expect(why('zoom-livetrak-l6max', 'effect')).toBe('its EFX, an audio input through it to an output');
    expect(why('zoom-livetrak-l6max', 'recorder')).toBe('it records 14 tracks onto its microSD');
  });
});

describe("a driver's flows (decision 142)", () => {
  // a vendor's recorder, onto its medium; this computer's into the library is no vendor's (decision 167)
  const flowing = DRIVERS.filter((d) => d.mix || d.effects || (d.recorder && d.recorder.onto !== RECORDS_INTO_LIBRARY));

  it('are declared by the drivers read for them, each naming its page', () => {
    expect(flowing.map((d) => d.id).sort()).toEqual(['circuit-tracks', 'ep-133', 'zoom-livetrak-l6max']);
    for (const d of flowing) for (const f of [d.mix, ...(d.effects ?? []), d.recorder].filter((x) => !!x)) expect(f.seen, d.id).toMatch(/(pp?\. \d|guide, \d+)/);
  });

  it('name only streams of their jacks and controls their drivers name', () => {
    for (const d of flowing) {
      const keys = new Set(anchorsOf(d.jacks ?? []).map((a) => a.key));
      const named = [...(d.mix?.to ?? []), ...(d.mix?.tracks.flatMap((t) => (t.stream ? [t.stream] : [])) ?? []), ...(d.effects ?? []).flatMap((e) => [...e.from, ...e.to])];
      expect(
        named.filter((k) => !keys.has(k)),
        d.id,
      ).toEqual([]);
      expect(
        flowControls(d).filter((c) => !c.named),
        d.id,
      ).toEqual([]);
      if (d.recorder)
        expect(
          d.jacks?.some((j) => j.id === d.recorder!.onto),
          d.id,
        ).toBe(true);
    }
    // the Circuit Tracks' synths and drums by their level and pan; its inputs' left out of its remote control
    expect(flowControls(driverOf('circuit-tracks')!)).toHaveLength(12);
    expect(flowControls(driverOf('zoom-livetrak-l6max')!)).toHaveLength(8);
  });
});
