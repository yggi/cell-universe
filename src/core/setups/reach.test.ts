import { describe, expect, it } from 'vitest';
import { driverFor, pageFor, GENERIC_MIDI_DRIVER } from '../devices';
import { readEntry, type DevicePage, type Route } from '../format/library';
import { getsThrough, graphOf, reachOf } from './index';

const device = (name: string, driver: string, extra = ''): DevicePage =>
  (readEntry(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as { page: DevicePage }).page;
const attic = device(
  'attic',
  'midi-device',
  'jacks:\n  - label: MIDI In\n    in: midi\n  - label: MIDI Thru\n    out: midi\n    thru: midi-in\nparts:\n  - name: synth1\n    channel: 1\n',
);
const cellar = device('cellar', 'midi-device', 'jacks:\n  - label: MIDI In\n    in: midi\n  - label: MIDI Out\n    out: midi\n');
const box = device('box', 'midi-device', 'port: USB MIDI\njacks:\n  - label: Out\n    out: midi\n    thru: usb\n  - label: Mute\n    out: midi\n');
const keys = device('keys', 'midi-device', 'port: Keys\njacks:\n  - label: USB\n    in: midi\n    out: midi\n    usb: true\n    thru: in\n  - label: In\n    in: midi\n');
const ct = device('ct', 'circuit-tracks', 'port: Circuit Tracks\n');
const pages = new Map([attic, cellar, box, keys, ct].map((d) => [d.name, d]));
const cable = (from: string, out: string, to: string, into = 'midi-in'): Route => ({
  from: `devices/${from}`,
  out,
  to: `devices/${to}`,
  in: into,
  signal: 'midi',
});
const graph = (...routes: Route[]) => graphOf({ devices: [], routes }, (n) => pages.get(n), driverFor);
const here = () => true;

describe('a device played through a cable (decision 213)', () => {
  it('goes over the port of a device that passes it on, and on through the next', () => {
    const g = graph(cable('box', 'out', 'attic'), cable('attic', 'midi-thru', 'cellar'));
    expect(reachOf(g, 'devices/attic', 'to', here)).toEqual({ past: ['devices/box'], by: 'devices/box', at: 'box’s Out' });
    expect(reachOf(g, 'devices/cellar', 'to', here)).toEqual({ past: ['devices/box', 'devices/attic'], by: 'devices/box', at: 'attic’s MIDI Thru' });
    expect(reachOf(g, 'devices/attic', 'to', () => false)).toBeUndefined();
    expect(reachOf(g, 'devices/attic', 'to', here, undefined, (w) => w.via === 'cable')).toBeUndefined();
  });

  it('never takes a device to pass what neither its driver nor its page says it does', () => {
    expect(reachOf(graph(cable('box', 'mute', 'attic')), 'devices/attic', 'to', here)).toBeUndefined();
    expect(reachOf(graph(cable('ct', 'midi-thru', 'attic')), 'devices/attic', 'to', here)).toBeUndefined();
  });

  it('takes no cable whose jack its page leaves open, where several would do', () => {
    const { out: _out, ...open } = cable('box', 'out', 'attic');
    expect(reachOf(graph(open), 'devices/attic', 'to', here)).toBeUndefined();
    const { in: _in, ...one } = cable('box', 'out', 'attic');
    expect(reachOf(graph(one), 'devices/attic', 'to', here)?.by).toBe('devices/box');
  });

  it('lets the notes of a Circuit Tracks’ MIDI tracks through, on the channels they are set to, and nothing else', () => {
    const r = reachOf(graph(cable('ct', 'midi-out', 'attic')), 'devices/attic', 'to', here, () => ({ midi1: 1 }))!;
    expect(r).toEqual({ past: ['devices/ct'], by: 'devices/ct', notesOn: [1, 4], at: 'ct’s MIDI Out' });
    expect([[0x90, 60, 1], [0x91, 60, 1], [0xb0, 7, 1]].map((d) => getsThrough(r, d))).toEqual([true, false, false]); // prettier-ignore
  });

  it('is heard back over a device that passes its jack on to its USB', () => {
    expect(reachOf(graph(cable('cellar', 'midi-out', 'keys', 'in')), 'devices/cellar', 'from', here)).toEqual({
      past: ['devices/keys'],
      by: 'devices/keys',
      at: 'keys’s In',
    });
  });

  it('is no stranger’s page: one plugged in that no driver knows is not taken for it', () => {
    expect(pageFor(GENERIC_MIDI_DRIVER, 'port', 'Mystery Synth', [attic])).toBeUndefined();
  });
});
