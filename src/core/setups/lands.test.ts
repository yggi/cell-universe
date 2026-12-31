import { describe, expect, it } from 'vitest';
import { channelsFor, driverFor } from '../devices';
import { readEntry, type DevicePage, type Route } from '../format/library';
import { cabledTo, graphOf, landsAs, landsWords } from './index';

const device = (name: string, driver: string, extra: string): DevicePage =>
  (readEntry(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as { page: DevicePage }).page;
const ct = device('ct', 'circuit-tracks', 'port: Circuit Tracks\n');
const attic = device(
  'attic',
  'midi-device',
  'jacks:\n  - label: MIDI In\n    in: midi\nparts:\n  - name: synth1\n    channel: 3\nprograms:\n  - part: synth1\n    program: 1\n    name: epiano\ncontrols:\n  - name: waveform\n    part: synth1\n    cc: 10\n    values:\n      - name: sine\n        from: 0\n        to: 25\n      - name: square\n        from: 26\n        to: 50\n  - name: tone\n    part: synth1\n    cc: 42\n    when: 1\n',
);
const pages = new Map([ct, attic].map((d) => [d.name, d]));
const cable: Route = { from: 'devices/ct', out: 'midi-out', to: 'devices/attic', in: 'midi-in', signal: 'midi' };
const graph = (...routes: Route[]) => graphOf({ devices: [], routes }, (n) => pages.get(n), driverFor);

describe('where what a device sends lands (decision 219)', () => {
  it('is the device its cable leads to, by the stream it leaves by', () => {
    const out = graph(cable).wires.find((w) => w.via !== 'usb')!.out!;
    expect(cabledTo(graph(cable), 'devices/ct', out).map((d) => d.name)).toEqual(['devices/attic']);
    expect(cabledTo(graph(cable), 'devices/ct', 'midi-thru.midi.out')).toEqual([]);
    expect(cabledTo(graph(), 'devices/ct')).toEqual([]);
  });

  it('is said by that device’s names, on the channel it is sent on', () => {
    const d = driverFor(attic)!;
    const ch = channelsFor(d, {});
    const said = (channel: number, number: number) => landsAs(d, ch, { channel, number }).map(landsWords);
    expect(said(3, 10)).toEqual(['waveform (sine, square)']);
    expect(said(3, 42)).toEqual(['tone while epiano']);
    expect(said(4, 10)).toEqual([]);
  });
});
