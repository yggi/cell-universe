// A graph as a rack (decision 207): the grid on its side, on a device's inside.
import { describe, expect, it } from 'vitest';
import { deviceGraph, driverOf } from '../devices';
import { deviceNet } from '../perform/device-net';
import { gridOf, netOf, rackOf, stripsOf } from './index';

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
  it('takes a column for each strip of the mixer, and keeps what each node has on none of them', () => {
    const strips = stripsOf(net)!;
    expect(strips).toEqual(['synth1', 'synth2', 'midi1', 'midi2', 'drum1', 'drum2', 'drum3', 'drum4']);
    const { columns, rest } = rackOf(net, strips);
    expect(rest.get('channels')!.map((r) => r.label)).toEqual(['MIDI', 'Clock', 'Project']);
    expect(rest.get('mixer')!.map((r) => r.row.id)).toEqual(['main']);
    expect(rest.get('sampler')).toEqual([]);
    // (every row the grid has, once: on a column or beside them)
    const all = [
      ...columns.flatMap((c) => c.cells.flatMap((x) => x?.rows.map((r) => `${x.node.id}/${r.row.id}`) ?? [])),
      ...[...rest].flatMap(([n, rows]) => rows.map((r) => `${n}/${r.row.id}`)),
    ];
    expect([...all].sort()).toEqual(
      gridOf(net)
        .lines.flatMap((l) => l.cells.flatMap((x) => x?.rows.map((r) => `${x.node.id}/${r.row.id}`) ?? []))
        .sort(),
    );
  });
});
