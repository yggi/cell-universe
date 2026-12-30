// Every driver's inside as one graph (decision 207): nodes, rows and wires that stand, and what is read from them.
import { describe, expect, it } from 'vitest';
import { edgesOf, endText, follow, parametersIn, type Graph } from '../graph';
import { DRIVERS, CIRCUIT_TRACKS_DRIVER as CT, deviceGraph, deviceGraphProblems, driverOf, graphReadings, soundingParts, type Driver } from './index';

const staged = DRIVERS.filter((d) => deviceGraph(d)).map((d) => [d.id, d] as const);
const into = (g: Graph, to: string) => edgesOf(g).filter((e) => e.to.some((x) => endText(x).startsWith(to)));

describe('a device’s inside as a graph (decision 207)', () => {
  it('is declared by every driver of a device whose inside is documented, this computer’s a setup’s', () => {
    expect(staged.map(([id]) => id).sort()).toEqual(['circuit-tracks', 'ep-133', 'microcell-protocell', 'nts-1-mk2', 'zoom-livetrak-l6', 'zoom-livetrak-l6max', 'zoom-ms-70cdr']);
    expect(DRIVERS.filter((d) => d.graph === 'setup').map((d) => d.id)).toEqual(['local']);
  });
  it.each(staged)('%s: every part that sounds in it and every input read to is heard at an output', (_, d) => {
    const g = deviceGraph(d)!;
    const heard = (at: Parameters<typeof follow>[1]) => follow(g, at).some((x) => x.startsWith('#'));
    for (const n of g.nodes.filter((x) => x.role === 'instrument'))
      for (const r of n.rows.filter((x) => soundingParts(g).includes(x.id))) expect(heard({ node: n.id, row: r.id })).toBe(true);
    if (d.graph !== 'setup') for (const at of Object.keys(d.graph!.read ?? {}).filter((x) => x.startsWith('#'))) expect(heard({ row: at.slice(1) }), at).toBe(true);
  });
  it('says what it names that is not there', () => {
    const l6max = driverOf('zoom-livetrak-l6max')!;
    const own = l6max.graph as Exclude<Driver['graph'], 'setup' | undefined>;
    const problems = (g: Partial<typeof own>) => deviceGraphProblems({ ...l6max, graph: { ...own, ...g } });
    expect(problems({ read: { '#aux-9': { seen: 'x' }, efx: { seen: 'x', to: ['#gone'] } } })).toEqual(['#aux-9 was read and is not in it', '#gone was read and is not in it']);
    expect(problems({ nodes: [], wires: [], read: {} })).toEqual(['nothing is in it']);
    expect(problems({ wires: [...own.wires, '#input-1 > nowhere'] }).length).toBeGreaterThan(0);
    const channels = { id: 'channels', title: 'Channels', role: 'router', columns: [{ id: 'channel', label: 'Ch', is: 'channel' }], rows: [{ id: 'a', label: 'A', cells: { channel: 'gone' } }] } as const; // prettier-ignore
    expect(problems({ nodes: [...own.nodes, channels] })).toEqual(['a is on the channel of gone, which is no part of it']);
  });
  it('is read for the effects an input passes through: the L6max’s by each channel’s send, the EP-133’s by the one way documented', () => {
    const [efx] = graphReadings(driverOf('zoom-livetrak-l6max')!).effects!;
    expect([efx!.id, efx!.from.length, efx!.to, Object.keys(efx!.sends!)]).toEqual(['efx', 8, ['master.audio.out'], efx!.from]);
    const ep = graphReadings(driverOf('ep-133')!);
    expect([ep.effects!.map((e) => [e.id, e.from, e.to]), ep.through]).toEqual([[['fx', ['input.audio.in'], ['output.audio.out']]], undefined]);
  });
});

describe('the Circuit Tracks as a graph (decision 207)', () => {
  const g = deviceGraph(CT)!;
  const node = (id: string, of: Graph = g) => of.nodes.find((n) => n.id === id)!;
  it('is one sequencer of eight tracks and one transport, a sample a drum', () => {
    expect(g.nodes.map((n) => n.role)).toEqual(['router', 'sequencer', 'instrument', 'instrument', 'mixer']);
    const tracks = ['synth1', 'synth2', 'midi1', 'midi2', 'drum1', 'drum2', 'drum3', 'drum4'];
    expect(node('sequencer').rows.map((r) => r.id)).toEqual(['transport', ...tracks]);
    expect(node('sampler').rows.map((r) => r.id)).toEqual(tracks.slice(4));
    expect(node('mixer').rows.filter((r) => r.in)).toHaveLength(8);
  });
  it('takes both its MIDI jacks as one and apart by channel, the four drums one channel, the project another', () => {
    expect(into(g, 'channels/midi').map((e) => e.from.map(endText))).toEqual([['#midi-in/midi', '#usb/usb/midi']]);
    expect(node('channels').rows.flatMap((r) => (r.cells ? [r.cells['channel']] : []))).toEqual([
      'synth1',
      'synth2',
      'midi1',
      'midi2',
      'drums',
      'drums',
      'drums',
      'drums',
      'project',
    ]);
    expect(follow(g, { row: 'midi-in' })).toEqual(expect.arrayContaining(['sequencer/drum3', 'sampler/drum3', 'mixer/drum3', '#outputs']));
  });
  it('plays its MIDI tracks out, and hears them back on its inputs', () => {
    expect(follow(g, { node: 'sequencer', row: 'midi2' })).toEqual(['#midi-out']);
    expect(follow(g, { row: 'inputs', path: ['audio', '2'] })).toEqual(['mixer/midi2', '#outputs', '#headphones']);
  });
  it('says its sidechain and each drum’s sound', () => {
    expect(parametersIn(g)).toEqual(expect.arrayContaining(['project.sidechain.Synth 1 source', 'drums.drum4.patch', 'drums.drum4.pitch', 'drums.drum4.eq']));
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

describe('what routers say (decision 207)', () => {
  const of = (id: string) => deviceGraph(driverOf(id)!)!;
  it('an input that may be the computer’s is a router of two, a switch between them', () => {
    const n = of('zoom-livetrak-l6max').nodes.find((x) => x.id === 'ch-7-in')!;
    expect(n.rows.map((r) => [r.label, r.when?.on])).toEqual([
      ['INPUT 7 (L/R)', false],
      ['USB 1/2', true],
      ['CH 7', undefined],
    ]);
    expect(into(of('zoom-livetrak-l6max'), 'ch-7-in/instead').map((e) => e.from.map(endText))).toEqual([['#usb/usb/audio/1-2']]);
  });
  it('a USB jack holds the cable notes are played on beside the ones that set the device', () => {
    const cables = (id: string) => of(id).ports.find((p) => p.id === 'usb')!.in![0]!.holds!.filter((s) => s.kind === 'midi').map((s) => s.id); // prettier-ignore
    expect([cables('microcell-protocell'), cables('circuit-tracks'), cables('nts-1-mk2')]).toEqual([['midi', 'settings'], ['midi', 'other'], ['midi']]);
  });
});
