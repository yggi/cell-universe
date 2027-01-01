// What a play's net says beyond its nodes (decision 207, step 4): whose each wire is, where a "+" on it goes, what a part
// passes, where a processor dragged lands, and the play's own processors as one node with a row a part.
import { describe, expect, it } from 'vitest';
import { netOf } from '../graph';
import { playGraphOf } from './play-graph';
import { playDrop, playPassages, playPath, playWires } from './play-net';
import type { GraphPart, StageGraphIn } from './stage-graph';

const cells = (title: string) => ({ title, heard: true, page: `instruments/${title}` });
const part = (id: string, more: Partial<GraphPart> = {}): GraphPart => ({
  id,
  label: `Part ${id}`,
  colour: `#${id}`,
  from: { kind: 'score' },
  events: [],
  voices: [cells(`lead ${id}`)],
  audio: [],
  strip: { level: 1 },
  ...more,
});
const some = (name: string, n: number) => Array.from({ length: n }, (_, k) => ({ name: `${name}${k}`, title: `${name} ${k}` }));
const five = { value: 5, lo: -24, hi: 24, rest: 5, words: '+5' };
const band: StageGraphIn = {
  score: { title: 'Band' },
  every: [{ name: 'engine:transpose', title: 'Transpose', knobs: { '1': five, '2': five } }, ...some('arp', 1)],
  parts: [
    part('1', { audio: some('echo', 3), inputs: [{ id: 'keys', title: 'Keys' }] }),
    part('2', { events: some('chords', 2), voices: [cells('pad'), cells('piano')] }),
    part('3'),
  ],
  groups: [{ id: 'low', label: 'Low end', colour: '#l', parts: ['1', '2'], audio: [], strip: { level: 1 } }],
  mixed: true,
  main: [],
  sends: [{ name: 'space', title: 'Space', rows: [{ part: 'low', level: 0.3 }] }],
};
const p = playGraphOf(band);
const net = netOf(p.graph, { ranks: p.ranks });
const wires = playWires(p, net);
const node = (id: string) => net.nodes.find((n) => n.id === id)!;
/** Where a "+" stands and what it puts there, by the nodes its wire joins. */
const adds = net.wires.flatMap((w) => {
  const at = wires.get(w.id)?.at;
  return at ? [[w.from, w.to, `${at.chain} ${at.part ?? '-'} ${at.index}`]] : [];
});

describe('a play’s net (decision 207, step 4)', () => {
  it('draws the play’s own processors in turn as one node: its steps over a row a part', () => {
    const every = node('chain-every-0');
    expect(every.rows.map((r) => [r.label, !!r.step])).toEqual([
      ['Transpose', true],
      ['arp 0', true],
      ['Part 1', false],
      ['Part 2', false],
      ['Part 3', false],
    ]);
  });

  it('says where a processor put on each wire goes, and offers none on a controller’s or a send’s', () => {
    expect(adds).toEqual(
      expect.arrayContaining([
        ['arrange', 'chain-every-0', 'every - 0'],
        ['chain-every-0', 'voice-1', 'events 1 0'],
        ['chain-every-0', 'chain-events-2-0', 'events 2 0'],
        ['chain-events-2-0', 'voice-2', 'events 2 2'],
        ['voice-1', 'chain-audio-1-0', 'audio 1 0'],
        ['chain-audio-1-0', 'bus-low', 'audio 1 3'],
        ['voice-2', 'bus-low', 'audio 2 0'],
        ['bus-low', 'mix', 'group low 0'],
        ['mix', 'out:out', 'main - 0'],
      ]),
    );
    expect(adds.some(([from, to]) => from!.startsWith('input-') || from!.startsWith('send-') || to!.startsWith('send-'))).toBe(false);
  });

  it('gives each wire its part and its colour', () => {
    const of = (from: string, to: string) => wires.get(net.wires.find((w) => w.from === from && w.to === to)!.id)!;
    expect(of('voice-2', 'bus-low')).toMatchObject({ part: '2', colour: '#2' });
    expect(of('bus-low', 'mix')).toMatchObject({ part: 'low', colour: '#l' });
    expect(of('mix', 'out:out').part).toBeUndefined();
  });

  it('follows a part from its source to its strip, through the group it is in', () => {
    const on = (id: string) => [...playPath(p, net, wires, id).nodes].sort();
    expect(on('2')).toEqual(['arrange', 'bus-low', 'chain-events-2-0', 'chain-every-0', 'mix', 'score', 'voice-2']);
    expect(on('3')).toEqual(['arrange', 'chain-every-0', 'mix', 'score', 'voice-3']);
  });

  it('lands a processor dragged at its place in its chain, or in another part’s, or nowhere', () => {
    const chain = node('chain-audio-1-0');
    const top = (k: number) => chain.y + chain.rows[k]!.y - chain.rows[k]!.h / 2;
    expect(playDrop(p, net, 'audio-1-0', top(0) + 2)).toBeUndefined();
    expect(playDrop(p, net, 'audio-1-0', top(1) + 6)).toEqual({ chain: 'audio', part: '1', index: 1 });
    expect(playDrop(p, net, 'audio-1-2', top(0) - 6)).toEqual({ chain: 'audio', part: '1', index: 0 });
    expect(playDrop(p, net, 'audio-1-0', node('voice-3').y + 40)).toEqual({ chain: 'audio', part: '3', index: 0 });
    expect(playDrop(p, net, 'voice-1', 0)).toBeUndefined();
  });

  it('leaves room under what shows what it holds', () => {
    const wide = netOf(p.graph, { ranks: p.ranks, strips: new Set(['events-2-0', 'arp-none']) });
    expect(wide.nodes.find((n) => n.id === 'chain-events-2-0')!.h).toBeGreaterThan(node('chain-events-2-0').h);
  });
});

describe('what passes on a play’s wires (decision 189)', () => {
  const passages = playPassages(p, net, wires);
  const of = (from: string, to: string, row?: string) => passages.get(net.wires.find((w) => w.from === from && w.to === to && (!row || w.fromRow === row || w.toRow === row))!.id);

  it('says which processor gives a wire its notes, or none where they are the score’s', () => {
    expect(of('score', 'arrange')).toEqual({ is: 'notes' });
    expect(of('arrange', 'chain-every-0', '1')).toEqual({ is: 'notes', part: '1' });
    expect(of('chain-every-0', 'voice-1')).toEqual({ is: 'notes', part: '1', after: { chain: 'every', index: 1 } });
    expect(of('chain-events-2-0', 'voice-2')).toEqual({ is: 'notes', part: '2', after: { chain: 'events', part: '2', index: 1 } });
    expect(of('input-keys', 'voice-1')).toEqual({ is: 'played', part: '1', node: 'input-keys' });
  });

  it('says whose sound a wire carries, and whether it is past its processors', () => {
    expect(of('voice-1', 'chain-audio-1-0')).toEqual({ is: 'sound', of: 'part', part: '1', past: false });
    expect(of('chain-audio-1-0', 'bus-low')).toEqual({ is: 'sound', of: 'part', part: '1', past: true });
    expect(of('bus-low', 'mix')).toEqual({ is: 'sound', of: 'group', part: 'low', past: false });
    expect(of('mix', 'send-0-0')).toEqual({ is: 'sound', of: 'send', send: 0, past: false });
    expect(of('send-0-0', 'mix')).toEqual({ is: 'sound', of: 'send', send: 0, past: true });
    expect(of('mix', 'out:out')).toEqual({ is: 'sound', of: 'main', past: false });
  });
});
