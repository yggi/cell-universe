import { describe, expect, it } from 'vitest';
import { drumMidi, drumSteps, isDrumScore, toggled, withBars } from './steps';
import { readMidi, writeMidi, type MidiFile } from './smf';
import { SEED_PPQ, SEED_SCORES } from '../seed/scores';
import { SEED_KIT_MEMBERS } from '../seed/instruments';

const read = (bytes: Uint8Array): MidiFile => {
  const f = readMidi(bytes);
  if ('problem' in f) throw new Error(f.problem);
  return f;
};
const seedFile = (slug: string): MidiFile => {
  const s = SEED_SCORES.find((x) => x.slug === slug)!;
  return read(writeMidi({ ppq: SEED_PPQ, notes: s.notes, end: s.end, meter: { numerator: 4, denominator: 4 } }));
};
const DRUM_SCORES = SEED_SCORES.filter((s) => s.tags.includes('drums')).map((s) => s.slug);
const KIT = SEED_KIT_MEMBERS.map((m) => m.note);
const notesOf = (f: MidiFile) => f.notes.map((n) => [n.key, n.tick, n.velocity].join(' ')).sort();

describe('a drum score as a step grid (decision 118)', () => {
  it('the seed kit plays every note of every seed drum score: none silent from a missing member (#158)', () => {
    expect(DRUM_SCORES.length).toBe(3);
    for (const slug of DRUM_SCORES) {
      const f = seedFile(slug);
      expect(isDrumScore(f)).toBe(true);
      expect(f.notes.filter((n) => !KIT.includes(n.key))).toEqual([]);
    }
  });

  it('reads each seed drum score as a grid of the kit, on its steps, and writes it back as it was', () => {
    for (const slug of DRUM_SCORES) {
      const f = seedFile(slug);
      const s = drumSteps(f, KIT);
      expect(s.rows.map((r) => r.key)).toEqual(KIT);
      expect(s.steps).toBe(32);
      expect(s.moved).toBe(0);
      const back = read(drumMidi(s));
      expect(notesOf(back)).toEqual(notesOf(f));
      expect(back.end).toBe(f.end);
    }
  });

  it('names the kit’s rows by General MIDI and adds a drum the kit lacks after them', () => {
    const f = read(writeMidi({ ppq: 96, notes: [{ channel: 9, key: 49, velocity: 90, tick: 0, ticks: 24 }] }));
    const s = drumSteps(f, [36, 38]);
    expect(s.rows.map((r) => r.label)).toEqual(['Kick', 'Snare', 'Crash']);
    expect(s.rows[2]!.hits.slice(0, 2)).toEqual([90, 0]);
    expect(s.steps).toBe(16);
  });

  it('toggles a step, and lengthens by repeating its bars', () => {
    const one = drumSteps(read(writeMidi({ ppq: 96, notes: [{ channel: 9, key: 36, velocity: 110, tick: 0, ticks: 24 }] })), [36, 38]);
    const s = toggled(toggled(one, 38, 4), 36, 0);
    expect(s.rows[0]!.hits[0]).toBe(0);
    expect(s.rows[1]!.hits[4]).toBe(100);
    const two = withBars(s, 2);
    expect(two.steps).toBe(32);
    expect(two.rows[1]!.hits[20]).toBe(100);
    expect(withBars(two, 1).rows[1]!.hits.length).toBe(16);
  });

  it('reads a note between two steps onto the nearer and counts it', () => {
    const f = read(writeMidi({ ppq: 96, notes: [{ channel: 9, key: 42, velocity: 80, tick: 30, ticks: 10 }] }));
    const s = drumSteps(f);
    expect(s.moved).toBe(1);
    expect(s.rows[0]!.hits[1]).toBe(80);
  });

  it('takes a score with a pitched note for no drum score', () => {
    const f = read(writeMidi({ ppq: 96, notes: [{ channel: 0, key: 60, velocity: 80, tick: 0, ticks: 96 }] }));
    expect(isDrumScore(f)).toBe(false);
  });
});
