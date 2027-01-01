// A graph as a grid (decision 207), on every device's inside: every wire told once, beside or by name.
import { describe, expect, it } from 'vitest';
import { deviceGraph, DRIVERS, driverOf } from '../devices';
import { deviceNet, type DeviceStageKnows } from '../perform/device-net';
import { gridOf, netOf, type Graph, type Grid, type GridCell, type Net, type NetOptions } from './index';

const knows = (more: Partial<DeviceStageKnows> = {}): DeviceStageKnows => ({ id: 'd', value: () => undefined, wires: [], title: (x) => x, ...more });
const laid = (id: string, o: NetOptions = {}): Net => {
  const d = driverOf(id)!;
  return netOf(deviceGraph(d)!, { ...deviceNet(d, knows()), ...o });
};
const line = (g: Grid, label: string) => g.lines.find((l) => l.label === label)!;
const ends = (c: GridCell | undefined) => (c?.rows ?? []).flatMap((r) => r.ends.map((e) => `${e.side === 'in' ? '<' : '>'} ${e.label}`));
const nodes = (g: Grid, label: string) => line(g, label).cells.map((c) => c?.node.id);

const graphs = DRIVERS.flatMap((d) => {
  const g: Graph | undefined = deviceGraph(d);
  if (!g) return [];
  const all = (x: Graph) => netOf(x, { ...deviceNet(d, knows()), all: true });
  return [[d.id, all(g)] as const, ...g.nodes.flatMap((n) => (n.graph ? [[`${d.id}, ${n.id}`, all(n.graph)] as const] : []))];
});

describe('a grid (decision 207)', () => {
  it.each(graphs)('%s: every row of every node once, every wire to the next place on its line or named at both ends', (_, net) => {
    const g = gridOf(net);
    const shown = g.lines.flatMap((l) => l.cells.flatMap((c) => c?.rows.map((r) => `${c.node.id}/${r.row.id}`) ?? []));
    expect(new Set(shown).size).toBe(shown.length);
    for (const n of net.nodes.filter((x) => !x.jack))
      for (const r of n.rows) {
        // (what a switch chooses goes on along its line, said by nothing)
        if (!(n.rows.some((x) => x.when) && !r.when)) expect(shown).toContain(`${n.id}/${r.id}`);
      }
    const place = (node: string, row: string) => {
      const l = g.lines.find((x) =>
        x.cells.some((c) => c?.node.id === node && c.node.rows.some((r) => r.id === row) && (c.rows.some((r) => r.row.id === row) || c.node.rows.some((r) => r.when))),
      );
      return l && { l, i: l.cells.findIndex((c) => c?.node.id === node), cell: l.cells.find((c) => c?.node.id === node)! };
    };
    for (const w of net.wires) {
      const a = place(w.from, w.fromRow);
      const b = place(w.to, w.toRow);
      const beside = !!a && a.l === b?.l && a.i < b.i && a.l.cells.slice(a.i + 1, b.i).every((c) => !c);
      const said = (p: typeof a, far: string, row: string) => !!p?.cell.rows.some((r) => r.ends.some((e) => e.node === far && e.row === row));
      const jack = (id: string) => net.nodes.find((n) => n.id === id)?.jack;
      const own = (p: typeof a, far: string) => net.nodes.find((n) => n.id === far)?.title === p?.l.label;
      expect(beside || !!((jack(w.to) || said(b, w.from, w.fromRow) || own(b, w.from)) && (jack(w.from) || said(a, w.to, w.toRow) || own(a, w.to))), w.id).toBe(true);
    }
  });
  it('reads a track across, from its channel to its sends, and names where it leaves the device', () => {
    const g = gridOf(laid('circuit-tracks'));
    expect(g.columns.map((c) => c.id)).toEqual(['channels', 'sequencer', 'synths', 'sampler', 'mixer']);
    expect(g.lines.map((l) => l.label)).toEqual(['MIDI', 'Clock', 'Synth 1', 'Synth 2', 'MIDI 1', 'MIDI 2', 'Drum 1', 'Drum 2', 'Drum 3', 'Drum 4', 'Project', 'Main']);
    expect(nodes(g, 'Drum 2')).toEqual(['channels', 'sequencer', undefined, 'sampler', 'mixer']);
    expect(line(g, 'Drum 2').cells.flatMap(ends)).toEqual([]);
    expect(line(g, 'MIDI 1').cells.map(ends)).toEqual([[], ['> MIDI Out'], [], [], ['< Inputs 1 and 2 · 1']]);
    expect(ends(line(g, 'MIDI').cells[0])).toEqual(['< MIDI In', '< USB · midi']);
  });
  it('puts nodes alike in one column, and what a switch chooses between on the line it goes on', () => {
    const g = gridOf(laid('zoom-livetrak-l6max'));
    expect(g.columns.map((c) => c.id)).toEqual(['ch-7-in ch-8-in', 'mixer', 'pads', 'efx', 'bus', 'compressor', 'sub-out', 'monitor-point']);
    expect(line(g, 'CH 7').cells[0]!.rows.map((r) => [r.ends.map((e) => e.label), r.row.when?.on])).toEqual([
      [['INPUT 7 (L/R)'], false],
      [['USB · 1-2'], true],
    ]);
    expect(ends(line(g, 'EFX return').cells[1])).toEqual(['< EFX']);
  });
  it('leads a channel that plays another’s instrument to that one’s line by name', () => {
    const g = gridOf(laid('microcell-protocell', { all: true }));
    expect(nodes(g, 'Channel 1')).toEqual([undefined, undefined, 'channels', 'processors', 'voices', 'mixer', undefined]);
    expect(line(g, 'Channel 4').cells.flatMap(ends)).toEqual(['> Voices · Channel 1']);
  });
  it('has effects in turn as one place, a step a row', () => {
    const g = gridOf(laid('zoom-ms-70cdr'));
    expect(g.lines).toHaveLength(1);
    expect(g.lines[0]!.cells[0]!.rows).toHaveLength(6);
  });
});
