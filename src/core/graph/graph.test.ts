import { describe, expect, it } from 'vitest';
import {
  audio,
  changed,
  channel,
  clock,
  edgesOf,
  endText,
  follow,
  graphProblems,
  holderOf,
  layGraphs,
  meet,
  midi,
  notes,
  transport,
  usb,
  valueAt,
  type Graph,
  type Layer,
  type Row,
} from './index';

const said = (g: Graph) => edgesOf(g).map((e) => `${e.from.map(endText).join(' + ')} > ${e.to.map(endText).join(' + ')}`);
const SOUND = [audio()];
const row = (id: string, x: Partial<Row>): Row => ({ id, label: id, ...x });

/** Two tracks on MIDI, a bass and a kit, mixed. */
const BAND: Graph = {
  ports: [
    row('midi-in', { in: [midi([channel('bass'), channel('kit'), clock])] }),
    row('usb', { in: [usb([midi([channel('bass'), transport])])] }),
    row('out', { out: SOUND }),
    row('phones', { out: SOUND }),
  ],
  nodes: [
    {
      id: 'seq',
      title: 'Sequencer',
      rows: [row('transport', { in: [transport, clock], out: [clock] }), row('bass', { in: [notes], out: [notes] }), row('kit', { in: [notes], out: [notes] })],
    },
    { id: 'saw', title: 'Saw', rows: [row('bass', { in: [notes], out: SOUND })] },
    { id: 'drums', title: 'Drums', rows: [row('kit', { in: [notes] }), row('kick', { of: 'kit', out: SOUND }), row('snare', { of: 'kit', out: SOUND })] },
    { id: 'mixer', title: 'Mixer', rows: [...['bass', 'kick', 'snare'].map((id) => row(id, { in: SOUND })), row('main', { out: SOUND })] },
  ],
  wires: ['#midi-in, #usb > seq', 'seq > saw, drums', 'saw, drums > mixer', 'mixer/main > #out, #phones'],
};

describe('signals as a stack (decision 207)', () => {
  it('meets a signal with the one branch of another that is it', () => {
    expect(meet(usb([midi([clock]), audio()]), clock)).toEqual({ from: ['midi', 'clock'], to: [] });
    expect(meet(notes, channel('bass'))).toEqual({ from: [], to: ['notes'] });
    expect(meet(audio(1), audio(2))).toEqual({ from: [], to: [] });
  });
  it('lets nothing through where nothing is shared, or where a name has to say which', () => {
    expect(meet(usb([midi()]), audio())).toBeUndefined();
    expect(meet(midi([channel('bass')]), midi([channel('kit')]))).toBeUndefined();
    expect(meet(midi([channel('bass'), channel('kit')]), notes)).toBeUndefined();
  });
});

describe('a graph from its wires (decision 207)', () => {
  it('joins a row to the row of its name, and to its branch of a cable', () => {
    expect(graphProblems(BAND)).toEqual([]);
    expect(said(BAND)).toEqual([
      '#midi-in/midi/clock > seq/transport/clock',
      '#midi-in/midi/bass/notes + #usb/usb/midi/bass/notes > seq/bass/notes',
      '#midi-in/midi/kit/notes > seq/kit/notes',
      '#usb/usb/midi/transport > seq/transport/transport',
      'seq/bass/notes > saw/bass/notes',
      'seq/kit/notes > drums/kit/notes',
      'saw/bass/audio > mixer/bass/audio',
      'drums/kick/audio > mixer/kick/audio',
      'drums/snare/audio > mixer/snare/audio',
      'mixer/main/audio > #out/audio + #phones/audio',
    ]);
  });
  it('says what is wrong with it', () => {
    const wrong = (wires: Graph['wires']) => graphProblems({ ...BAND, wires });
    expect(wrong(['saw > tape'])).toEqual(['saw joins nothing in "saw > tape"', 'tape joins nothing in "saw > tape"']);
    expect(wrong(['seq/bass > mixer/bass'])[0]).toMatch(/joins nothing/);
    expect(wrong(['seq/bass > saw/bass', '#midi-in/bass > saw/bass'])).toEqual(['saw/bass/notes has two edges in']);
    expect(wrong(['drums/kick, drums/snare > #out'])).toEqual(['drums/kick/audio and drums/snare/audio merge without a mixer']);
    const inside = { ...BAND, nodes: BAND.nodes.map((n) => (n.id === 'mixer' ? { ...n, graph: { ports: [row('aux', { out: SOUND })], nodes: [], wires: [] } } : n)) };
    expect(graphProblems(inside)).toEqual(['mixer has no row for its inner port #aux']);
    const cell = { ...BAND, nodes: [{ id: 'fx', title: 'FX', rows: [row('a', { cells: { size: 'fx.size' } })] }], wires: [] };
    expect(graphProblems(cell, new Set())).toEqual(['fx/a has no column size', 'parameter fx.size of fx is not its own']);
  });
  it('follows a signal through rows, the rows of one, and a mixer, both ways', () => {
    expect(follow(BAND, { row: 'midi-in', path: ['midi', 'kit'] })).toEqual(['seq/kit', 'drums/kit', 'mixer/kick', 'mixer/snare', '#out', '#phones']);
    expect(follow(BAND, { node: 'mixer', row: 'snare' }, false)).toEqual(['drums/snare', 'seq/kit', '#midi-in']);
  });
  it('is laid over by layers, each node from the uppermost that gives it', () => {
    const g = layGraphs([
      { layer: 'band', graph: BAND },
      { layer: 'live', graph: { nodes: [{ id: 'saw', title: 'Square', rows: BAND.nodes[1]!.rows }] }, without: ['#phones', 'mixer/main > #out, #phones'] },
    ]);
    expect([g.nodes[1]!.title, g.placed.get('saw'), g.placed.get('drums')]).toEqual(['Square', 'live', 'band']);
    expect([g.ports.length, g.wires.length]).toEqual([3, 3]);
  });
});

describe('a change is a draft below the page that holds the value (decision 207)', () => {
  const L6: Layer = { id: 'devices/l6max', nodes: ['devices/l6max'] };
  const level = '[[devices/l6max#mixer/ch-3.level]]';
  it('below the device, just connected, that one value known', () => {
    const now = changed([L6], level, 71, 'memory');
    expect(now[1]).toEqual({ id: 'devices/l6max/draft', draft: { of: 'devices/l6max', in: 'memory' }, set: { [level]: 71 } });
    expect(valueAt(now, '[[devices/l6max#mixer/ch-4.level]]')).toEqual({});
  });
  it('below the preset applied, the preset itself left as it was', () => {
    const preset: Layer = { id: 'devices/l6max/dark', set: { [level]: 40 } };
    const now = changed([L6, preset], level, 71, 'memory');
    expect(now.map((l) => l.id)).toEqual(['devices/l6max', 'devices/l6max/dark', 'devices/l6max/dark/draft']);
    expect([now[1], valueAt(now, level)]).toEqual([preset, { value: 71, from: 'devices/l6max/dark/draft' }]);
  });
  it('below an instrument’s audition, not the instrument, and gathers there', () => {
    const audition: Layer = { id: 'instruments/saw/audition', nodes: ['saw'] };
    let now = changed([audition], 'saw.cutoff', 0.5, 'library');
    now = changed(now, 'saw.cutoff', 0.6, 'library');
    now = changed(now, 'saw.res', 0.1, 'library');
    expect(now).toEqual([audition, { id: 'instruments/saw/audition/draft', draft: { of: audition.id, in: 'library' }, set: { 'saw.cutoff': 0.6, 'saw.res': 0.1 } }]);
    expect([holderOf(now, 'saw.cutoff'), holderOf(now, 'saw.drive')]).toEqual(['instruments/saw/audition/draft', audition.id]);
  });
  it('nowhere, where nothing open holds it', () => expect(changed([L6], 'bass.cutoff', 1, 'library')).toEqual([L6]));
});
