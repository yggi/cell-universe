import { describe, expect, it } from 'vitest';
import { innerGraph, rowVerdict, type InnerKnows } from './inner';
import type { PlayPart } from '../format/play';

const pages: Record<string, { title: string; kind: string }> = {
  launchkey: { title: 'Launchkey', kind: 'device' },
  ct: { title: 'Circuit Tracks', kind: 'device' },
  'processors/seed/arp': { title: 'Arpeggiator', kind: 'processor' },
  'instruments/seed/saw-bass': { title: 'Saw bass', kind: 'instrument' },
  'processors/seed/tape-echo': { title: 'Tape echo', kind: 'processor' },
};
const knows = (here: string[]): InnerKnows => ({ title: (n) => pages[n]?.title, kind: (n) => pages[n]?.kind, here: (n) => here.includes(n) });
const ev = (to: string, events: string[] = [], audio: string[] = []) => ({ events, instrument: { to }, audio });

describe('the computer’s inner graph (decision 184, #350 step 7)', () => {
  const parts: PlayPart[] = [
    { from: 'launchkey', chain: ev('instruments/seed/saw-bass', ['processors/seed/arp'], ['processors/seed/tape-echo']) },
    { from: 'computer', name: 'Keys', chain: ev('ct') },
  ];

  it('draws a row a chain, source to strip, and the main chain into the outputs', () => {
    const g = innerGraph(parts, { strips: [{ part: 'Launchkey', level: 0.5 }], main: ['processors/seed/tape-echo'] }, knows(['launchkey', 'ct']));
    expect(g.rows.map((r) => r.name)).toEqual(['Launchkey', 'Keys']);
    expect(g.rows[0]!.stages.map((s) => `${s.kind} ${s.words}`)).toEqual(['source Launchkey', 'events Arpeggiator', 'instrument Saw bass', 'audio Tape echo', 'strip 50 %']);
    expect(g.rows[1]!.stages.map((s) => `${s.kind} ${s.words}`)).toEqual(['source this computer', 'instrument Circuit Tracks', 'strip mixed on its device']);
    expect(g.main.map((s) => s.words)).toEqual(['Tape echo', 'outputs']);
    expect(g.lines).toEqual([]);
  });

  it('warns where a device is away or a page is gone, the main chain too', () => {
    const g = innerGraph(parts, { strips: [], main: ['processors/gone'] }, knows([]));
    expect(g.lines.map((l) => [l.verdict, l.says])).toEqual([
      ['warn', 'Launchkey: Launchkey is not plugged in'],
      ['warn', 'Keys: Circuit Tracks is not plugged in'],
      ['warn', 'The main chain: processors/gone is not in the library'],
    ]);
    expect(rowVerdict(g.rows[0]!)).toBe('warn');
  });

  it('opens layers as rows of their own, a layer’s warning its part’s', () => {
    const g = innerGraph([{ from: 'computer', chain: { events: [], layers: [ev('instruments/seed/saw-bass'), ev('ct')], audio: [] } }], undefined, knows([]));
    expect(g.rows[0]!.stages.map((s) => s.words)).toContain('2 layers');
    expect(g.rows[0]!.layers!.map((l) => l.stages.map((s) => s.words).join(' > '))).toEqual(['Saw bass', 'Circuit Tracks']);
    expect(rowVerdict(g.rows[0]!)).toBe('warn');
    expect(g.lines.map((l) => l.says)).toEqual(['computer, layer 2: Circuit Tracks is not plugged in']);
  });
});
