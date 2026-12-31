import { describe, expect, it } from 'vitest';
import { driverOf, graphOf, type DevicePage } from '../../core';
import { cableOf, joinable, outsideOf } from './outside';

const device = (name: string, driver: string): DevicePage => ({ kind: 'device', name, title: name, driver, tags: [], body: '', meta: {} }) as unknown as DevicePage;
const pages = new Map([device('ct', 'circuit-tracks'), device('mixer', 'livetrak-l6max'), device('ep', 'ep-133')].map((p) => [p.name, p]));
const graph = (routes: Parameters<typeof graphOf>[0]['routes'], devices = ['ct', 'mixer']) =>
  graphOf(
    { devices, routes },
    (n) => pages.get(n),
    (p) => driverOf(p.driver),
  );

describe('a device’s outside (decision 214)', () => {
  it('is the device with all its jacks and what a cable joins it to, those with the jacks in use alone', () => {
    const { nodes, wires } = graph([{ from: 'ct', to: 'mixer', signal: 'audio', out: 'output', in: '1/2' }]);
    const own = outsideOf(nodes, wires, 'ct');
    const ct = own.nodes.find((n) => n.id === 'ct')!;
    expect(ct.anchors).toEqual(nodes.find((n) => n.id === 'ct')!.anchors);
    const mixer = own.nodes.find((n) => n.id === 'mixer')!;
    expect(mixer.anchors.filter((a) => !a.jack.usb).length).toBeLessThanOrEqual(1);
    expect(own.wires.every((w) => w.from === 'ct' || w.to === 'ct')).toBe(true);
  });
  it('leaves out what no cable joins it to', () => {
    const { nodes, wires } = graph([], ['ct', 'mixer']);
    expect(outsideOf(nodes, wires, 'ct').nodes.map((n) => n.id)).not.toContain('mixer');
  });
  it('a jack is joined to those that take what it gives, the cable said from the one that gives', () => {
    const { nodes } = graph([], ['ct', 'ep']);
    const [ct, ep] = ['ct', 'ep'].map((id) => nodes.find((n) => n.id === id)!);
    const out = ct!.anchors.find((a) => !a.jack.usb && a.stream.signal === 'midi' && a.stream.direction === 'out')!;
    const to = joinable(nodes, 'ct', out).find((x) => x.node.id === 'ep')!;
    expect(to.anchors.every((a) => a.stream.direction === 'in' && a.stream.signal === 'midi')).toBe(true);
    const cable = cableOf({ node: ct!, anchor: out }, { node: ep!, anchor: to.anchors[0]! });
    expect(cable).toMatchObject({ from: 'ct', to: 'ep', signal: 'midi' });
    // from the jack that takes, the same cable
    expect(cableOf({ node: ep!, anchor: to.anchors[0]! }, { node: ct!, anchor: out })).toEqual(cable);
    // read back, it stands at both jacks
    expect(graph([cable], ['ct', 'ep']).wires.find((w) => w.via === 'cable')).toMatchObject({ out: out.key, in: to.anchors[0]!.key });
  });
});
