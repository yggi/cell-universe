// Where a device plays a score (decision 068): each driver's voices on the channels set, drums on their keys.
import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_CONTROL } from './circuit-tracks/remote';
import { EP_133_CONTROL } from './ep-133/remote';
import { forVoice, gmFamily, voicesOf } from './voices';

describe('a device’s voices', () => {
  it('the Circuit Tracks: two synths, the drums on their four notes, the MIDI tracks passing notes on, each on the channel set', () => {
    const v = voicesOf(CIRCUIT_TRACKS_CONTROL, { synth2: 5 });
    expect(v.map((x) => [x.id, x.channel, x.role])).toEqual([
      ['synth1', 1, 'pitched'],
      ['synth2', 5, 'pitched'],
      ['drums', 10, 'drums'],
      ['midi1', 3, 'passed'],
      ['midi2', 4, 'passed'],
    ]);
    const drums = v.find((x) => x.id === 'drums')!;
    // a kick, a snare, a clap, a closed hat, a crash
    expect([36, 38, 39, 42, 49].map((k) => drums.drum!(k))).toEqual([60, 62, 62, 64, 65]);
  });

  it('the EP-133: each group’s pads on its one channel, a drum note at its place from 36, and keys mode', () => {
    const v = voicesOf(EP_133_CONTROL, { ep133: 3 });
    expect(v.map((x) => x.label)).toEqual(['Group A', 'Group B', 'Group C', 'Group D', 'Keys']);
    expect(v.every((x) => x.channel === 3)).toBe(true);
    const b = v[1]!;
    expect([36, 38, 47, 48].map((k) => b.drum!(k))).toEqual([48, 50, 59, 48]);
    expect(b.pads!.slice(0, 3)).toEqual([
      { key: 48, label: '.' },
      { key: 49, label: '0' },
      { key: 50, label: 'ENTER' },
    ]);
  });

  it('sends a score’s notes on a voice’s channel, drums mapped and pitches as they are', () => {
    const notes = [
      { key: 36, channel: 9, tick: 0 },
      { key: 61, channel: 0, tick: 0 },
    ];
    const [, , drums] = voicesOf(CIRCUIT_TRACKS_CONTROL);
    expect(forVoice(notes, drums!)).toEqual([
      { key: 60, channel: 9, tick: 0 },
      { key: 65, channel: 9, tick: 0 },
    ]);
    const [synth] = voicesOf(CIRCUIT_TRACKS_CONTROL);
    expect(forVoice(notes, synth!).map((n) => [n.key, n.channel])).toEqual([
      [36, 0],
      [61, 0],
    ]);
    expect(gmFamily(46)).toBe('hat');
  });
});
