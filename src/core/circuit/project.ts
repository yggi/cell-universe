/**
 * Lifted from Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982 (MIT): its offsets of a project's patterns, its
 * `patParse`, `patCells` and `patMidi`, ported and typed; nothing of the mod's own bytes.
 *
 * A Circuit Tracks project's patterns, read from its `.ncs` file (160,780 bytes): 8 patterns for each of its 8 tracks.
 * The offsets are Circuit Hacks' reading of the stock firmware 1.2.1, checked there against a whole card's 173 projects
 * and 2,768 patterns rebuilt byte for byte; read here, not yet run on the owner's projects.
 *
 * - **The name:** 32 characters at byte 16, spaces after it.
 * - **A note track's pattern** (Synth 1 and 2 at `0x2E4`, MIDI 1 and 2 at `0x1A27C`, 3,240 bytes each): 32 steps of 28
 *   bytes, each a mask of up to six notes, its probability and mutate, then each note's key, gate in sixths of a step
 *   (its top bit a tie), micro-timing in sixths and velocity; at `0x380` its last and first step, its rate and direction.
 * - **A drum's pattern** (Drum 1 to 4 at `0xCD74`, 1,704 bytes each): a velocity a step (0 no hit), then a probability,
 *   a sample flip and a mask of the six micro-steps it strikes, 32 each; at `0x80` its last and first step and rate.
 * - **A rate** is one of 1/32T to 1/4, 40 to 480 ticks a step at 480 a quarter; 1/16 (120) by default.
 */
import type { MidiToWrite } from '../midi/smf';

export const PROJECT_NAME_AT = 0x10;
/** Its tempo in beats a minute, a byte (namirsab/circuit-tracks-tools docs/ncs-format.md @ f064cee, MIT; its example projects). */
export const PROJECT_TEMPO_AT = 0x34;
export const PATTERNS_PER_TRACK = 8;
export const STEPS = 32;

/** The tracks in the device's order, each with the channel it plays on by default (User Guide v3, p. 103). */
export const PROJECT_TRACKS = [
  { id: 'synth1', label: 'Synth 1', channel: 1 },
  { id: 'synth2', label: 'Synth 2', channel: 2 },
  { id: 'midi1', label: 'MIDI 1', channel: 3 },
  { id: 'midi2', label: 'MIDI 2', channel: 4 },
  { id: 'drum1', label: 'Drum 1', channel: 10 },
  { id: 'drum2', label: 'Drum 2', channel: 10 },
  { id: 'drum3', label: 'Drum 3', channel: 10 },
  { id: 'drum4', label: 'Drum 4', channel: 10 },
] as const;

/** Drum 1 to 4's notes on the drums' channel (Programmer's Reference Guide v3, p. 11). */
export const PROJECT_DRUM_NOTES = [60, 62, 64, 65] as const;

const SYNTHS_AT = 0x2e4;
const MIDI_AT = 0x1a27c;
const DRUMS_AT = 0xcd74;
export const NOTE_PATTERN = 0xca8;
export const DRUM_PATTERN = 0x6a8;
export const STEP_BYTES = 28;
export const NOTE_SETTINGS = 0x380;
export const DRUM_SETTINGS = 0x80;
/** Ticks a step at 480 a quarter, by the rate's number: 1/32T, 1/32, 1/16T, 1/16, 1/8T, 1/8, 1/4T, 1/4. */
export const STEP_TICKS = [40, 60, 80, 120, 160, 240, 320, 480] as const;
export const RATE_NAMES = ['1/32T', '1/32', '1/16T', '1/16', '1/8T', '1/8', '1/4T', '1/4'] as const;
export const PPQ = 480;

/** A note of a pattern: its step, key, velocity, and where it starts and how long it lasts in sixths of a step. */
export interface PatternNote {
  readonly step: number;
  readonly key: number;
  readonly velocity: number;
  readonly micro: number;
  readonly gate: number;
}

export interface Pattern {
  /** Its track, 0–7 in the device's order. */
  readonly track: number;
  /** Its number on the track, 0–7. */
  readonly index: number;
  readonly first: number;
  readonly last: number;
  /** Its rate's number, 0–7 (`STEP_TICKS`). */
  readonly rate: number;
  readonly notes: readonly PatternNote[];
}

/** The project's name, as it is kept inside the file. */
export function projectName(ncs: Uint8Array): string {
  return String.fromCharCode(...ncs.subarray(PROJECT_NAME_AT, PROJECT_NAME_AT + 32))
    .replace(/[^\x20-\x7e]/g, '')
    .trim();
}

/** Where a track’s pattern begins in the file. */
export const patternAt = (track: number, index: number): number =>
  track < 2 ? SYNTHS_AT + NOTE_PATTERN * (8 * track + index) : track < 4 ? MIDI_AT + NOTE_PATTERN * (8 * (track - 2) + index) : DRUMS_AT + DRUM_PATTERN * (8 * (track - 4) + index);

function notePattern(b: Uint8Array, track: number, index: number): Pattern {
  const o = patternAt(track, index);
  const notes: PatternNote[] = [];
  for (let s = 0; s < STEPS; s++) {
    const q = o + s * STEP_BYTES;
    for (let u = 0; u < 6; u++) {
      if (!((b[q]! >> u) & 1)) continue;
      const a = q + 4 + 4 * u;
      notes.push({ step: s, key: b[a]! & 127, gate: b[a + 1]! & 127, micro: b[a + 2]!, velocity: b[a + 3]! & 127 });
    }
  }
  const S = o + NOTE_SETTINGS;
  return { track, index, last: b[S]! & 31, first: b[S + 1]! & 31, rate: b[S + 2]! & 7, notes };
}

function drumPattern(b: Uint8Array, track: number, index: number): Pattern {
  const o = patternAt(track, index);
  const key = PROJECT_DRUM_NOTES[track - 4]!;
  const notes: PatternNote[] = [];
  for (let s = 0; s < STEPS; s++) {
    const velocity = b[o + s]! & 127;
    if (!velocity) continue;
    // each micro-step it strikes, the first where none is marked
    const mask = b[o + 96 + s]! & 63 || 1;
    for (let k = 0; k < 6; k++) if ((mask >> k) & 1) notes.push({ step: s, key, velocity, micro: k, gate: 1.5 });
  }
  const S = o + DRUM_SETTINGS;
  return { track, index, last: b[S]! & 31, first: b[S + 1]! & 31, rate: b[S + 2]! & 7, notes };
}

/** Every pattern of the project, 8 a track in the device's order; or why the file is not a project this reads. */
export function readPatterns(ncs: Uint8Array): readonly Pattern[] | { readonly problem: string } {
  if (ncs.length < DRUMS_AT + DRUM_PATTERN * 32 || ncs.length < MIDI_AT + NOTE_PATTERN * 16) return { problem: `${ncs.length} bytes: too short for a project` };
  const out: Pattern[] = [];
  for (let track = 0; track < 8; track++)
    for (let index = 0; index < PATTERNS_PER_TRACK; index++) out.push(track < 4 ? notePattern(ncs, track, index) : drumPattern(ncs, track, index));
  return out;
}

/** A pattern's name: `Synth 1 · 3`. */
export const patternLabel = (p: Pattern): string => `${PROJECT_TRACKS[p.track]!.label} · ${p.index + 1}`;

/**
 * A pattern as one loop of a MIDI file: its steps from first to last at its rate, each note on its track's default
 * channel at its micro-timing and gate; a note that rings past the loop's end stopped there; 120 BPM, 4/4.
 */
export function patternMidi(p: Pattern, name = patternLabel(p)): MidiToWrite {
  const a = Math.min(p.first, p.last);
  const z = Math.max(p.first, p.last);
  const step = STEP_TICKS[p.rate]!;
  const end = (z - a + 1) * step;
  const channel = PROJECT_TRACKS[p.track]!.channel - 1;
  const notes = p.notes
    .filter((n) => n.step >= a && n.step <= z)
    .map((n) => {
      const tick = (n.step - a) * step + Math.round((n.micro * step) / 6);
      const ticks = Math.max(1, Math.min(end - tick, Math.round((n.gate * step) / 6)));
      return { channel, key: n.key, velocity: Math.max(1, n.velocity), tick, ticks };
    });
  return { ppq: PPQ, name, meter: { numerator: 4, denominator: 4 }, notes, end };
}
