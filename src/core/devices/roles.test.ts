import { describe, expect, it } from 'vitest';
import { DRIVERS, driverOf } from './index';
import { flowControls, RECORDS_INTO_LIBRARY } from './flows';
import { anchorsOf } from './jacks';
import type { Hardware } from './firmware';
import { stackOf } from './layers';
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
    // (read from its stage: its input reaches its output by the effect, and whether dry too isn't said, so no passage is)
    expect(driverOf('ep-133')!.effects?.map((e) => [e.id, e.from, e.to])).toEqual([['fx', ['input.audio.in'], ['output.audio.out']]]);
    expect(driverOf('ep-133')!.through).toBeUndefined();
    expect(why('zoom-livetrak-l6max', 'effect')).toBe('its EFX, an audio input through it to an output');
    expect(why('zoom-livetrak-l6max', 'recorder')).toBe('it records 14 tracks onto its microSD');
  });
});

describe("a driver's flows (decision 142)", () => {
  // a vendor's recorder, onto its medium; this computer's into the library is no vendor's (decision 167)
  const flowing = DRIVERS.filter((d) => d.mix || d.effects || (d.recorder && d.recorder.onto !== RECORDS_INTO_LIBRARY));

  it('are declared by the drivers read for them, each naming its page', () => {
    expect(flowing.map((d) => d.id).sort()).toEqual(['circuit-tracks', 'ep-133', 'zoom-livetrak-l6', 'zoom-livetrak-l6max']);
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
    // and the L6max's eight channels by their level and pan, and by their send to its EFX
    expect(flowControls(driverOf('zoom-livetrak-l6max')!)).toHaveLength(24);
  });
});

describe('what a stage says of its device (decision 198)', () => {
  const tracks = driverOf('circuit-tracks')!;
  it('is the Circuit Tracks’ mix and passages, as its driver declared them before', () => {
    const sound = (part: string, level: string, pan: string) => ({ level: { part, name: level }, pan: { part, name: pan } });
    expect(tracks.mix).toEqual({
      tracks: [
        { label: 'Synth 1', voice: 'synth1', ...sound('Project', 'Mixer · Synth 1 level', 'Mixer · Synth 1 pan') },
        { label: 'Synth 2', voice: 'synth2', ...sound('Project', 'Mixer · Synth 2 level', 'Mixer · Synth 2 pan') },
        { label: 'MIDI 1 (Input 1)', stream: 'inputs.audio.in', channel: 0 },
        { label: 'MIDI 2 (Input 2)', stream: 'inputs.audio.in', channel: 1 },
        ...[1, 2, 3, 4].map((n) => ({ label: `Drum ${n}`, voice: 'drums', ...sound('Drums', `Drum ${n} · Level`, `Drum ${n} · Pan`) })),
      ],
      to: ['outputs.audio.out', 'headphones.audio.out'],
      seen: 'Novation\'s Circuit Tracks User Guide v3, "Mixer", pp. 88-89: eight tracks, each its level and pan; read, not run',
    });
    expect(tracks.through?.map((t) => [t.from, t.to])).toEqual([
      ['inputs.audio.in', 'outputs.audio.out'],
      ['inputs.audio.in', 'headphones.audio.out'],
    ]);
    expect(tracks.through?.every((t) => t.seen.endsWith('Inputs 1 and 2 "can be mixed with the internally-generated sounds"'))).toBe(true);
  });
  it('names no mix where no control of its own sets a strip, and leaves what passes unknown where no part is played outside nor is an input', () => {
    for (const d of DRIVERS.filter((x) => x.graph && x.graph !== 'setup' && !x.graph.read)) expect([d.id, d.mix, d.through]).toEqual([d.id, undefined, undefined]);
  });
  it('passes what comes into an input of its own to its outputs, a pedal’s all it says', () => {
    const pedal = driverOf('zoom-ms-70cdr')!;
    expect(pedal.mix).toBeUndefined();
    expect(pedal.through?.map((t) => [t.from, t.to])).toEqual([['inputs.audio.in', 'outputs.audio.out']]);
  });
  it('is refused where the driver declares it as well', () => {
    const hardware = { id: 'twice', name: 'Twice', jacks: tracks.jacks, remoteControl: tracks.remoteControl } as unknown as Hardware;
    const inside = { id: 'inside', gives: { graph: tracks.graph!, parameters: tracks.parameters! } };
    expect(stackOf(hardware, [inside]).mix).toEqual(tracks.mix);
    expect(() => stackOf(hardware, [inside, { id: 'mix', gives: { mix: tracks.mix! } }])).toThrow(/its mix is declared and its graph says it/);
    expect(() => stackOf({ ...hardware, through: tracks.through! }, [inside])).toThrow(/declared to pass and its graph says it/);
  });
});
