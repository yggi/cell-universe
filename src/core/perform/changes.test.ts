import { describe, expect, it } from 'vitest';
import { changesSaid, disruptionOf, stageChanges, type LiveFacts } from './changes';
import { withStrip } from './mix';
import { plainPerformance as plain } from './performance';

describe('what changed on a stage', () => {
  const was = plain([
    { part: '0:1', to: 'cells/bass', events: ['processors/arp'] },
    { part: '0:2', to: 'cells/lead' },
  ]);
  it('says nothing where nothing changed', () => {
    expect([...stageChanges(was, was)]).toEqual([]);
  });
  it('marks each thing that changed where it stands', () => {
    const now = withStrip(
      {
        ...was,
        tempo: 1.2,
        voicings: [
          { part: '0:1', to: 'cells/bass', knobs: { cutoff: 0.6 }, events: ['processors/arp', 'processors/chord'], eventValues: [{ rate: 8 }] },
          { part: '0:2', to: 'cells/pad' },
        ],
      },
      '0:2',
      { level: 0.5 },
    );
    expect([...stageChanges(now, was)].sort()).toEqual(
      ['events:0:1:processors/arp', 'events:0:1:processors/chord', 'mix:0:2', 'part:0:2', 'transport', 'voice:0:1:cells/bass', 'voice:0:2:cells/pad'].sort(),
    );
  });
  it('marks a chain a stage was taken off', () => {
    const now = { ...was, voicings: [{ part: '0:1', to: 'cells/bass' }, was.voicings[1]!] };
    expect([...stageChanges(now, was)]).toEqual(['chain:events:0:1']);
  });
});

describe('how a change is heard while it plays', () => {
  const notes: LiveFacts = { live: false, alone: false, text: false, revoice: false, pitched: false, beside: false };
  const piece: LiveFacts = { live: true, alone: true, text: false, revoice: true, pitched: true, beside: false };
  it('played from its notes: audio and transposition in place, the rest again from the next bar', () => {
    expect(disruptionOf('audio', notes)).toBe('live');
    expect(disruptionOf('transpose', notes)).toBe('live');
    for (const k of ['knob', 'voices', 'events', 'mix', 'tempo', 'score', 'click'] as const) expect(disruptionOf(k, notes)).toBe('bar');
  });
  it('played by a live piece of cells alone: its knobs, voices, mix, tempo and score in place', () => {
    for (const k of ['knob', 'voices', 'mix', 'tempo', 'score', 'events'] as const) expect(disruptionOf(k, piece)).toBe('live');
    expect(disruptionOf('events', { ...piece, alone: false })).toBe('bar');
    expect(disruptionOf('voices', { ...piece, alone: false })).toBe('live');
    expect(disruptionOf('click', piece)).toBe('bar');
    expect(disruptionOf('transpose', { ...piece, text: true })).toBe('bar');
    expect(disruptionOf('tempo', { ...piece, beside: true })).toBe('bar');
  });
});

describe('a stage’s changes said', () => {
  it('names each by its part and its page', () => {
    const said = changesSaid(new Set(['transport', 'voice:0:1:cells/bass', 'events:0:1:processors/arp', 'events:play:processors/chord', 'mix:0:2']), {
      part: (id) => `Part ${id}`,
      page: (n) => n.split('/').pop()!,
    });
    expect(said.map((x) => x.label)).toEqual(['Its tempo, swing or loop', 'Part 0:1: bass', 'Part 0:1: arp', 'Every part: chord', 'Part 0:2: its mix']);
    expect(said.map((x) => x.kind)).toEqual(['tempo', 'knob', 'events', 'events', 'mix']);
  });
});
