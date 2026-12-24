// Every driver's inside as one graph (decision 207): what its stage says, said by nodes, rows and wires that stand.
import { describe, expect, it } from 'vitest';
import { edgesOf, endText, follow, graphProblems, parametersIn, type Graph } from '../graph';
import { DRIVERS, CIRCUIT_TRACKS_DRIVER as CT, deviceGraph, graphOfStage, parametersOfStage } from './index';

const staged = DRIVERS.filter((d) => d.stage && !d.stage.filled).map((d) => [d.id, d] as const);
const into = (g: Graph, to: string) => edgesOf(g).filter((e) => e.to.some((x) => endText(x).startsWith(to)));

describe('a device’s inside as a graph (decision 207)', () => {
  it.each(staged)('%s stands: every wire joins, no port is taken twice, every parameter its own', (_, d) => {
    const own = new Set((d.parameters ?? []).map((p) => p.id));
    expect(graphProblems(deviceGraph(d)!, own)).toEqual([]);
    expect(graphProblems(graphOfStage(d)!, own)).toEqual([]);
  });
  it.each(staged)('%s names every parameter its stage does, and is heard where its stage says', (_, d) => {
    const g = deviceGraph(d)!;
    const shown = new Set(parametersIn(g));
    expect(parametersOfStage(d.stage!).filter((p) => !shown.has(p))).toEqual([]);
    const outs = d.stage!.to.map((k) => `#${k.split('.')[0]}`);
    for (const p of d.stage!.parts) {
      const at = g.nodes.find((n) => n.role === 'instrument' && n.rows.some((r) => r.id === p.id));
      if (at) expect(follow(g, { node: at.id, row: p.id })).toEqual(expect.arrayContaining(outs));
      if (p.plays.kind === 'input') expect(follow(g, { row: p.plays.stream.split('.')[0]! })).toEqual(expect.arrayContaining(outs));
      for (const x of d.stage!.sources)
        if (x.streams && p.from.includes(x.id) && p.plays.kind === 'own') expect(follow(g, { row: x.streams[0]!.split('.')[0]! })).toEqual(expect.arrayContaining(outs));
    }
  });
});

describe('the Circuit Tracks as a graph (decision 207)', () => {
  const g = deviceGraph(CT)!;
  const node = (id: string, of: Graph = g) => of.nodes.find((n) => n.id === id)!;
  it('is one sequencer of five tracks and one transport, its drum track four samples', () => {
    expect(g.nodes.map((n) => n.role)).toEqual(['sequencer', 'instrument', 'instrument', 'mixer']);
    expect(node('sequencer').rows.map((r) => r.id)).toEqual(['transport', ...CT.stage!.parts.map((p) => p.id)]);
    expect(node('sampler').rows.filter((r) => r.of === 'drums')).toHaveLength(4);
    expect(node('mixer').rows.filter((r) => r.in)).toHaveLength(8);
  });
  it('takes each track’s notes from its channel of both its MIDI jacks, one edge a track', () => {
    expect(into(g, 'sequencer/drums').map((e) => e.from.map(endText))).toEqual([['#midi-in/midi/drums/notes', '#usb/usb/midi/drums/notes']]);
  });
  it('plays its MIDI tracks out, and hears them back on its inputs', () => {
    expect(follow(g, { node: 'sequencer', row: 'midi2' })).toEqual(['#midi-out']);
    expect(follow(g, { row: 'inputs', path: ['audio', '2'] })).toEqual(['mixer/midi2', '#outputs', '#headphones']);
  });
  it('says its sidechain, which its stage had no place for', () => {
    expect(
      parametersIn(g)
        .filter((p) => !parametersOfStage(CT.stage!).includes(p))
        .sort(),
    ).toEqual([...[1, 2, 3, 4].map((n) => `drums.drum${n}.patch`), 'project.sidechain.Synth 1 source', 'project.sidechain.Synth 2 source']);
  });
  it('opens its mixer, where its effects come back said not to be known', () => {
    const inner = node('mixer').graph!;
    expect(
      edgesOf(inner)
        .filter((e) => e.unsure)
        .map((e) => endText(e.from[0]!)),
    ).toEqual(['reverb/audio/audio', 'delay/audio/audio']);
    expect(follow(inner, { row: 'synth1' })).toContain('#main');
  });
});
