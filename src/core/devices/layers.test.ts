import { describe, expect, it } from 'vitest';
import type { Capability } from './driver';
import type { DeviceClock } from './clock';
import type { DeviceParameter } from './state';
import { foldFirmware, type Firmware } from './firmware';
import { layerProblems, stackOf, type Layer } from './layers';
import { LOCAL_DRIVER, LOCAL_LAYERS } from './local/index';
import { DRIVERS } from './packages';

const hardware = { id: 'box', name: 'Box', maker: 'Maker', recovery: 'none', ports: [] };
const says = (what: string): Capability => ({ what, tier: 'read', standing: 'done', via: 'a test' });
// only what the stack reads of a parameter: its id, and its name to tell two of one id apart
const param = (id: string, name = id) => ({ id, name }) as unknown as DeviceParameter;
const tool = (id: string) => ({ id, label: id, group: 'edit' as const, roles: [] });
const clock: DeviceClock = { runs: { follows: false, seen: 'a test' } };
const other: DeviceClock = { runs: { follows: true, seen: 'another' } };

describe('a driver is its hardware plus a stack of layers', () => {
  it('gathers engines each once, parameters by id in place, tools by id, and one layer for any other field', () => {
    const layers: Layer[] = [
      { id: 'a', capability: says('a'), gives: { engines: ['x'], parameters: [param('p'), param('q')], tools: [tool('t')] } },
      { id: 'b', gives: { engines: ['x', 'y'], parameters: [param('p', 'P again')], tools: [tool('u')], clock } },
      { id: 'c', capability: says('c'), gives: {} },
    ];
    const d = stackOf(hardware, layers);
    expect(d.engines).toEqual(['x', 'y']);
    expect(d.parameters?.map((p) => [p.id, p.name])).toEqual([
      ['p', 'P again'],
      ['q', 'q'],
    ]);
    expect(d.tools?.map((t) => t.id)).toEqual(['t', 'u']);
    expect(d.clock).toBe(clock);
    expect(d.capabilities.map((c) => c.what)).toEqual(['a', 'c']);
    expect(d.id).toBe('box');
  });

  it('refuses a field given twice unless the later layer says it overrides it', () => {
    const twice: Layer[] = [
      { id: 'a', gives: { clock } },
      { id: 'b', gives: { clock: other } },
    ];
    expect(layerProblems('box', twice)).toEqual(["box: clock is given by a and b, and b doesn't say it overrides it"]);
    expect(() => stackOf(hardware, twice)).toThrow(/clock is given by a and b/);
    const over: Layer[] = [twice[0]!, { ...twice[1]!, overrides: ['clock'] }];
    expect(stackOf(hardware, over).clock).toBe(other);
  });

  it('names a layer twice, one standing on a layer not below it, an override of nothing, and a tool given twice', () => {
    expect(
      layerProblems('box', [
        { id: 'a', requires: ['b'], gives: { tools: [tool('t')] } },
        { id: 'b', overrides: ['samples'], gives: { tools: [tool('t')] } },
        { id: 'a', gives: {} },
      ]),
    ).toEqual([
      'box: its layer a stands on b, which is not below it',
      'box: its layer b overrides samples, which no layer below it gives',
      'box: its tool t is given by a and b',
      'box: its layer a is stacked twice',
    ]);
  });

  it('folds a firmware release as a stack of its layers', () => {
    const v1: Firmware = { id: 'stock@1', line: 'stock', version: '1', seen: 'a test', adds: [{ id: 'a', gives: { clock } }] };
    const v2: Firmware = { id: 'stock@2', line: 'stock', version: '2', seen: 'a test', base: v1, adds: [{ id: 'b', gives: { clock: other } }] };
    expect(() => foldFirmware(hardware, v2)).toThrow(/clock is given by a and b/);
  });

  it('builds this computer from its hardware and its layers, each a capability', () => {
    expect(layerProblems('local', LOCAL_LAYERS)).toEqual([]);
    expect(LOCAL_DRIVER.capabilities.map((c) => c.what)).toEqual(LOCAL_LAYERS.map((l) => l.capability?.what));
    expect(LOCAL_DRIVER.engines).toEqual(['cells', 'browser-synth', 'samples', 'circuit']);
    expect(LOCAL_DRIVER.jacks?.length).toBeGreaterThan(0);
  });

  it('holds every driver the app knows (each built, its stack refused at once where it has a problem)', () => {
    expect(DRIVERS.length).toBeGreaterThan(5);
  });
});
