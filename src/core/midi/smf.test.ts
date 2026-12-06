import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scorePages } from '../library/scores';
import { readEntry } from '../format/library';
import { midiFacts, readMidi, secondsAt, swing } from './smf';

const TINY = new Uint8Array(readFileSync(join(import.meta.dirname, '../../../fixtures/midi/tiny.mid')));
const tiny = () => {
  const f = readMidi(TINY);
  if ('problem' in f) throw new Error(f.problem);
  return f;
};

describe('a MIDI file', () => {
  it('reads the fixture, written by Python by hand: tracks, notes, running status, a note-on of velocity 0', () => {
    const f = tiny();
    expect(f).toMatchObject({ format: 1, ppq: 96, end: 576 });
    expect(f.tracks).toEqual([
      { name: 'Tiny', notes: 0 },
      { name: 'Bass', notes: 4 },
      { name: 'Drums', notes: 2 },
    ]);
    expect(f.notes.filter((n) => n.track === 1).map((n) => [n.key, n.tick, n.ticks, n.velocity])).toEqual([
      [36, 0, 96, 100],
      [43, 96, 48, 90],
      [48, 192, 96, 80],
      [36, 384, 192, 110],
    ]);
    expect(f.notes.filter((n) => n.channel === 9).map((n) => [n.key, n.tick])).toEqual([
      [36, 0],
      [38, 96],
    ]);
  });

  it('times ticks through its tempo changes, and records its facts', () => {
    const f = tiny();
    expect(f.tempos).toEqual([
      { tick: 0, micros: 600000 },
      { tick: 288, micros: 400000 },
    ]);
    expect(secondsAt(f, 96)).toBeCloseTo(0.6, 9);
    expect(secondsAt(f, 576)).toBeCloseTo(3 * 0.6 + 3 * 0.4, 9);
    expect(midiFacts(f)).toEqual({ tracks: 3, notes: 6, seconds: 3, tempo: 100, meter: '3/4', ppq: 96 });
  });

  it('refuses a file that is no MIDI', () => expect(readMidi(new Uint8Array(20))).toEqual({ problem: expect.stringContaining('MThd') }));

  it('becomes a score page that reads with no problem', async () => {
    const got = await scorePages({ name: 'Tiny.mid', bytes: TINY }, { dir: 'scores', sha256: async () => 'a'.repeat(64), taken: () => false });
    if ('problem' in got) throw new Error(got.problem);
    const md = got.files.find((f) => f.path === 'scores/tiny.md')!;
    expect(readEntry('scores/tiny', md.data as string)).toMatchObject({ page: { kind: 'score', format: 'midi', attachment: 'tiny.mid', meta: { tempo: 100, notes: 6 } } });
    expect(md.data).toContain('Tracks: Tiny, Bass, Drums.');
  });
});

describe('swing', () => {
  it('keeps straight time, and moves the off-beat to two thirds for a shuffle', () => {
    expect(swing(48, 96, 0.5)).toBe(48);
    expect(swing(48, 96, 2 / 3)).toBeCloseTo(64, 9);
    expect(swing(96, 96, 2 / 3)).toBe(96);
    expect(swing(24, 96, 2 / 3)).toBeCloseTo(32, 9);
    expect(swing(72, 96, 2 / 3)).toBeCloseTo(80, 9);
  });
});

describe('a MIDI file written', () => {
  it('reads back as its notes, name, tempo and meter, notes at one tick off before on', async () => {
    const { writeMidi } = await import('./smf');
    const notes = [
      { channel: 0, key: 60, velocity: 100, tick: 0, ticks: 96 },
      { channel: 0, key: 60, velocity: 90, tick: 96, ticks: 96 },
      { channel: 9, key: 36, velocity: 127, tick: 0, ticks: 24 },
    ];
    const f = readMidi(writeMidi({ ppq: 96, name: 'Two Cs', micros: 400000, meter: { numerator: 3, denominator: 4 }, notes, end: 384 }));
    if ('problem' in f) throw new Error(f.problem);
    expect(f).toMatchObject({
      format: 0,
      ppq: 96,
      end: 384,
      tracks: [{ name: 'Two Cs', notes: 3 }],
      tempos: [{ tick: 0, micros: 400000 }],
      meters: [{ tick: 0, numerator: 3, denominator: 4 }],
    });
    expect(f.notes.map(({ channel, key, velocity, tick, ticks }) => ({ channel, key, velocity, tick, ticks }))).toEqual([notes[2], notes[0], notes[1]]);
  });

  it('writes a fractional division (a file read in SMPTE frames) at 960 a quarter, at the same times', async () => {
    const { writeMidi } = await import('./smf');
    // 29.97 fps at 40 ticks a frame: 1198.8 ticks a second, read as 599.4 a quarter at 120 BPM
    const f = readMidi(writeMidi({ ppq: 599.4, notes: [{ channel: 0, key: 60, velocity: 100, tick: 599.4, ticks: 299.7 }] }));
    if ('problem' in f) throw new Error(f.problem);
    expect(f.ppq).toBe(960);
    expect(f.notes[0]).toMatchObject({ tick: 960, ticks: 480 });
  });
});
