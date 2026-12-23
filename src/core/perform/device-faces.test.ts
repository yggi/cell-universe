import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER, driverOf, type Driver } from '../devices';
import { deviceClockFace, deviceFaceOf, deviceValue, type DeviceNodeFace } from './device-faces';
import { deviceStageOf, type DeviceStageKnows } from './device-stage';
import { stageGraphOf } from './stage-graph';

const PROTOCELL = driverOf('microcell-protocell')!;
const knows = (values: Record<string, number> = {}, more: Partial<DeviceStageKnows> = {}): DeviceStageKnows => ({
  id: 'd',
  value: (id) => values[id],
  wires: [],
  title: (x) => x,
  ...more,
});
const nodes = (d: Driver, k: DeviceStageKnows) => stageGraphOf(deviceStageOf(d, k)!).nodes;
const face = (d: Driver, id: string, k: DeviceStageKnows): DeviceNodeFace => {
  const all = nodes(d, k);
  return deviceFaceOf(
    d,
    all.find((n) => n.id === id)!,
    k,
    deviceStageOf(d, k)!.parts.map((p) => p.id),
  );
};
const labels = (f: DeviceNodeFace) => f.groups.map((g) => [g.label, g.params.map((p) => p.label)]);

describe('what each node of a device’s stage sets (decision 200)', () => {
  it('says something of every node, for every device that declares a stage', () => {
    for (const d of [CIRCUIT_TRACKS_DRIVER, PROTOCELL]) {
      const k = knows();
      for (const n of nodes(d, k)) {
        const f = face(d, n.id, k);
        expect(f.groups.length > 0 || !!f.says, `${d.id} ${n.id}`).toBe(true);
        for (const p of f.groups.flatMap((g) => g.params)) expect(deviceValue(d, p.name, p.value, k), `${d.id} ${p.name}`).toBeDefined();
      }
    }
  });
  it('a device’s own clock: what runs it and sets it, and whether it follows another', () => {
    const own = deviceClockFace(PROTOCELL, knows({ 'clock.play': 16383, 'clock.source': 0 }))!;
    expect(own).toMatchObject({ playing: true, follows: false });
    expect(own.params.map((p) => p.label)).toEqual(['tempo', 'clock from', 'click']);
    expect(own.params[0]!.value).toBeCloseTo(120, 1);
    expect(deviceClockFace(PROTOCELL, knows({ 'clock.source': 16383 }))).toMatchObject({ playing: false, follows: true });
    expect(deviceClockFace(CIRCUIT_TRACKS_DRIVER, knows())).toBeUndefined();
  });
  it('the Circuit Tracks: a synth’s patch and macros, each strip’s level and pan, a shared effect and how much of each', () => {
    const k = knows();
    const synth = labels(face(CIRCUIT_TRACKS_DRIVER, 'voice-synth1-0', k));
    expect(synth[0]).toEqual([undefined, ['plays']]);
    expect(synth[1]![1]).toHaveLength(8);
    const mix = labels(face(CIRCUIT_TRACKS_DRIVER, 'mix', k));
    expect(mix[0]).toEqual(['Synth 1', ['level', 'pan']]);
    expect(mix.map(([l]) => l)).toEqual(['Synth 1', 'Synth 2', 'Drum 1', 'Drum 2', 'Drum 3', 'Drum 4']);
    const reverb = labels(face(CIRCUIT_TRACKS_DRIVER, 'send-0', k));
    expect(reverb[1]).toEqual(['how much of each', ['Synth 1', 'Synth 2', 'Drum 1', 'Drum 2', 'Drum 3', 'Drum 4']]);
    expect(face(CIRCUIT_TRACKS_DRIVER, 'voice-midi1-0', k).says).toMatch(/outside/);
  });
  it('protocell: a channel’s processor drawn while it is on, its instrument by name, a level read as it is', () => {
    const [none] = [nodes(PROTOCELL, knows()).filter((n) => n.kind === 'events')];
    expect(none).toEqual([]);
    const k = knows({ 'ch1.processor': 8192, 'ch1.level': 8192, 'cells.instrument': 13 * 129 }, { programs: { 'cells.instrument': { 13: 'My lead' } } });
    const all = nodes(PROTOCELL, k);
    expect(all.find((n) => n.kind === 'events')).toMatchObject({ id: 'events-ch1-0', title: 'Sequencer', part: 'ch1' });
    expect(all.find((n) => n.kind === 'instrument')!.title).toBe('My lead');
    expect(face(PROTOCELL, 'events-ch1-0', k).groups[0]!.params[0]).toMatchObject({ value: 'Sequencer', domain: { choices: ['Off', 'Sequencer'] } });
    expect(face(PROTOCELL, 'events-ch1-0', k).groups[0]!.params.slice(1)).toMatchObject([
      { label: 'pattern' },
      { label: 'runs by', value: 'Trigger', domain: { choices: ['Transport', 'Gate', 'Trigger'] } },
      { label: 'transposes at', value: 'Beat', domain: { choices: ['Off', 'Beat', 'Bar', 'Loop', 'Chord'] } },
    ]);
    const plays = face(PROTOCELL, 'voice-ch1-0', k).groups[0]!.params[0]!;
    expect(plays.value).toBe('My lead');
    expect(deviceValue(PROTOCELL, 'cells.instrument', 'My lead', k)!.to).toBe(13 * 129);
    const level = face(PROTOCELL, 'mix', k).groups[0]!.params[0]!;
    expect(level.domain).toMatchObject({ lo: 0, hi: 1 });
    expect(level.value).toBeCloseTo(0.5, 3);
    expect(deviceValue(PROTOCELL, 'ch1.level', 1, k)!.to).toBe(16383);
    expect(deviceValue(PROTOCELL, 'ch1.processor', 'Sequencer', k)!.to).toBe(8192);
  });
});
