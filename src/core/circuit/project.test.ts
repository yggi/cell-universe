// A Circuit Tracks project's patterns (Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982, read), on a project
// written here by hand at those offsets: not yet a project from the owner's device.
import { describe, expect, it } from 'vitest';
import { readMidi, writeMidi } from '../midi/smf';
import { patternLabel, patternMidi, projectName, readPatterns } from './project';
import { PROJECT_BYTES } from './pack';

function project(): Uint8Array {
  const b = new Uint8Array(PROJECT_BYTES);
  [...'My Song'.padEnd(32)].forEach((c, i) => (b[0x10 + i] = c.charCodeAt(0)));
  // Synth 2's pattern 3 (the 11th note pattern): steps 0 and 4 at 1/16, C4 then a chord of E4 and G4
  const o = 0x2e4 + 0xca8 * 10;
  b[o + 0x380] = 7; // last step
  b[o + 0x380 + 1] = 0; // first step
  b[o + 0x380 + 2] = 3; // 1/16
  b[o] = 1;
  b.set([60, 6, 0, 100], o + 4);
  b[o + 4 * 28] = 0b11;
  b.set([64, 3, 2, 90], o + 4 * 28 + 4);
  b.set([67, 12, 0, 80], o + 4 * 28 + 8);
  // Drum 2's pattern 1: a hit on step 2, struck on micro-steps 0 and 3
  const d = 0xcd74 + 0x6a8 * 8;
  b[d + 0x80] = 15;
  b[d + 0x80 + 2] = 3;
  b[d + 2] = 110;
  b[d + 96 + 2] = 0b1001;
  return b;
}

describe('a Circuit Tracks project’s patterns', () => {
  it('reads its name and its 64 patterns, the notes where they were written', () => {
    const b = project();
    expect(projectName(b)).toBe('My Song');
    const all = readPatterns(b);
    if ('problem' in all) throw new Error(all.problem);
    expect(all).toHaveLength(64);
    const used = all.filter((p) => p.notes.length);
    expect(used.map(patternLabel)).toEqual(['Synth 2 · 3', 'Drum 2 · 1']);
    expect(used[0]!.notes.map((n) => [n.step, n.key, n.velocity, n.micro, n.gate])).toEqual([
      [0, 60, 100, 0, 6],
      [4, 64, 90, 2, 3],
      [4, 67, 80, 0, 12],
    ]);
    expect(used[1]!.notes.map((n) => [n.step, n.key, n.micro])).toEqual([
      [2, 62, 0],
      [2, 62, 3],
    ]);
  });

  it('writes a pattern as one loop of a MIDI file on its track’s channel, its micro-timing and gate in sixths of a step', () => {
    const all = readPatterns(project());
    if ('problem' in all) throw new Error(all.problem);
    const synth = readMidi(writeMidi(patternMidi(all.find((p) => p.notes.length)!)));
    if ('problem' in synth) throw new Error(synth.problem);
    const notes = synth.notes.map((n) => [n.channel, n.key, n.tick, n.ticks]);
    // a step of a sixteenth is 120 ticks: a gate of 6 sixths a whole step, micro 2 a third of one; the chord's G4 cut at the loop's end
    expect(notes).toEqual([
      [1, 60, 0, 120],
      [1, 67, 480, 240],
      [1, 64, 520, 60],
    ]);
    const drums = patternMidi(all.filter((p) => p.notes.length)[1]!);
    expect(drums.notes.map((n) => [n.channel, n.key, n.tick])).toEqual([
      [9, 62, 240],
      [9, 62, 300],
    ]);
  });

  it('says a file too short is no project', () => {
    expect(readPatterns(new Uint8Array(100))).toEqual({ problem: '100 bytes: too short for a project' });
  });
});
