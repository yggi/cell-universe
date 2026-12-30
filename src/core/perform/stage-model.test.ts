import { describe, expect, it } from 'vitest';
import { liveStageOf, needsOf, stageLines, stageNowOf, type StageKnows } from './stage-model';
import { stageGraphOf } from './stage-graph';
import type { PlayPart } from '../format/play';

const pages: Record<string, { title: string; kind: string }> = {
  launchkey: { title: 'Launchkey', kind: 'device' },
  ct: { title: 'Circuit Tracks', kind: 'device' },
  'processors/seed/arp': { title: 'Arpeggiator', kind: 'processor' },
  'instruments/seed/saw-bass': { title: 'Saw bass', kind: 'instrument' },
  'processors/seed/tape-echo': { title: 'Tape echo', kind: 'processor' },
};
const knows = (here: string[]): StageKnows => ({ title: (n) => pages[n]?.title, kind: (n) => pages[n]?.kind, here: (n) => here.includes(n) });
const ev = (to: string, events: string[] = [], audio: string[] = []) => ({ events, instrument: { to }, audio });
const parts: PlayPart[] = [
  { from: 'launchkey', channel: 2, chain: ev('instruments/seed/saw-bass', ['processors/seed/arp'], ['processors/seed/tape-echo']) },
  { from: 'computer', name: 'Keys', chain: ev('ct') },
];

describe('one stage from a play (decision 189, setups and stages step 2)', () => {
  it('takes a setup’s live parts as the stage’s graph does: source, events, voices, audio, strip and the main chain', () => {
    const g = liveStageOf(parts, { strips: [{ part: 'Launchkey', level: 0.5 }], main: ['processors/seed/tape-echo'] }, knows(['launchkey', 'ct']));
    expect(g.parts.map((p) => p.label)).toEqual(['Launchkey', 'Keys']);
    expect(g.parts[0]).toMatchObject({
      from: { kind: 'live', title: 'Launchkey', sub: 'played live · ch 2', page: 'launchkey' },
      events: [{ name: 'processors/seed/arp', title: 'Arpeggiator' }],
      voices: [{ title: 'Saw bass', heard: true, page: 'instruments/seed/saw-bass' }],
      audio: [{ title: 'Tape echo' }],
      strip: { level: 0.5 },
    });
    expect(g.parts[1]!.voices).toEqual([{ title: 'Circuit Tracks', heard: false, device: 'ct', deviceTitle: 'Circuit Tracks' }]);
    expect(g.main.map((s) => s.title)).toEqual(['Tape echo']);
    expect(stageLines(g)).toEqual([]);
  });

  it('judges each stage as readiness does, and the graph shows it on its node', () => {
    const g = liveStageOf(parts, { strips: [], main: ['processors/gone'] }, knows([]));
    expect(stageLines(g).map((l) => [l.verdict, l.says])).toEqual([
      ['warn', 'Launchkey: Launchkey is not plugged in'],
      ['warn', 'Keys: Circuit Tracks is not plugged in'],
      ['warn', 'The main chain: processors/gone is not in the library'],
    ]);
    const drawn = stageGraphOf(g);
    expect(drawn.nodes.find((n) => n.id === 'from-live:Launchkey')).toMatchObject({ verdict: 'warn', says: 'Launchkey is not plugged in' });
    expect(drawn.nodes.find((n) => n.kind === 'device')).toMatchObject({ verdict: 'warn', rows: [{ verdict: 'warn' }] });
    expect(drawn.nodes.find((n) => n.id === 'main-0')).toMatchObject({ verdict: 'warn', title: 'processors/gone' });
  });

  it('draws a live part’s further input as another source of the one part (decision 202)', () => {
    const more = { ...parts[0]!, from: 'computer', name: 'Launchkey + 2' };
    const g = liveStageOf([{ ...parts[0]!, name: 'Launchkey' }, more], undefined, knows(['launchkey', 'ct']));
    expect(g.parts.map((p) => [p.label, p.inputs?.map((x) => x.title)])).toEqual([['Launchkey', ['This computer’s keys']]]);
  });

  it('names an audio part’s source', () => {
    const g = liveStageOf([{ audio: { input: [1, 2] }, name: 'Guitar', chain: { events: [], audio: ['processors/seed/tape-echo'] } }], undefined, knows([]));
    expect(g.parts[0]!.from).toEqual({ kind: 'audio', title: 'Inputs 1 and 2', sub: 'this computer’s input' });
  });

  it('says where a device’s sound comes back, from the setup’s routes', () => {
    const scarlett = { title: 'Scarlett 2i2', kind: 'device' };
    const k: StageKnows = {
      ...knows(['ct']),
      title: (n) => (n === 'scarlett' ? scarlett.title : pages[n]?.title),
      kind: (n) => (n === 'scarlett' ? scarlett.kind : pages[n]?.kind),
    };
    const g = liveStageOf(parts, undefined, k, { routes: [{ from: 'ct', to: 'scarlett', signal: 'audio', channels: { in: [1, 2] } }] });
    expect(g.parts[1]!.voices[0]!.back).toBe('back on Scarlett 2i2 in 1–2');
    expect(stageGraphOf(g).nodes.find((n) => n.kind === 'device')!.sub).toBe('device · back on Scarlett 2i2 in 1–2');
  });
});

describe('the current setup’s stage (decision 201)', () => {
  const voice = (title: string, device?: string) => ({ title, heard: !device, ...(device ? { device, deviceTitle: 'Circuit Tracks' } : {}) });
  const part = (id: string, label: string, v: ReturnType<typeof voice>) => ({ id, label, colour: 'x', from: { kind: 'score' as const }, events: [], voices: [v], audio: [] });
  const live = { every: [], parts: [part('keys', 'Keys', voice('Synth 1', 'devices/ct'))], mixed: false, main: [{ name: 'c', title: 'Compressor' }] };
  it('is the setup’s live stage where nothing plays', () => expect(stageNowOf(live, undefined).input).toBe(live));
  it('joins the play’s tree to the live parts’, the setup’s main chain kept, a device voice both play said', () => {
    const sends = [{ name: 'effect:Space', title: 'Space', back: true, rows: [{ part: 'ch1', label: 'Channel 1', colour: 'x', level: 0.4 }] }];
    const play = { sends, every: [], parts: [part('ch1', 'Channel 1', voice('Synth 1', 'devices/ct'))], mixed: true, main: [], score: { title: 'x' } };
    const now = stageNowOf(live, { key: 'melody', title: 'Melody', page: 'melody', input: play });
    expect(now.input.parts.map((p) => p.id)).toEqual(['play:ch1', 'keys']);
    expect(now.input.score?.title).toBe('Melody');
    // (what each part sends goes with the part, by the id it has here)
    expect(now.input.sends?.[0]?.rows?.[0]).toMatchObject({ part: 'play:ch1', level: 0.4 });
    expect(now.input.main.map((m) => m.title)).toEqual(['Compressor']);
    expect(now.lines.map((l) => l.says)).toContain('Melody: Channel 1 and the live Keys both play Circuit Tracks’s Synth 1');
    const graph = stageGraphOf(now.input);
    const device = graph.nodes.filter((n) => n.kind === 'device');
    expect(device).toHaveLength(1);
    expect(graph.wires.filter((w) => w.to === device[0]!.id).length).toBeGreaterThanOrEqual(2);
  });
});

describe('what a kept stage needs (decision 201)', () => {
  it('reads each device plugged in, and its sound back where its part has audio processors here', () => {
    const ct = { title: 'Circuit Tracks Synth 1', device: 'devices/ct', deviceTitle: 'Circuit Tracks', heard: false };
    const needs = needsOf([
      { voices: [{ ...ct, verdict: 'warn' as const }], audio: [{ name: 'p/echo', title: 'Tape echo' }] },
      { voices: [{ ...ct, back: 'back on the Scarlett' }], audio: [] },
      { voices: [{ title: 'Pad', heard: true, page: 'instruments/pad' }], audio: [] },
    ]);
    expect(needs).toEqual([
      { device: 'devices/ct', title: 'Circuit Tracks', says: 'Circuit Tracks plugged in', met: false },
      { device: 'devices/ct', title: 'Circuit Tracks', says: 'the sound of Circuit Tracks back into this computer, for its part’s processors of audio', met: false },
    ]);
  });
});
