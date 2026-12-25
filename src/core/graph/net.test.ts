// A graph laid as a net (decision 207), on every device's inside: nothing over anything, every wire between two ports.
import { describe, expect, it } from 'vitest';
import { deviceGraph, DRIVERS, driverOf } from '../devices';
import { deviceNet, type DeviceStageKnows } from '../perform/device-net';
import { netEnds, netOf, type Net, type NetOptions } from './index';

const staged = DRIVERS.flatMap((d) => (deviceGraph(d) ? [[d.id, d] as const] : []));
const knows = (more: Partial<DeviceStageKnows> = {}): DeviceStageKnows => ({ id: 'd', value: () => undefined, wires: [], title: (x) => x, ...more });
const laid = (id: string, o: NetOptions = {}, k = knows()): Net => {
  const d = driverOf(id)!;
  return netOf(deviceGraph(d)!, { ...deviceNet(d, k), ...o });
};
const node = (net: Net, id: string) => net.nodes.find((n) => n.id === id)!;
const from = (net: Net, id: string) => net.wires.filter((w) => w.from === id).map((w) => `${w.fromRow} > ${w.to}/${w.toRow}`);

describe('a net (decision 207)', () => {
  it.each(staged)('%s: no node over another, every wire from the right of one to the left of another', (id) => {
    const net = laid(id);
    for (const [i, a] of net.nodes.entries())
      for (const b of net.nodes.slice(i + 1)) expect(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h, `${a.id} over ${b.id}`).toBe(true);
    const { ends } = netEnds(net);
    expect(ends.every((e) => [e.sx, e.sy, e.tx, e.ty].every(Number.isFinite))).toBe(true);
    // (only what comes back round runs leftwards)
    expect(ends.filter((e) => e.tx <= e.sx).every((e) => net.wires.find((w) => w.id === e.id)!.toRow.endsWith('-return'))).toBe(true);
  });
  it('puts the jacks at its sides, each a node of its own, USB on both', () => {
    const net = laid('circuit-tracks');
    expect(net.nodes.filter((n) => n.jack).map((n) => n.id)).toEqual(['in:midi-in', 'in:usb', 'out:midi-out', 'out:usb', 'out:sync', 'in:inputs', 'out:outputs', 'out:headphones']);
    const right = Math.max(...net.nodes.map((n) => n.x));
    expect(net.nodes.filter((n) => n.jack?.side === 'out').every((n) => n.x === right)).toBe(true);
    expect(node(net, 'in:usb').rows.map((r) => [r.label, !!r.out])).toEqual([
      ['midi', true],
      ['other MIDI', false],
    ]);
  });
  it('draws a channel without an instrument of its own as the one it plays, and led there where asked', () => {
    const few = laid('microcell-protocell');
    expect(node(few, 'channels').rows.map((r) => r.id)).toEqual(['midi', 'ch1', 'ch10']);
    expect(node(few, 'channels').aliases).toBe('14 more, as Channel 1');
    const all = laid('microcell-protocell', { all: true });
    expect(node(all, 'channels').rows).toHaveLength(17);
    expect(node(all, 'voices').rows.map((r) => r.id)).toEqual(['ch1', 'ch10']);
    expect(from(all, 'channels')).toContain('ch4 > voices/ch1');
  });
  it('draws effects in turn as one node, a step a row, what a patch leaves empty passed', () => {
    expect(node(laid('zoom-ms-70cdr'), 'chain-effect1').rows).toHaveLength(6);
    const two = laid(
      'zoom-ms-70cdr',
      {},
      knows({ effects: { effect1: { title: 'Delay', sub: 'delay' }, effect2: 'none', effect3: { title: 'Hall' }, effect4: 'none', effect5: 'none', effect6: 'none' } }),
    );
    expect(node(two, 'chain-effect1').rows.map((r) => [r.label, r.note])).toEqual([
      ['Delay', 'delay'],
      ['Hall', 'not read'],
    ]);
    expect(two.wires.map((w) => `${w.from}/${w.fromRow} > ${w.to}/${w.toRow}`)).toEqual(['in:inputs/audio > chain-effect1/effect1', 'chain-effect1/effect3 > out:outputs/audio']);
  });
  it('tells a wire the switch it is heard by', () => {
    const net = laid('zoom-livetrak-l6max');
    expect(net.wires.filter((w) => w.to === 'ch-7-in').map((w) => w.when)).toEqual([
      { parameter: 'usb-1-2', on: false },
      { parameter: 'usb-1-2', on: true },
    ]);
  });
});
