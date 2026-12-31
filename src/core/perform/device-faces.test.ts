import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER as CT, deviceGraph, DRIVERS, driverOf, type Driver } from '../devices';
import { parametersIn, type Graph } from '../graph';
import { deviceClockFace, deviceValue, panelOf, type DeviceNodeFace, type NodeAt } from './device-faces';
import type { DeviceStageKnows } from './device-net';
import { readoutOf } from './face';

const PROTOCELL = driverOf('microcell-protocell')!;
const knows = (values: Record<string, number> = {}, more: Partial<DeviceStageKnows> = {}): DeviceStageKnows => ({
  id: 'd',
  value: (id) => values[id],
  wires: [],
  title: (x) => x,
  ...more,
});
const panel = (d: Driver, at: string, k = knows(), folded?: ReadonlySet<string>): DeviceNodeFace => {
  const [node = '', row] = at.split('/');
  return panelOf(d, deviceGraph(d)!, { node, ...(row ? { row } : {}) }, k, folded);
};
const labels = (f: DeviceNodeFace) => f.groups.map((g) => [g.label, g.params.map((p) => p.label)]);
const places = (g: Graph): NodeAt[] => g.nodes.flatMap((n) => [{ node: n.id }, ...n.rows.map((r) => ({ node: n.id, row: r.id })), ...(n.graph ? places(n.graph) : [])]);

describe('what each place of a device’s graph sets (decisions 200 and 207)', () => {
  it.each(DRIVERS.flatMap((d) => (deviceGraph(d) ? [[d.id, d] as const] : [])))('%s: every parameter is set somewhere, every place says something', (_, d) => {
    const g = deviceGraph(d)!;
    const k = knows();
    const set = new Set<string>();
    for (const at of places(g)) {
      const f = panelOf(d, g, at, k);
      expect(f.groups.length > 0 || !!f.says, JSON.stringify(at)).toBe(true);
      for (const p of f.groups.flatMap((x) => x.params)) {
        set.add(p.name);
        expect(deviceValue(d, p.name, p.value, k), p.name).toBeDefined();
      }
    }
    const shown = parametersIn(g).filter((id) => d.parameters?.find((p) => p.id === id)?.address.kind !== 'menu');
    expect(shown.filter((p) => !set.has(p))).toEqual([]);
  });
  it('a device’s own clock: what runs it and sets it, and whether it follows another', () => {
    const own = deviceClockFace(PROTOCELL, knows({ 'clock.play': 16383, 'clock.source': 0 }))!;
    expect(own).toMatchObject({ playing: true, follows: false });
    expect(own.params.map((p) => p.label)).toEqual(['tempo', 'clock from', 'click']);
    expect(own.params[0]!.value).toBeCloseTo(120, 1);
    expect(deviceClockFace(PROTOCELL, knows({ 'clock.source': 16383 }))).toMatchObject({ playing: false, follows: true });
    expect(deviceClockFace(CT, knows())).toBeUndefined();
  });
  it('the Circuit Tracks: a synth’s patch and macros, a strip’s own row, what is inside its mixer, how much of each', () => {
    const synth = labels(panel(CT, 'synths/synth1'));
    expect(synth[0]).toEqual([undefined, ['plays']]);
    expect(synth[1]![1]).toHaveLength(8);
    expect(labels(panel(CT, 'sampler/drum2'))).toEqual([[undefined, ['sample', 'pitch', 'decay', 'distortion', 'EQ']]]);
    expect(labels(panel(CT, 'mixer/synth1'))).toEqual([[undefined, ['level', 'pan', 'ducked by', 'reverb', 'delay']]]);
    expect(labels(panel(CT, 'mixer')).map(([l]) => l)).toEqual(['Synth 1', 'Synth 2', 'Drum 1', 'Drum 2', 'Drum 3', 'Drum 4', 'Reverb', 'Delay', 'Master filter']);
    expect(labels(panel(CT, 'reverb'))[1]).toEqual(['how much of each', ['Synth 1', 'Synth 2', 'Drum 1', 'Drum 2', 'Drum 3', 'Drum 4']]);
    expect(panel(CT, 'channels').says).toMatch(/Setup view/);
  });
  it('a value the device never told is not known, one it told is, and one its driver says it starts with is that (decision 214)', () => {
    const macro = (k?: DeviceStageKnows) => panel(CT, 'synths/synth1', k).groups[1]!.params[0]!;
    expect(macro()).toMatchObject({ unknown: true });
    expect(readoutOf(macro())).toBe('–');
    const told = macro(knows({ [macro().name]: 64 }));
    expect(told.unknown).toBeUndefined();
    expect(readoutOf(told)).toBe('64');
  });
  it('the L6max: a send by the row it leaves by, an input’s switch at its router', () => {
    const d = driverOf('zoom-livetrak-l6max')!;
    expect(labels(panel(d, 'mixer/aux-2'))).toEqual([['how much of each', [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `CH ${n}`)]]);
    expect(panel(d, 'ch-7-in').groups.flatMap((g) => g.params.map((p) => p.name))).toEqual(['usb-1-2']);
  });
  it('protocell: a channel’s processor and what runs it, its instrument by name, a level read as it is, a channel given one of its own', () => {
    const k = knows({ 'ch1.processor': 8192, 'ch1.level': 8192, 'cells.instrument': 13 * 129 }, { programs: { 'cells.instrument': { 13: 'My lead' } } });
    const processor = panel(PROTOCELL, 'processors/ch1', k).groups[0]!.params;
    expect(processor[0]).toMatchObject({ value: 'Sequencer', domain: { choices: ['Off', 'Sequencer'] } });
    expect(processor.slice(1)).toMatchObject([
      { label: 'pattern' },
      { label: 'runs by', value: 'Trigger', domain: { choices: ['Transport', 'Gate', 'Trigger'] } },
      { label: 'transposes at', value: 'Beat', domain: { choices: ['Off', 'Beat', 'Bar', 'Loop', 'Chord'] } },
    ]);
    expect(panel(PROTOCELL, 'voices/ch1', k).groups[0]!.params[0]!.value).toBe('My lead');
    expect(deviceValue(PROTOCELL, 'cells.instrument', 'My lead', k)!.to).toBe(13 * 129);
    const level = panel(PROTOCELL, 'mixer/ch1', k).groups[0]!.params[0]!;
    expect(level.domain).toMatchObject({ lo: 0, hi: 1 });
    expect(level.value).toBeCloseTo(0.5, 3);
    expect(deviceValue(PROTOCELL, 'ch1.level', 1, k)!.to).toBe(16383);
    expect(deviceValue(PROTOCELL, 'ch1.processor', 'Sequencer', k)!.to).toBe(8192);
    expect(panel(PROTOCELL, 'channels/ch4', k).groups[0]!.params[0]).toMatchObject({ label: 'plays', value: 'none of its own' });
    expect(panel(PROTOCELL, 'voices', k, new Set(['ch4'])).groups.map((g) => g.label)).not.toContain('Channel 4');
  });
});
