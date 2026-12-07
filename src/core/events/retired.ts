/**
 * The built-in event engines as they ran before they retired (decision 065): kept only so a test can hold their cells
 * translations (`processors.ts`) to what they played, note for note. Nothing in the app runs these. Pure.
 */
import type { MidiFile, MidiNote } from '../midi/smf';
import type { YamlValue } from '../format/yaml';

/** A retired engine: what it did to notes, given its parameters' values. */
export interface RetiredEngine {
  readonly id: string;
  readonly run: (file: MidiFile, values: Readonly<Record<string, YamlValue>>) => MidiNote[];
}

/** The notes one step of a rate apart: `1/16` a sixteenth, `1/8t` an eighth triplet, in ticks of `ppq`. */
export function stepTicks(rate: string, ppq: number): number | undefined {
  const m = /^1\/(\d+)(t?)$/.exec(rate.trim());
  if (!m || !Number(m[1])) return undefined;
  return ((ppq * 4) / Number(m[1])) * (m[2] ? 2 / 3 : 1);
}

/** The notes sounding at a tick, by key, one each. */
function heldAt(notes: readonly MidiNote[], tick: number): MidiNote[] {
  const byKey = new Map<number, MidiNote>();
  for (const n of notes) if (n.tick <= tick && tick < n.tick + n.ticks && !byKey.has(n.key)) byKey.set(n.key, n);
  return [...byKey.values()].sort((a, b) => a.key - b.key);
}

/** A seeded order (xorshift32): the same seed, the same order. */
function random(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

const text = (v: YamlValue | undefined, d: string): string => (typeof v === 'string' ? v : d);
const num = (v: YamlValue | undefined, d: number, min: number, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d);
const clampKey = (k: number) => Math.max(0, Math.min(127, k));

/** The ticks of a file's grid at a rate, from 0 to its last note's end. */
function grid(file: MidiFile, step: number): number[] {
  const end = file.notes.reduce((m, n) => Math.max(m, n.tick + n.ticks), 0);
  const out: number[] = [];
  for (let i = 0; i * step < end; i++) out.push(Math.round(i * step));
  return out;
}

/** The arpeggiator: the notes held at each step played one at a time, in an order, over octaves. */
export const RETIRED_ARPEGGIATOR: RetiredEngine = {
  id: 'arpeggiator',
  run(file, v) {
    const step = stepTicks(text(v.rate, '1/16'), file.ppq) ?? file.ppq / 4;
    const mode = text(v.mode, 'up');
    const octaves = Math.round(num(v.octaves, 1, 1, 4));
    const gate = num(v.gate, 0.5, 0.05, 1);
    const velocity = Math.round(num(v.velocity, 0, 0, 127));
    const next = random(Math.round(num(v.seed, 1, 1, 65535)));
    const out: MidiNote[] = [];
    let chord = '';
    let order: MidiNote[] = [];
    let i = 0;
    for (const tick of grid(file, step)) {
      const held = heldAt(file.notes, tick);
      if (!held.length) {
        chord = '';
        continue;
      }
      const id = held.map((n) => n.key).join(',');
      if (id !== chord) {
        chord = id;
        i = 0;
        const played = [...held].sort((a, b) => a.tick - b.tick || a.key - b.key);
        const base = mode === 'played' ? played : held;
        const up = Array.from({ length: octaves }, (_, o) => base.map((n) => ({ ...n, key: n.key + 12 * o }))).flat();
        order = mode === 'down' ? [...up].reverse() : mode === 'updown' ? [...up, ...up.slice(1, -1).reverse()] : up;
      }
      const n = mode === 'random' ? order[Math.floor(next() * order.length)]! : order[i % order.length]!;
      i++;
      if (n.key > 127) continue;
      out.push({ track: 0, channel: n.channel, key: n.key, velocity: velocity || n.velocity, tick, ticks: Math.max(1, Math.round(step * gate)) });
    }
    return out;
  },
};

/** The transposing step sequencer: a pattern of steps, each a number of semitones over the lowest note held, or a rest. */
export const RETIRED_STEP_SEQUENCER: RetiredEngine = {
  id: 'step-sequencer',
  run(file, v) {
    const step = stepTicks(text(v.rate, '1/16'), file.ppq) ?? file.ppq / 4;
    const steps = Array.isArray(v.steps) ? v.steps.map((s) => (typeof s === 'number' ? s : null)) : [0];
    const accents = new Set(Array.isArray(v.accents) ? v.accents.filter((a): a is number => typeof a === 'number') : []);
    const octave = Math.round(num(v.octave, 0, -4, 4));
    const gate = num(v.gate, 0.5, 0.05, 1);
    const velocity = Math.round(num(v.velocity, 90, 1, 127));
    const latch = v.latch === true;
    const out: MidiNote[] = [];
    let last: MidiNote | undefined;
    grid(file, step).forEach((tick, k) => {
      const held = heldAt(file.notes, tick)[0] ?? (latch ? last : undefined);
      if (!held || !steps.length) return;
      last = held;
      const s = steps[k % steps.length];
      if (s === null || s === undefined) return;
      const key = held.key + s + 12 * octave;
      if (key !== clampKey(key)) return;
      const accent = accents.has((k % steps.length) + 1);
      out.push({ track: 0, channel: held.channel, key, velocity: accent ? 127 : velocity, tick, ticks: Math.max(1, Math.round(step * gate)) });
    });
    return out;
  },
};

/** A MIDI file run through a retired engine: the same clock, tempo and meter, its notes the engine's. */
export function runRetired(file: MidiFile, engine: RetiredEngine, values: Readonly<Record<string, YamlValue>>): MidiFile {
  const notes = engine.run(file, values).sort((a, b) => a.tick - b.tick || a.key - b.key);
  const end = Math.max(file.end, ...notes.map((n) => n.tick + n.ticks));
  return { ...file, format: 0, tracks: [{ name: engine.id, notes: notes.length }], notes, end };
}
