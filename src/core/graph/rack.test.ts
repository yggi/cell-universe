// A graph as a rack (decision 207): the grid on its side, on a device's inside.
import { describe, expect, it } from 'vitest';
import { deviceGraph, driverOf } from '../devices';
import { deviceNet } from '../perform/device-net';
import { gridOf, netOf, rackOf } from './index';

const d = driverOf('circuit-tracks')!;
const net = netOf(deviceGraph(d)!, deviceNet(d, { id: 'd', value: () => undefined, wires: [], title: (x) => x }));

describe('a rack (decision 207)', () => {
  it('stands the grid’s lines as columns and its columns as rows', () => {
    const [rack, grid] = [rackOf(net), gridOf(net)];
    expect(rack.columns).toEqual(grid.lines);
    expect(rack.rows).toEqual(grid.columns);
  });
  it('stands the mixer across every track that goes into it', () => {
    const { columns, frames } = rackOf(net);
    const labels = columns.map((c) => c.label);
    const mixer = frames.get('mixer')!;
    expect([mixer.from <= labels.indexOf('Synth 1'), mixer.to >= labels.indexOf('Drum 4')]).toEqual([true, true]);
  });
});
