import { describe, expect, it } from 'vitest';
import { routeWires } from '../../ui/graph/route';
import {
  GRAPH_COLUMN,
  GRAPH_HEAD,
  GRAPH_INSIDE,
  GRAPH_STEP,
  dropPlace,
  graphFeatures,
  nodeHigh,
  nodeWide,
  pathOf,
  stageEnds,
  stageGraphOf,
  type GraphPart,
  type StageGraphIn,
} from './stage-graph';

const cells = (title: string) => ({ title, heard: true, page: `instruments/${title}` });
const part = (id: string, more: Partial<GraphPart> = {}): GraphPart => ({
  id,
  label: `Part ${id}`,
  colour: `#${id}${id}${id}`,
  from: { kind: 'score', note: '12' },
  events: [],
  voices: [cells(`lead ${id}`)],
  audio: [],
  strip: { level: 1 },
  ...more,
});
const band: StageGraphIn = {
  score: { title: 'Band', page: 'scores/band' },
  every: [{ name: 'engine:transpose', title: 'Transpose' }],
  parts: [
    part('1', { audio: [{ name: 'processors/echo', title: 'Tape echo' }] }),
    part('2', { events: [{ name: 'processors/chords', title: 'Chords' }], voices: [cells('pad'), cells('piano')], strip: { level: 0.7, mute: true } }),
    part('3', { voices: [{ title: 'Drums', device: 'devices/ct', deviceTitle: 'Circuit Tracks', heard: false }] }),
  ],
  mixed: true,
  main: [{ name: 'processors/comp', title: 'Compressor' }],
  output: 'Speakers',
};

const two = (name: string) => [1, 2].map((n) => ({ name: `${name}${n}`, title: `${name} ${n}` }));
/** The band with a chain of more than one wherever one can be. */
const chained: StageGraphIn = {
  ...band,
  every: two('every'),
  parts: [part('1', { audio: [...two('audio'), { name: 'audio3', title: 'audio 3' }] }), { ...band.parts[1]!, events: two('events') }, band.parts[2]!],
  main: two('main'),
};

describe('a play’s stage as a graph', () => {
  it('reads left to right as the table: score, Arrange, the play’s events, the part’s, instruments, audio, mix, main, output', () => {
    const g = stageGraphOf(band);
    const at = (id: string) => g.nodes.find((n) => n.id === id)!;
    expect(['score', 'arrange', 'every-0', 'events-2-0', 'voice-1-0', 'audio-1-0', 'mix', 'main-0', 'out'].map((id) => at(id).x)).toEqual(
      [0, 1, 2, 3, 4, 5, 6, 7, 8].map((c) => c * GRAPH_COLUMN),
    );
    expect(at('score').rows).toBeUndefined();
    expect(at('arrange').rows!.map((r) => r.label)).toEqual(['Part 1', 'Part 2', 'Part 3']);
    expect(at('every-0').sub).toBe('every part');
  });

  it('fans a part out over its layers and gathers them again in its one strip', () => {
    const g = stageGraphOf(band);
    const into = (id: string) => g.wires.filter((w) => w.to === id).map((w) => w.from);
    // (its instruments together on one node, one wire in and one out)
    const both = g.nodes.find((n) => n.id === 'voices-2')!;
    expect([both.beside, both.steps!.map((s) => s.id)]).toEqual([true, ['voice-2-0', 'voice-2-1']]);
    expect(into('voices-2')).toEqual(['events-2-0']);
    expect(g.wires.filter((w) => w.to === 'mix' && w.toRow === 1).map((w) => w.from)).toEqual(['voices-2']);
    expect(g.nodes.find((n) => n.id === 'mix')!.rows![1]).toMatchObject({ level: 0.7, mute: true });
  });

  it('gathers a device’s voices on one node and leaves what it plays out of this mix', () => {
    const g = stageGraphOf({
      ...band,
      parts: [...band.parts, part('4', { voices: [{ title: 'Synth 1', device: 'devices/ct', deviceTitle: 'Circuit Tracks', heard: false }] })],
    });
    const ct = g.nodes.filter((n) => n.kind === 'device');
    expect(ct.map((n) => n.rows!.map((r) => r.label))).toEqual([['Drums', 'Synth 1']]);
    expect(g.wires.filter((w) => w.to === 'device-devices/ct').map((w) => w.toRow)).toEqual([0, 1]);
    expect(g.wires.some((w) => w.from === 'device-devices/ct')).toBe(false);
    expect(g.nodes.find((n) => n.id === 'mix')!.rows!.find((r) => r.part === '3')).toMatchObject({ dim: true, note: 'on its device' });
  });

  it('leaves out a column nothing uses, so a short play stays short', () => {
    const g = stageGraphOf({
      every: [],
      parts: [part('a', { from: { kind: 'audio', title: 'A breakbeat' }, voices: [], audio: [{ name: 'processors/echo', title: 'Tape echo' }] })],
      mixed: true,
      main: [],
    });
    expect(g.nodes.map((n) => [n.id, n.x / GRAPH_COLUMN])).toEqual([
      ['from-a', 0],
      ['audio-a-0', 1],
      ['mix', 2],
    ]);
    expect(g.nodes.find((n) => n.id === 'mix')!.sub).toBe('out · the app’s output');
    expect(g.wires.map((w) => `${w.from}>${w.to}`)).toEqual(['from-a>audio-a-0', 'audio-a-0>mix']);
  });

  it('draws a setup’s live parts with no mix of their own', () => {
    const g = stageGraphOf({
      every: [],
      parts: [
        part('k', {
          from: { kind: 'live', title: 'Computer keys' },
          events: [{ name: 'processors/arp', title: 'Arpeggiator' }],
          voices: [{ title: 'Synth 2', device: 'devices/ct', heard: false }],
        }),
      ],
      mixed: false,
      main: [],
    });
    expect(g.nodes.map((n) => n.kind)).toEqual(['source', 'events', 'device']);
  });

  it('skips a part that plays on nothing past the score', () => {
    const g = stageGraphOf({ ...band, parts: [part('1'), part('2', { voices: [], strip: undefined })] });
    expect(g.nodes.find((n) => n.id === 'arrange')!.rows![1]!.dim).toBe(true);
    expect(g.wires.filter((w) => w.part === '2')).toEqual([]);
    expect(g.nodes.find((n) => n.id === 'mix')!.rows!.map((r) => r.part)).toEqual(['1']);
  });

  it('follows one part from score to strip', () => {
    const g = stageGraphOf(band);
    const p = pathOf(g, '2');
    expect([...p.nodes].sort()).toEqual(['arrange', 'events-2-0', 'every-0', 'mix', 'score', 'voices-2']);
    expect(p.wires.has(g.wires.find((w) => w.to === 'arrange')!.id)).toBe(true);
  });

  it('has nothing to arrange in a score of one part: its row stands on the score', () => {
    const g = stageGraphOf({ ...band, parts: [part('1')] });
    expect(g.nodes.some((n) => n.kind === 'arrange')).toBe(false);
    expect(g.nodes.find((n) => n.id === 'score')!.rows!.map((r) => r.part)).toEqual(['1']);
  });

  it('says where a feature put on a wire goes, and which feature a node is in its chain', () => {
    const g = stageGraphOf(band);
    const at = (from: string, to: string) => g.wires.find((w) => w.from === from && w.to === to)!.at;
    expect(at('score', 'arrange')).toBeUndefined();
    expect(at('arrange', 'every-0')).toEqual({ chain: 'every', index: 0 });
    expect(at('every-0', 'events-2-0')).toEqual({ chain: 'events', part: '2', index: 0 });
    expect(at('events-2-0', 'voices-2')).toEqual({ chain: 'events', part: '2', index: 1 });
    expect(at('every-0', 'voice-1-0')).toEqual({ chain: 'events', part: '1', index: 0 });
    expect(at('voice-1-0', 'audio-1-0')).toEqual({ chain: 'audio', part: '1', index: 0 });
    expect(at('audio-1-0', 'mix')).toEqual({ chain: 'audio', part: '1', index: 1 });
    expect(at('mix', 'main-0')).toEqual({ chain: 'main', index: 0 });
    expect(at('main-0', 'out')).toEqual({ chain: 'main', index: 1 });
    expect(g.nodes.find((n) => n.id === 'audio-1-0')!.at).toEqual({ chain: 'audio', part: '1', index: 0 });
    const keyed = stageGraphOf({ ...band, parts: [part('1', { voices: [{ ...cells('lead'), key: '3' }] })] });
    expect(keyed.nodes.find((n) => n.kind === 'instrument')!.voice).toBe('3');
  });

  it('lands a feature dragged along its lane at its new place, or on another part’s chain of its kind', () => {
    const g = stageGraphOf({
      ...band,
      parts: [
        part('1', {
          events: [
            { name: 'a', title: 'A' },
            { name: 'b', title: 'B' },
          ],
        }),
        part('2'),
        part('3', { voices: [] }),
      ],
    });
    const a = graphFeatures(g).find((n) => n.id === 'events-1-0')!;
    const b = graphFeatures(g).find((n) => n.id === 'events-1-1')!;
    expect(dropPlace(g, a.id, b.y + 5)).toEqual({ chain: 'events', part: '1', index: 1 });
    expect(dropPlace(g, b.id, a.y - 5)).toEqual({ chain: 'events', part: '1', index: 0 });
    expect(dropPlace(g, a.id, a.y + 5)).toBeUndefined();
    const two = g.bands.find((x) => x.part === '2')!;
    expect(dropPlace(g, b.id, two.y + 4)).toEqual({ chain: 'events', part: '2', index: 0 });
    // (a part that plays nothing takes no processor)
    const three = g.bands.find((x) => x.part === '3')!;
    expect(dropPlace(g, b.id, three.y + 4)).toBeUndefined();
    expect(dropPlace(g, 'mix', 0)).toBeUndefined();
  });

  it('draws a chain of two or more as one node, its steps top to bottom, in at its first and out at its last', () => {
    const g = stageGraphOf(chained);
    expect(g.nodes.filter((n) => n.steps).map((n) => [n.id, n.steps!.map((s) => s.id)])).toEqual([
      ['chain-every', ['every-0', 'every-1']],
      ['chain-events-2', ['events-2-0', 'events-2-1']],
      ['voices-2', ['voice-2-0', 'voice-2-1']],
      ['chain-audio-1', ['audio-1-0', 'audio-1-1', 'audio-1-2']],
      ['chain-main', ['main-0', 'main-1']],
    ]);
    // a column a chain, however long, and nothing above the graph
    expect(g.nodes.find((n) => n.id === 'out')!.x).toBe(8 * GRAPH_COLUMN);
    expect(Math.min(...g.nodes.map((n) => n.y))).toBeGreaterThanOrEqual(0);
    const { ends } = stageEnds(g);
    const audio = g.nodes.find((n) => n.id === 'chain-audio-1')!;
    const [first, , last] = audio.steps!;
    expect(ends.find((e) => e.to === audio.id)!.ty).toBe(first!.y + GRAPH_STEP / 2);
    expect(ends.find((e) => e.from === audio.id)!.sy).toBe(last!.y + GRAPH_STEP / 2);
    // the play's own chain still a row a part under its steps, and each part's band as high as its chain
    const every = g.nodes.find((n) => n.id === 'chain-every')!;
    expect(every.rows!.map((r) => r.part)).toEqual(['1', '2', '3']);
    expect(g.bands[0]!.high).toBeGreaterThan(nodeHigh(audio));
    expect(g.wires.find((w) => w.to === audio.id)!.at).toEqual({ chain: 'audio', part: '1', index: 0 });
    expect(g.wires.find((w) => w.from === audio.id)!.at).toEqual({ chain: 'audio', part: '1', index: 3 });
    expect(pathOf(g, '1').nodes.has(audio.id)).toBe(true);
  });

  it('lays every row of every node at its part’s band, so what a part plays runs level from row to row', () => {
    const g = stageGraphOf({ ...band, parts: band.parts.map((p) => ({ ...p, audio: [] })) });
    const { ends } = stageEnds(g);
    const level = ends.filter((e) => e.from !== 'mix' && e.from !== 'score');
    expect(level.length).toBeGreaterThan(8);
    for (const e of level) expect([e.id, e.ty]).toEqual([e.id, e.sy]);
    // and the score into the split's one way in, the mix out into its chain
    for (const e of ends) expect([e.from, e.ty]).toEqual([e.from, e.sy]);
  });

  it('gives a feature of the play’s own a knob a row, where it sets each part', () => {
    const five = { value: 5, lo: -24, hi: 24, rest: 0, words: '+5' };
    const g = stageGraphOf({ ...band, every: [{ name: 'engine:transpose', title: 'Transpose', knobs: { '1': five } }] });
    expect(g.nodes.find((n) => n.id === 'every-0')!.rows!.map((r) => r.knob)).toEqual([{ ...five, of: 'Transpose' }, undefined, undefined]);
  });

  it('leaves room where a processor shows what it holds: on a card, on a step of a chain, over the rows of the play’s own', () => {
    const arp = { name: 'arp', title: 'Arpeggiator' };
    const lock = { name: 'lock', title: 'Scale lock' };
    const [first, ...rest] = band.parts;
    const alone = { ...band, every: [], parts: [{ ...first!, events: [arp] }, ...rest] };
    const card = (holds: boolean) => stageGraphOf(alone, () => holds).nodes.find((n) => n.id === `events-${first!.id}-0`)!;
    expect(card(false).inside).toBeUndefined();
    expect(nodeHigh(card(true)) - nodeHigh(card(false))).toBe(GRAPH_INSIDE);
    const two = stageGraphOf({ ...alone, parts: [{ ...first!, events: [arp, lock] }, ...rest] }, (at) => at.index === 0);
    const steps = two.nodes.find((n) => n.steps && n.part === first!.id)!.steps!;
    expect(steps[1]!.y - steps[0]!.y).toBe(GRAPH_STEP + GRAPH_INSIDE);
    // (its wires level all the same: the part's row on Arrange at its chain's middle)
    const { ends } = stageEnds(stageGraphOf(alone, () => true));
    const into = ends.find((e) => e.to === `events-${first!.id}-0`)!;
    expect(into.sy).toBe(into.ty);
    const every = stageGraphOf({ ...band, every: [arp] }, (at) => at.chain === 'every').nodes.find((n) => n.id === 'every-0')!;
    expect(every.rows![0]!.y).toBe(GRAPH_HEAD + GRAPH_INSIDE);
  });

  it('gives a device a node of its own again where another instrument stands between its voices', () => {
    const ct = (title: string) => ({ voices: [{ title, device: 'devices/ct', deviceTitle: 'Circuit Tracks', heard: false }] });
    const g = stageGraphOf({ ...band, parts: [part('1', ct('Synth 1')), part('2', ct('Synth 2')), part('3'), part('4', ct('Drums'))] });
    expect(g.nodes.filter((n) => n.kind === 'device').map((n) => [n.id, n.rows!.map((r) => r.label)])).toEqual([
      ['device-devices/ct', ['Synth 1', 'Synth 2']],
      ['device-devices/ct~1', ['Drums']],
    ]);
    // no node stands on another
    for (const a of g.nodes) for (const b of g.nodes) if (a !== b && a.x === b.x && a.y <= b.y) expect(a.y + nodeHigh(a), `${a.id} on ${b.id}`).toBeLessThanOrEqual(b.y);
  });

  it.each([band, chained])('routes each wire in right angles from its source’s right to its target’s left, never through a node', (given) => {
    const g = stageGraphOf(given);
    const { boxes, ends } = stageEnds(g);
    const routes = routeWires(boxes, ends);
    const byId = new Map(g.nodes.map((n) => [n.id, n]));
    for (const w of g.wires) {
      const p = routes.get(w.id)!;
      expect(p.length).toBeGreaterThanOrEqual(2);
      expect(p[0]!.x).toBe(byId.get(w.from)!.x + nodeWide(byId.get(w.from)!));
      expect(p[p.length - 1]!.x).toBe(byId.get(w.to)!.x);
      for (let i = 1; i < p.length; i++) expect(p[i]!.x === p[i - 1]!.x || p[i]!.y === p[i - 1]!.y).toBe(true);
      // (no run crosses a node's inside but at its own ends)
      for (let i = 1; i < p.length; i++) {
        const [a, b] = [p[i - 1]!, p[i]!];
        for (const n of g.nodes) {
          const inX = Math.max(a.x, b.x) > n.x + 1 && Math.min(a.x, b.x) < n.x + nodeWide(n) - 1;
          const inY = Math.max(a.y, b.y) > n.y + 1 && Math.min(a.y, b.y) < n.y + nodeHigh(n) - 1;
          expect(inX && inY, `${w.id} through ${n.id}`).toBe(false);
        }
      }
    }
  });
});

describe('parts in a group on the graph (decision 193 step 5)', () => {
  const part = (id: string): GraphPart => ({
    id,
    label: id,
    colour: id,
    from: { kind: 'score' },
    events: [],
    voices: [{ title: id, heard: true }],
    audio: [],
    strip: { level: 1 },
  });
  const g = stageGraphOf({
    every: [],
    parts: [part('kick'), part('hats'), part('bass')],
    groups: [{ id: 'group:Drums', label: 'Drums', colour: 'c', parts: ['kick', 'hats'], audio: [{ name: 'comp', title: 'Compressor' }], strip: { level: 0.5 } }],
    mixed: true,
    main: [],
  });
  it('mixes them on a node of their own, then its processors, then a row of the mixer', () => {
    const bus = g.nodes.find((n) => n.kind === 'bus')!;
    expect(bus.rows?.map((r) => r.label)).toEqual(['kick', 'hats']);
    const comp = g.nodes.find((n) => n.title === 'Compressor')!;
    expect(comp.at).toEqual({ chain: 'group', part: 'group:Drums', index: 0 });
    const mix = g.nodes.find((n) => n.id === 'mix')!;
    expect(mix.rows?.map((r) => [r.label, r.level])).toEqual([
      ['Drums', 0.5],
      ['bass', 1],
    ]);
    expect(bus.x < comp.x && comp.x < mix.x).toBe(true);
    expect(g.wires.find((w) => w.from === comp.id)).toMatchObject({ to: 'mix', toRow: 0, group: 'group:Drums', at: { chain: 'group', part: 'group:Drums', index: 1 } });
  });
  it('lights a part’s way through its group to the mixer', () => {
    expect([...pathOf(g, 'kick').nodes]).toEqual(expect.arrayContaining(['bus-group:Drums', 'group-group:Drums-0', 'mix']));
    expect(pathOf(g, 'bass').nodes.has('bus-group:Drums')).toBe(false);
  });
});
describe('effects the parts share on the graph (decision 197)', () => {
  const g = (main: readonly { name: string; title: string }[], back = true) =>
    stageGraphOf({
      every: [],
      parts: [part('kick'), part('bass')],
      mixed: true,
      main,
      sends: [{ name: 'effect:Echo', title: 'Echo', back, rows: [{ label: 'kick', colour: 'c', part: 'kick', level: 0.4 }] }],
    });
  it('stand between the mixer and what they come back into: the main chain, or the output', () => {
    const chained = g([{ name: 'limit', title: 'Limiter' }]);
    const at = (id: string) => chained.nodes.find((n) => n.id === id)!;
    expect(at('mix').x < at('send-0').x && at('send-0').x < at('main-0').x).toBe(true);
    expect(chained.wires.filter((w) => w.from === 'send-0').map((w) => w.to)).toEqual(['main-0']);
    // each a way out of the mixer and a column of its rows, at the height of what it goes into
    expect(at('mix').outs!.map((o) => o.title)).toEqual(['The mix', 'Echo']);
    expect(at('mix').rows!.map((r) => r.sends)).toEqual([[0.4], ['']]);
    expect(chained.wires.filter((w) => w.from === 'mix').map((w) => [w.to, w.fromOut])).toEqual([
      ['main-0', 0],
      ['send-0', 1],
    ]);
    for (const e of stageEnds(chained).ends.filter((e) => e.from === 'mix')) expect(e.ty).toBe(e.sy);
    const bare = g([]);
    expect(bare.wires.filter((w) => w.from === 'send-0').map((w) => w.to)).toEqual(['out']);
    expect(bare.wires.some((w) => w.from === 'mix' && w.to === 'out')).toBe(true);
  });
  it('are drawn with no way back where it isn’t known, as a device’s are', () => {
    expect(g([], false).wires.some((w) => w.from === 'send-0')).toBe(false);
  });

  it('draws a controller once, wired past the split into each part it plays, clear of the other sources (decision 202)', () => {
    const pins = { id: 'devices/protocell', title: 'protocell', page: 'devices/protocell' };
    const g = stageGraphOf({ ...band, parts: band.parts.map((p, i) => (i < 2 ? { ...p, inputs: i ? [pins] : [pins, { id: '#keys', title: 'Keys' }] } : p)) });
    const sources = g.nodes.filter((n) => n.x === 0).sort((a, b) => a.y - b.y);
    expect(sources.map((n) => n.id).sort()).toEqual(['input-#keys', 'input-devices/protocell', 'score']);
    sources.slice(1).forEach((n, i) => expect(n.y).toBeGreaterThan(sources[i]!.y + nodeHigh(sources[i]!)));
    expect(g.wires.filter((w) => w.from === 'input-devices/protocell').map((w) => [w.to, w.part])).toEqual([
      ['events-2-0', '2'],
      ['voice-1-0', '1'],
    ]);
    expect(pathOf(g, '2').nodes.has('input-devices/protocell')).toBe(true);
    expect(pathOf(g, '2').nodes.has('input-#keys')).toBe(false);
  });
});
