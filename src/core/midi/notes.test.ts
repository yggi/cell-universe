import { describe, expect, it } from 'vitest';
import { stepAt, withNote, withNotes, withoutNote } from './notes';
import { readMidi, secondsAt, swing, writeMidi, type MidiFile } from './smf';
import { SEED_PPQ, SEED_SCORES } from '../seed/scores';

const read = (bytes: Uint8Array | { problem: string }): MidiFile => {
  if (!(bytes instanceof Uint8Array)) throw new Error(bytes.problem);
  const f = readMidi(bytes);
  if ('problem' in f) throw new Error(f.problem);
  return f;
};

const chunk = (id: string, body: number[]) => {
  const n = body.length;
  return [...[...id].map((c) => c.charCodeAt(0)), (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...body];
};
const text = (s: string) => [...new TextEncoder().encode(s)];

/** Format 1, 96 a quarter: a conductor track (a name, two tempos, a meter), a piano with a program, a controller, running status and SysEx, and a bass. */
const RICH = new Uint8Array([
  ...chunk('MThd', [0, 1, 0, 3, 0, 96]),
  ...chunk('MTrk', [
    0,
    0xff,
    0x03,
    4,
    ...text('Song'),
    0,
    0xff,
    0x51,
    3,
    0x07,
    0xa1,
    0x20,
    0,
    0xff,
    0x58,
    4,
    3,
    2,
    24,
    8,
    0x81,
    0x40,
    0xff,
    0x51,
    3,
    0x09,
    0x27,
    0xc0,
    0,
    0xff,
    0x2f,
    0,
  ]),
  ...chunk('MTrk', [
    0,
    0xff,
    0x03,
    5,
    ...text('Piano'),
    0,
    0xc0,
    4,
    0,
    0xb0,
    7,
    100,
    0,
    0xf0,
    3,
    0x7e,
    0x7f,
    0xf7,
    0,
    0x90,
    60,
    90,
    0,
    64,
    80, // running status
    48,
    0x80,
    60,
    0,
    0,
    64,
    0, // running status, a note off
    48,
    0xb0,
    64,
    127,
    0,
    0x90,
    67,
    70,
    96,
    67,
    0, // a note on of velocity 0 as its off
    0,
    0xff,
    0x2f,
    0,
  ]),
  ...chunk('MTrk', [0, 0xff, 0x03, 4, ...text('Bass'), 0, 0x91, 36, 100, 0x81, 0x40, 0x81, 36, 0, 0, 0xff, 0x2f, 0]),
]);

describe("a score's notes edited on its roll (#235 item 3)", () => {
  it('writes its own notes back as they were, every other event kept: names, tempos, meter, controllers, program', () => {
    const f = read(RICH);
    const back = read(withNotes(RICH, f.notes));
    expect(back).toEqual(f);
  });

  it('keeps what a read skips: SysEx, as written', () => {
    const out = withNotes(RICH, read(RICH).notes) as Uint8Array;
    const at = out.indexOf(0xf0);
    expect([...out.subarray(at, at + 5)]).toEqual([0xf0, 3, 0x7e, 0x7f, 0xf7]);
  });

  it('adds a note in its part, and takes one away, the rest as they were', () => {
    const f = read(RICH);
    const added = withNote(f.notes, { track: 2, channel: 1, key: 43, velocity: 100, tick: 96, ticks: 24 });
    const g = read(withNotes(RICH, added));
    expect(g.notes).toHaveLength(f.notes.length + 1);
    expect(g.notes.find((n) => n.key === 43)).toEqual({ track: 2, channel: 1, key: 43, velocity: 100, tick: 96, ticks: 24 });
    expect(g.tracks.map((t) => t.notes)).toEqual([0, 3, 2]);
    const i = g.notes.findIndex((n) => n.key === 64);
    const h = read(withNotes(RICH, withoutNote(g.notes, i)));
    expect(h.notes.map((n) => n.key)).toEqual(g.notes.filter((_, j) => j !== i).map((n) => n.key));
    expect(h.controls).toEqual(f.controls);
    expect(h.tempos).toEqual(f.tempos);
  });

  it('a note past the end lengthens its track; one in a track the file lacks goes in its last', () => {
    const f = read(RICH);
    const g = read(withNotes(RICH, withNote(f.notes, { track: 9, channel: 0, key: 72, velocity: 64, tick: 960, ticks: 96 })));
    expect(g.end).toBe(1056);
    expect(g.notes.at(-1)).toMatchObject({ track: 2, key: 72, tick: 960 });
  });

  it("keeps every seed score's notes through a rewrite", () => {
    for (const s of SEED_SCORES) {
      const bytes = writeMidi({ ppq: SEED_PPQ, notes: s.notes, end: s.end, meter: { numerator: 4, denominator: 4 } });
      expect(read(withNotes(bytes, read(bytes).notes))).toEqual(read(bytes));
    }
  });

  it('refuses what is not a MIDI file', () => {
    expect(withNotes(new Uint8Array([1, 2, 3]), [])).toEqual({ problem: 'not a MIDI file: no MThd header' });
  });

  it('a tap is in the sixteenth drawn at or before it, through tempo changes, the tempo played and swing', () => {
    const f = read(RICH);
    // 120 BPM for two quarters, then 100: a sixteenth 0.125 s, then 0.15 s
    expect(stepAt(f, 0)).toBe(0);
    expect(stepAt(f, 0.12)).toBe(0);
    expect(stepAt(f, 0.13)).toBe(24);
    expect(stepAt(f, 1.0 + 0.15 * 2 + 0.01)).toBe(192 + 48);
    expect(stepAt(f, 1.0 + 0.15 * 3 - 0.01)).toBe(192 + 48);
    // played twice as fast: the same step at half the time
    expect(stepAt(f, 0.065, 2)).toBe(24);
    // swung: each step from where it is drawn to the next
    for (const sw of [0.5, 0.6, 2 / 3])
      for (let s = 0; s < 16; s++) {
        const shown = (t: number) => secondsAt(f, swing(t * 24, 96, sw)) / 1.5;
        expect(stepAt(f, shown(s) + 0.001, 1.5, sw)).toBe(s * 24);
        expect(stepAt(f, shown(s + 1) - 0.001, 1.5, sw)).toBe(s * 24);
      }
  });
});
