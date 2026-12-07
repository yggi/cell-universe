import { describe, expect, it } from 'vitest';
import { driverOf } from '../devices';
import { COMPUTER, readEntry, type DevicePage, type LibraryPage } from '../format/library';
import { COLUMN, GAP, HEAD, ROW, USB_ROW, columnOf, graphOf, heightOf, placesOf, sidesOf } from './index';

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

  it('stands what only plays at the left and below, the audio interfaces in the middle, the computer once at the right', () => {
    expect(nodes.map((n) => n.id)).toEqual([COMPUTER, 'devices/ct', 'devices/ep']);
    expect([COMPUTER, 'devices/ct', 'devices/ep'].map((n) => columnOf(n, wires))).toEqual([2, 0, 1]);
    const at = placesOf(nodes, wires);
    const h = (id: string) => heightOf(node(id));
    expect(at.get(COMPUTER)).toEqual({ x: 2 * COLUMN, y: Math.round(-h(COMPUTER) / 2) });
    expect(at.get('devices/ep')).toEqual({ x: COLUMN, y: Math.round(-h('devices/ep') / 2) });
    // below the interfaces' column, so its wires to the computer pass them by
    expect(at.get('devices/ct')!.y).toBe(Math.round(h('devices/ep') / 2 + GAP));
    expect(at.size).toBe(3);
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
