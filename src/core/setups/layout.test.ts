import { describe, expect, it } from 'vitest';
import { driverOf } from '../devices';
import { COMPUTER, readEntry, type DevicePage, type LibraryPage } from '../format/library';
import { GAP, HEAD, LABEL_ROOM, ROW, USB_ROW, columnsOf, graphOf, heightOf, placesOf, sidesOf, widthOf } from './index';

const device = (name: string, driver: string, extra = ''): DevicePage =>
  (readEntry(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as { page: LibraryPage }).page as DevicePage;
const ct = device('ct', 'circuit-tracks', 'port: Circuit Tracks\n');
const ep = device('ep', 'ep-133', 'port: EP-133 KO II\naudio: EP-133 KO II\n');
const card = device('card', 'soundcard', 'audio: Scarlett 2i2 USB\n');
const pages = new Map([ct, ep, card].map((d) => [d.name, d]));
const { nodes, wires } = graphOf(
  { devices: ['devices/ct', 'devices/ep', 'devices/card'], routes: [{ from: 'devices/ct', to: 'devices/card', signal: 'audio' }] },
  (n) => pages.get(n),
  driverOf,
);
const node = (id: string) => nodes.find((n) => n.id === id)!;

describe("a setup's graph (decisions 051 and 053, cell-universe#80)", () => {
  it('makes each node as tall as its rows: a USB cable one row, the computer’s all on its left', () => {
    // the Circuit Tracks: its USB, then six outs (MIDI Out, Thru, outputs, headphones, sync, microSD); three ins
    expect(sidesOf(node('devices/ct')).right[0]).toEqual({ key: USB_ROW });
    expect(heightOf(node('devices/ct'))).toBe(HEAD + 7 * ROW);
    // the computer: its USB, and the Scarlett's inputs and outputs as its ports
    expect(sidesOf(node(COMPUTER)).left.map((r) => r.anchor?.label ?? r.key)).toEqual([USB_ROW, 'card inputs', 'card outputs']);
    expect(sidesOf(node(COMPUTER)).right).toEqual([]);
    expect(heightOf(node(COMPUTER))).toBe(HEAD + 3 * ROW);
  });

  it('stands the devices a column before the computer, its column after theirs, each column centred', () => {
    expect(nodes.map((n) => n.id)).toEqual([COMPUTER, 'devices/ct', 'devices/ep']);
    // no route between two devices: both next to the computer
    expect(Object.fromEntries(columnsOf(nodes, wires))).toEqual({ [COMPUTER]: 1, 'devices/ct': 0, 'devices/ep': 0 });
    const at = placesOf(nodes, wires);
    const h = (id: string) => heightOf(node(id));
    expect(at.get(COMPUTER)).toEqual({ x: at.get(COMPUTER)!.x, y: Math.round(-h(COMPUTER) / 2) });
    expect(at.get(COMPUTER)!.x).toBeGreaterThanOrEqual(widthOf(node('devices/ct')) + LABEL_ROOM);
    const tall = h('devices/ct') + h('devices/ep') + GAP;
    expect([at.get('devices/ct')!.y, at.get('devices/ep')!.y].sort((a, b) => a - b)).toEqual([
      Math.round(-tall / 2),
      Math.round(-tall / 2 + h(at.get('devices/ct')!.y < at.get('devices/ep')!.y ? 'devices/ct' : 'devices/ep') + GAP),
    ]);
    expect(at.size).toBe(3);
  });

  it('stands a device after those whose audio it takes, MIDI back to them no loop', () => {
    const chain = graphOf(
      {
        devices: ['devices/ct', 'devices/ep', 'devices/card'],
        routes: [
          { from: 'devices/ct', to: 'devices/ep', signal: 'audio' },
          { from: 'devices/ep', to: 'devices/card', signal: 'audio' },
          { from: 'devices/ep', to: 'devices/ct', signal: 'midi' },
        ],
      },
      (n) => pages.get(n),
      driverOf,
    );
    expect(Object.fromEntries(columnsOf(chain.nodes, chain.wires))).toEqual({ [COMPUTER]: 2, 'devices/ct': 0, 'devices/ep': 1 });
    const at = placesOf(chain.nodes, chain.wires);
    expect(at.get('devices/ct')!.x).toBe(0);
    expect(at.get('devices/ep')!.x).toBeGreaterThan(widthOf(node('devices/ct')));
    expect(at.get(COMPUTER)!.x).toBeGreaterThan(at.get('devices/ep')!.x + widthOf(node('devices/ep')));
  });

  it('keeps a place the person kept', () => {
    const at = placesOf(nodes, wires, [
      { node: 'devices/ct', x: 5, y: 7 },
      { node: 'devices/gone', x: 1, y: 1 },
    ]);
    expect(at.get('devices/ct')).toEqual({ x: 5, y: 7 });
    expect(at.has('devices/gone')).toBe(false);
  });
});
