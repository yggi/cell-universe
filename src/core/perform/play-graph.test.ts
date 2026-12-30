// A play said in the one graph (decision 207, step 4): that it stands, and says what the stage's graph shows of it.
import { describe, expect, it } from 'vitest';
import { follow, graphProblems, gridOf, netEnds, netOf } from '../graph';
import { placeId, playGraphOf } from './play-graph';
import { pathOf, stageGraphOf, type GraphPart, type StageGraphIn } from './stage-graph';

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
  sends: [{ name: 'effect:Space', title: 'Space', back: true, rows: [{ part: 'group:Low end', label: '', colour: '', level: 0.3 }] }],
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
      const n = p.graph.nodes.find((x) => x.id === node);
      expect(n && (row === undefined || n.rows.some((r) => r.id === row)), at).toBe(true);
    }
  });

  it.each(plays)('%s: a part goes through what the stage’s graph lights for it', (_, g) => {
    const p = playGraphOf(g);
    const stage = stageGraphOf(g);
    const tail = new Set(['mix', 'out', ...p.graph.nodes.filter((n) => /^(main|send)-/.test(n.id)).map((n) => n.id)]);
    for (const x of g.parts) {
      const id = placeId(x.id);
      const start = ['arrange', 'score', `from-${id}`].flatMap((n) => (p.graph.nodes.find((y) => y.id === n)?.rows.some((r) => r.id === id) ? [{ node: n, row: id }] : []))[0]!;
      const through = [start.node, ...[...follow(p.graph, start), ...follow(p.graph, start, false)].map((at) => at.split('/')[0]!)];
      const titleOf = (n: string) => p.graph.nodes.find((y) => y.id === n)!.title;
      const passed = new Set(through.filter((n) => !n.startsWith('#') && !tail.has(n)).map(titleOf));
      const lit = [...pathOf(stage, x.id).nodes].flatMap((n) => {
        const at = stage.nodes.find((y) => y.id === n)!;
        if (at.kind === 'mix' || at.kind === 'main' || at.kind === 'output' || n.startsWith('input-')) return [];
        // (the instruments a part plays together are one node of its own here too, its layers rows)
        return at.steps && !at.beside ? at.steps.map((s) => s.title) : [at.title];
      });
      // (a score's part with nothing to play it on is lit nowhere there; here its row is on Arrange still)
      if (x.voices.length || x.from.kind !== 'score') expect([...passed].sort(), x.id).toEqual([...new Set(lit)].sort());
    }
  });

  it('puts what is of one kind in one column, and reads a part across from its source to its strip', () => {
    const p = playGraphOf(band);
    const net = netOf(p.graph, { ranks: p.ranks });
    const middle = (id: string) => net.nodes.find((n) => n.id === id)!.rank;
    expect(new Set(['voice-1', 'voice-2', 'device-devices%2Fct', `voice-${placeId('live:Keys, left/right')}`].map(middle)).size).toBe(1);
    const line = gridOf(net).lines.find((l) => l.label === 'Part 2')!;
    expect(line.cells.flatMap((c) => (c ? [c.node.id] : []))).toEqual([
      'input-devices%2Fkeys',
      'arrange',
      'every-0',
      'every-1',
      'chain-events-2-0',
      'voice-2',
      'bus-group:Low end',
    ]);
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
    expect(p.places['device-devices%2Fct']).toEqual({ page: 'devices/ct', word: 'device', device: true, verdict: 'warn', says: 'not plugged in' });
    expect(p.places['device-devices%2Fct/1']).toMatchObject({ part: '1', verdict: 'warn' });
  });
});
