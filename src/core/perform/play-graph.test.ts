// A play said in the one graph (decision 207, step 4): that it stands, and says what the stage's graph shows of it.
import { describe, expect, it } from 'vitest';
import { follow, graphProblems, gridOf, netEnds, netOf, rackOf } from '../graph';
import { stageColumns } from './groups';
import { groupHigh, partsInGroup } from './mix-groups';
import { placeId, playGraphOf } from './play-graph';
import type { GraphPart, StageGraphIn } from './stage-graph';

const cells = (title: string) => ({ title, heard: true, page: `instruments/${title}` });
const part = (id: string, more: Partial<GraphPart> = {}): GraphPart => ({
  id,
  label: `Part ${id}`,
  colour: `#${id}`,
  from: { kind: 'score', note: '12' },
  events: [],
  voices: [cells(`lead ${id}`)],
  audio: [],
  strip: { level: 1 },
  ...more,
});
const two = (name: string) => [1, 2].map((n) => ({ name: `processors/${name}${n}`, title: `${name} ${n}` }));
const keys = { id: 'devices/keys', title: 'Launchkey', page: 'devices/keys' };
const band: StageGraphIn = {
  score: { title: 'Band', page: 'scores/band' },
  every: two('every'),
  parts: [
    part('1', { audio: two('echo'), inputs: [keys] }),
    part('2', { events: two('chords'), voices: [cells('pad'), cells('piano')], strip: { level: 0.7, mute: true }, inputs: [keys] }),
    part('3', { voices: [{ title: 'Drums', device: 'devices/ct', deviceTitle: 'Circuit Tracks', heard: false, back: 'back on the Scarlett' }] }),
    part('live:Keys, left/right', { from: { kind: 'live', title: 'Computer keys' }, voices: [cells('organ')] }),
    part('audio:Break > beat', { from: { kind: 'audio', title: 'A breakbeat' }, voices: [], audio: [{ name: 'processors/tape', title: 'Tape' }] }),
  ],
  groups: [{ id: 'group:Low end', label: 'Low end', colour: '#g', parts: ['1', '2'], audio: two('bus'), strip: { level: 0.5 } }],
  mixed: true,
  main: two('main'),
  sends: [{ name: 'effect:Space', title: 'Space', rows: [{ part: 'group:Low end', level: 0.3 }] }],
  output: 'Speakers',
};
const without = (more: Partial<StageGraphIn>): StageGraphIn => ({ every: [], parts: [], mixed: true, main: [], ...more });
const plays: [string, StageGraphIn][] = [
  ['a band with everything a play can have', band],
  ['a score of one part', without({ score: { title: 'Lead' }, parts: [part('1')], every: two('every') })],
  ['a recording through an effect', without({ parts: [band.parts[4]!] })],
  ['live parts with no mix', without({ parts: [band.parts[3]!], mixed: false })],
  ['a part that plays on nothing', without({ parts: [part('1'), part('2', { voices: [], strip: undefined })] })],
  ['nothing', without({})],
];

describe('a play as a graph (decision 207)', () => {
  it.each(plays)('%s: stands as a graph, and lays out with nothing over anything', (_, g) => {
    const p = playGraphOf(g);
    expect(graphProblems(p.graph, new Set(Object.keys(p.values)))).toEqual([]);
    const net = netOf(p.graph, { ranks: p.ranks });
    for (const [i, a] of net.nodes.entries())
      for (const b of net.nodes.slice(i + 1)) expect(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h, `${a.id} over ${b.id}`).toBe(true);
    // (only what comes back from a send runs leftwards)
    expect(
      netEnds(net)
        .ends.filter((e) => e.tx <= e.sx)
        .every((e) => e.id.endsWith('-return')),
    ).toBe(true);
    for (const at of Object.keys(p.places)) {
      const [node, row] = at.split('/');
      // (the output's own is a node of the net alone: the play's port)
      const n = net.nodes.find((x) => x.id === node) ?? p.graph.nodes.find((x) => x.id === node);
      expect(n && (row === undefined || n.rows.some((r) => r.id === row)), at).toBe(true);
    }
  });

  it('takes a part through its processors, its instruments and its group, and no other’s', () => {
    const p = playGraphOf(band);
    const passed = (id: string) => {
      const from = { node: 'arrange', row: id };
      const all = [...follow(p.graph, from), ...follow(p.graph, from, false)].map((at) => at.split('/')[0]!);
      return [...new Set(all)].filter((n) => !/^(#|out|mix|main|send)/.test(n)).sort();
    };
    expect(passed('1')).toEqual(['audio-1-0', 'audio-1-1', 'bus-group:Low end', 'every-0', 'every-1', 'group-group:Low end-0', 'group-group:Low end-1', 'score', 'voice-1']);
    expect(passed('2')).toEqual(['bus-group:Low end', 'events-2-0', 'events-2-1', 'every-0', 'every-1', 'group-group:Low end-0', 'group-group:Low end-1', 'score', 'voice-2']);
    expect(passed('3')).toEqual(['device-devices%2Fct', 'every-0', 'every-1', 'score']);
  });

  it('puts what is of one kind in one column, and reads a part across from its source to its strip', () => {
    const p = playGraphOf(band);
    const net = netOf(p.graph, { ranks: p.ranks });
    const middle = (id: string) => net.nodes.find((n) => n.id === id)!.rank;
    expect(new Set(['voice-1', 'voice-2', 'device-devices%2Fct', `voice-${placeId('live:Keys, left/right')}`].map(middle)).size).toBe(1);
    const line = gridOf(net).lines.find((l) => l.label === 'Part 2')!;
    expect(line.cells.flatMap((c) => (c ? [c.node.id] : []))).toEqual(['input-devices%2Fkeys', 'arrange', 'chain-every-0', 'chain-events-2-0', 'voice-2', 'bus-group:Low end']);
    // (an instrument's layers are told where it stands, on no line of their own)
    expect(line.cells.find((c) => c?.node.id === 'voice-2')!.rows.map((r) => r.label)).toEqual([undefined, 'pad', 'piano']);
    expect(gridOf(net).lines.some((l) => l.label === 'pad')).toBe(false);
  });

  it('says what each strip is set to, and what its device mixes itself', () => {
    const p = playGraphOf(band);
    const mix = p.graph.nodes.find((n) => n.id === 'mix')!;
    const low = mix.rows.find((r) => r.label === 'Low end')!;
    expect([p.values[low.cells!['level']!], p.values[low.cells!['send-0']!]]).toEqual([
      { is: 'bar', share: 0.5 },
      { is: 'bar', share: 0.3 },
    ]);
    expect(p.values['2.level']).toEqual({ is: 'words', words: 'muted' });
    expect(mix.rows.find((r) => r.label === 'Part 3')).toMatchObject({ says: 'on its device' });
    expect(p.output).toEqual({ title: 'Speakers' });
  });

  it('keeps beside it the page a place stands for, its part and what stands in its way', () => {
    const p = playGraphOf(without({ parts: [part('1', { voices: [{ title: 'Synth 1', device: 'devices/ct', heard: false, verdict: 'warn', says: 'not plugged in' }] })] }));
    expect(p.places['device-devices%2Fct']).toMatchObject({ page: 'devices/ct', word: 'device', device: true, verdict: 'warn', says: 'not plugged in' });
    expect(p.places['device-devices%2Fct/1']).toMatchObject({ part: '1', verdict: 'warn' });
  });

  describe('as the rack', () => {
    const rack = (g: StageGraphIn, order = g.parts.map((p) => p.id)) => {
      const p = playGraphOf(g);
      return rackOf(netOf(p.graph, { ranks: p.ranks }), order.map(placeId));
    };
    const group = (name: string, parts: readonly string[]) => ({ name, parts, audio: [] });

    it('stands what splits and mixes the parts across their columns, a group across its own', () => {
      const { columns, frames } = rack(band);
      expect(columns.map((c) => c.id)).toEqual(band.parts.map((p) => placeId(p.id)));
      expect(frames.get('arrange')).toEqual({ from: 0, to: 2, deep: 0 });
      expect(frames.get(`bus-${placeId('group:Low end')}`)).toEqual({ from: 0, to: 1, deep: 0 });
      expect(frames.get('mix')).toEqual({ from: 0, to: 4, deep: 1 });
      expect(frames.get('from-audio:Break %3E beat')).toEqual({ from: 4, to: 4, deep: 0 });
    });

    it('gives each group the columns of its parts and stands it as high as those within it, however they nest', () => {
      const groups = [group('Drum bus', ['2', '4']), group('Rhythm', ['Drum bus', '1']), group('All', ['Rhythm', '5'])];
      const columns = stageColumns(
        ['1', '2', '3', '4', '5'].map((id) => ({ id, label: id })),
        [],
        [],
        groups,
        (id) => id,
      ).map((c) => c.id);
      const { frames } = rack({
        ...without({
          // (one of them silent, its strip kept)
          parts: columns.map((id) => part(id, id === '4' ? { voices: [] } : {})),
          sends: [{ name: 'effect:Space', title: 'Space', rows: [{ part: '3', level: 0.3 }] }],
        }),
        groups: groups.map((g) => ({
          id: `group:${g.name}`,
          label: g.name,
          colour: '',
          audio: two('bus'),
          strip: { level: 1 },
          parts: g.parts.map((x) => (groups.some((y) => y.name === x) ? `group:${x}` : x)),
        })),
      });
      for (const g of groups) {
        const at = partsInGroup(groups, g).map((x) => columns.indexOf(x));
        expect(frames.get(`bus-${placeId(`group:${g.name}`)}`), g.name).toEqual({ from: Math.min(...at), to: Math.max(...at), deep: groupHigh(groups, g) - 1 });
      }
      expect(frames.get('mix')).toEqual({ from: 0, to: 4, deep: 3 });
    });

    it('keeps a column for a part that nothing plays, and for one the graph has none of', () => {
      const { columns, frames } = rack(without({ parts: [part('1'), part('2', { voices: [], strip: undefined })] }), ['1', '2', '3']);
      expect(columns.map((c) => c.cells.filter((x) => x).length > 0)).toEqual([true, true, false]);
      expect(frames.get('arrange')).toEqual({ from: 0, to: 1, deep: 0 });
      expect(frames.get('mix')).toEqual({ from: 0, to: 0, deep: 0 });
    });
  });
});
