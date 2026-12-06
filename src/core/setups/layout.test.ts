import { describe, expect, it } from 'vitest';
import { driverOf } from '../devices';
import { COMPUTER, readEntry, type DevicePage, type LibraryPage } from '../format/library';
import { COLUMN, GAP, HEAD, PLAYS, ROW, columnOf, graphOf, heightOf, placesOf } from './index';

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

describe("a setup's graph (decisions 051 and 053)", () => {
  it('makes each node as tall as its jacks: a row for each stream on its taller side', () => {
    // the Circuit Tracks: seven outs (USB MIDI, MIDI Out, Thru, outputs, headphones, sync, microSD), four ins
    expect(heightOf(node('devices/ct'))).toBe(HEAD + 7 * ROW);
    expect(heightOf(node(COMPUTER))).toBe(HEAD + 2 * ROW);
  });

  it('stands what only plays at the left and below, the audio interfaces in the middle, the computer at the right', () => {
    expect([COMPUTER, 'devices/ct', 'devices/ep', 'devices/card'].map((n) => columnOf(n, wires))).toEqual([2, 0, 1, 1]);
    const at = placesOf(nodes, wires);
    const h = (id: string) => heightOf(node(id));
    expect(at.get(COMPUTER)).toEqual({ x: 2 * COLUMN, y: Math.round(-h(COMPUTER) / 2) });
    // a column by title, centred: card above ep
    const middle = h('devices/card') + GAP + h('devices/ep');
    expect(at.get('devices/card')).toEqual({ x: COLUMN, y: Math.round(-middle / 2) });
    expect(at.get('devices/ep')).toEqual({ x: COLUMN, y: Math.round(-middle / 2 + h('devices/card') + GAP) });
    // below the interfaces' column, so its wires to the computer pass them by
    expect(at.get('devices/ct')!.y).toBe(Math.round(middle / 2 + GAP));
    // the computer as it plays, a column left of the leftmost, so its wires run right too
    expect(at.get(PLAYS)).toEqual({ x: -COLUMN, y: at.get(COMPUTER)!.y });
  });

  it('keeps a place the person kept', () => {
    const at = placesOf(nodes, wires, [
      { node: 'devices/ct', x: 5, y: 7 },
      { node: 'devices/gone', x: 1, y: 1 },
    ]);
    expect(at.get('devices/ct')).toEqual({ x: 5, y: 7 });
    expect(at.get(PLAYS)!.x).toBe(Math.min(5, COLUMN) - COLUMN);
  });
});
