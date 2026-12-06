import { describe, expect, it } from 'vitest';
import { driverOf } from '../devices';
import { COMPUTER, readEntry, type DevicePage, type LibraryPage } from '../format/library';
import { COLUMN, LANE, ROW, columnOf, graphOf, lanesOf, placesOf, wirePath } from './index';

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

describe("a setup's graph (decision 049)", () => {
  it('stands what only plays at the left and below, the audio interfaces in the middle, the computer at the right', () => {
    expect([COMPUTER, 'devices/ct', 'devices/ep', 'devices/card'].map((n) => columnOf(n, wires))).toEqual([2, 0, 1, 1]);
    const at = placesOf(nodes, wires);
    expect(at.get(COMPUTER)).toEqual({ x: 2 * COLUMN, y: 0 });
    // below the two interfaces' column, so its wires to the computer pass them by
    expect(at.get('devices/ct')).toEqual({ x: 0, y: 1.75 * ROW });
    // a column by title, centred: card above ep
    expect(at.get('devices/card')).toEqual({ x: COLUMN, y: -ROW / 2 });
    expect(at.get('devices/ep')).toEqual({ x: COLUMN, y: ROW / 2 });
  });

  it('keeps wires between the same two nodes apart, a wire and its return on either side', () => {
    const lanes = lanesOf(wires);
    expect(lanes.size).toBe(wires.length);
    // the cable alone between ct and card takes the line
    expect(lanes.get('audio:cable:devices/ct>devices/card')).toBe(0);
    // ep has MIDI and audio both ways: four lanes, each its own, spaced by LANE as they read on the page
    const ep4 = wires.filter((w) => w.from === 'devices/ep' || w.to === 'devices/ep');
    expect(ep4).toHaveLength(4);
    const onPage = ep4.map((w) => (w.from <= w.to ? 1 : -1) * lanes.get(w.key)!).sort((a, b) => a - b);
    expect(onPage).toEqual([-1.5, -0.5, 0.5, 1.5].map((l) => l * LANE));
  });

  it('draws a wire from edge to edge, in its lane', () => {
    const a = { x: 0, y: 0, width: 100, height: 40 };
    const b = { x: 300, y: 0, width: 100, height: 40 };
    expect(wirePath(a, b, 0)).toEqual({ path: 'M 100 20 Q 200 20 300 20', x: 200, y: 20 });
    // to the left of the way right is up the page; the way back's left is down
    expect(wirePath(a, b, 10).y).toBeLessThan(20);
    expect(wirePath(b, a, 10).y).toBeGreaterThan(20);
  });
});
