import { describe, expect, it } from 'vitest';
import { driverFor } from '../devices';
import { COMPUTER, readEntry, type DevicePage, type LibraryPage, type SetupPage } from '../format/library';
import { edgesOf, netEnds, netOf } from '../graph';
import { columnsOf, CONTROLS_ROW, graphOf, setupGraphOf, USB_ROW, usbRowOf } from './index';

const device = (name: string, driver: string, extra = ''): DevicePage =>
  (readEntry(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as { page: LibraryPage }).page as DevicePage;
const ct = device('ct', 'circuit-tracks', 'port: Circuit Tracks\n');
const ep = device('ep', 'ep-133', 'port: EP-133 KO II\naudio: EP-133 KO II\n');
const card = device('card', 'soundcard', 'audio: Scarlett 2i2 USB\n');
const pages = new Map([ct, ep, card].map((d) => [d.name, d]));
const DEVICES = ['devices/ct', 'devices/ep', 'devices/card'];
const graph = (routes: SetupPage['routes'], devices: readonly string[] = DEVICES) => graphOf({ devices, routes }, (n) => pages.get(n), driverFor);
const { nodes, wires } = graph([{ from: 'devices/ct', to: 'devices/card', signal: 'audio' }]);

describe("a setup's columns (decisions 051 and 053, cell-universe#80)", () => {
  it('are the devices next to the computer, itself after them, where no route joins two', () => {
    expect(nodes.map((n) => n.id)).toEqual([COMPUTER, 'devices/ct', 'devices/ep']);
    expect(Object.fromEntries(columnsOf(nodes, wires))).toEqual({ [COMPUTER]: 1, 'devices/ct': 0, 'devices/ep': 0 });
  });

  it('put a device after those whose audio it takes, MIDI back to them no loop', () => {
    const chain = graph([
      { from: 'devices/ct', to: 'devices/ep', signal: 'audio' },
      { from: 'devices/ep', to: 'devices/card', signal: 'audio' },
      { from: 'devices/ep', to: 'devices/ct', signal: 'midi' },
    ]);
    expect(Object.fromEntries(columnsOf(chain.nodes, chain.wires))).toEqual({ [COMPUTER]: 2, 'devices/ct': 0, 'devices/ep': 1 });
  });
});

describe('a setup as a graph (decision 207)', () => {
  const said = setupGraphOf(nodes, wires);
  const rows = (id: string) => said.graph.nodes.find((n) => n.id === id)!.rows;

  it('has a row a jack’s signal, a device’s USB cable one wire into a row of its own on the computer', () => {
    expect(rows('devices/ct')[0]).toMatchObject({ id: USB_ROW, label: 'USB' });
    expect(rows(COMPUTER).map((r) => r.label)).toEqual(['USB · ct', 'USB · ep', 'card inputs', 'card outputs']);
    expect(said.graph.wires[0]).toBe(`[[devices/ct#usb]] > [[computer#${usbRowOf('devices/ct')}]]`);
    expect(said.lines.map((l) => l.wires.length)).toEqual([2, 4, 1]);
    // every wire joins, a jack's name with slashes in it among them
    expect(
      edgesOf(said.graph)
        .map((e) => [e.from[0]!.node, e.from[0]!.row, e.to[0]!.node, e.to[0]!.row])
        .at(-1),
    ).toEqual(['devices/ct', 'outputs.audio.out', COMPUTER, 'devices/card#inputs.audio.in']);
    expect(edgesOf(said.graph)).toHaveLength(said.graph.wires.length);
  });

  it('gives a route to no jack known a row that says so, and controls bound one of their own', () => {
    const odd = graph([{ from: 'devices/gone', to: 'devices/ct', signal: 'audio' }], ['devices/ct', 'devices/ep']);
    const g = setupGraphOf(odd.nodes, odd.wires, [{ from: 'devices/ep', channel: 1, cc: 20, to: 'devices/ct', knob: 'cutoff' }]);
    expect(g.graph.nodes.find((n) => n.id === 'devices/gone')!.rows).toMatchObject([{ label: 'Audio, by no jack known' }]);
    expect(g.lines.at(-1)).toMatchObject({ from: 'devices/ep', to: 'devices/ct', wires: [], controls: [{ cc: 20 }] });
    expect(g.graph.nodes.find((n) => n.id === 'devices/ct')!.rows.at(-1)).toMatchObject({ id: CONTROLS_ROW });
    expect(edgesOf(g.graph)).toHaveLength(g.lines.length);
  });

  it('draws what comes in beside what goes out, each wire’s id its line’s, two cables of the same jacks told apart', () => {
    const split = graph([1, 2].map((c) => ({ from: 'devices/ct', to: 'devices/card', signal: 'audio', channels: { out: [c], in: [c] } })));
    const g = setupGraphOf(split.nodes, split.wires);
    const net = netOf(g.graph, { ranks: g.ranks, facing: 20, room: { 'devices/ct': { foot: 40 } } });
    expect(net.wires.map((w) => w.id)).toEqual(g.lines.map((l) => l.id));
    expect(new Set(net.wires.map((w) => w.id)).size).toBe(net.wires.length);
    const at = net.nodes.find((n) => n.id === 'devices/ct')!;
    const [first, last] = [at.rows.filter((r) => r.side === 'in'), at.rows.filter((r) => r.side === 'out')];
    // three in, seven out: as high as the taller side, and its foot
    expect([first.length, last.length]).toEqual([3, 7]);
    expect(first[0]!.y).toBe(last[0]!.y);
    expect(at.h).toBe(last.at(-1)!.y + 10 + 40 + 8);
  });

  it('keeps a node where it was put by hand, its wires with it', () => {
    const net = netOf(said.graph, {
      ranks: said.ranks,
      facing: 20,
      placed: { [COMPUTER]: { x: 900, y: -40 }, 'devices/ct': { x: 5, y: 7 }, 'devices/ep': { x: 5, y: 400 }, 'devices/gone': { x: 1, y: 1 } },
    });
    const at = (id: string) => net.nodes.find((n) => n.id === id)!;
    expect([at('devices/ct').x, at('devices/ct').y]).toEqual([0, 47]);
    expect([at(COMPUTER).x, at(COMPUTER).y]).toEqual([895, 0]);
    expect(netEnds(net).ends[0]).toMatchObject({ sx: at('devices/ct').w, tx: 895 });
  });
});
