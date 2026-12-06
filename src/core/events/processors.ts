/**
 * Event processors of cell-universe's own (decision 048): an arpeggiator and a transposing step sequencer, each an engine
 * a processor page names (`engine: arpeggiator`, `stream: events`) with its parameters in the page's `parameters` map.
 * Each takes a MIDI file's notes and gives notes on the same clock, so a score run through one plays, draws and saves
 * as any score does. Each engine's parameters are declared as data (a name, a default, what it may be), the schema a
 * control surface is drawn from. Pure, and the same notes in always give the same notes out (a random order is seeded).
 */
import type { MidiFile, MidiNote } from '../midi/smf';
import type { YamlValue } from '../format/yaml';

/** A parameter of an event engine: its name, its default, and what it may be (choices, or a range of numbers). */
export interface EventParameter {
  readonly name: string;
  readonly label: string;
  readonly about: string;
  readonly default: YamlValue;
  readonly choices?: readonly string[];
  readonly min?: number;
  readonly max?: number;
}

/** An event engine: its name (a processor page's `engine`), its parameters, and what it does to notes. */
export interface EventEngine {
  readonly id: string;
  readonly label: string;
  readonly about: string;
  readonly parameters: readonly EventParameter[];
  readonly run: (file: MidiFile, values: Readonly<Record<string, YamlValue>>) => MidiNote[];
}

/** The notes one step of a rate apart: `1/16` a sixteenth, `1/8t` an eighth triplet, in ticks of `ppq`. */
export function stepTicks(rate: string, ppq: number): number | undefined {
  const m = /^1\/(\d+)(t?)$/.exec(rate.trim());
  if (!m || !Number(m[1])) return undefined;
  return ((ppq * 4) / Number(m[1])) * (m[2] ? 2 / 3 : 1);
}

const RATES = ['1/4', '1/8', '1/8t', '1/16', '1/16t', '1/32'];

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
export const ARPEGGIATOR: EventEngine = {
  id: 'arpeggiator',
  label: 'Arpeggiator',
  about: 'The notes held at each step played one at a time, in an order, over octaves; a new chord starts the order again.',
  parameters: [
    { name: 'mode', label: 'Order', about: 'up, down, up and down, as played, or a seeded random order', default: 'up', choices: ['up', 'down', 'updown', 'played', 'random'] },
    { name: 'rate', label: 'Rate', about: 'a step’s length: 1/16 a sixteenth, 1/8t an eighth triplet', default: '1/16', choices: RATES },
    { name: 'octaves', label: 'Octaves', about: 'how many octaves up the held notes are played over', default: 1, min: 1, max: 4 },
    { name: 'gate', label: 'Gate', about: 'a note’s length, as a part of its step', default: 0.5, min: 0.05, max: 1 },
    { name: 'velocity', label: 'Velocity', about: 'each note’s; 0 keeps the held note’s own', default: 0, min: 0, max: 127 },
    { name: 'seed', label: 'Seed', about: 'the random order’s seed', default: 1, min: 1, max: 65535 },
  ],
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
export const STEP_SEQUENCER: EventEngine = {
  id: 'step-sequencer',
  label: 'Step sequencer',
  about: 'A pattern of steps played over and over, each a number of semitones over the lowest note held then, or a rest (null); what is played transposes it.',
  parameters: [
    { name: 'steps', label: 'Steps', about: 'semitones over the note held, a step each; null a rest', default: [0, 12, 0, 7] },
    { name: 'rate', label: 'Rate', about: 'a step’s length', default: '1/16', choices: RATES },
    { name: 'octave', label: 'Octave', about: 'octaves up or down from the note held', default: 0, min: -4, max: 4 },
    { name: 'gate', label: 'Gate', about: 'a note’s length, as a part of its step', default: 0.5, min: 0.05, max: 1 },
    { name: 'accents', label: 'Accents', about: 'the steps (from 1) played louder', default: [] },
    { name: 'velocity', label: 'Velocity', about: 'each note’s; an accent’s is 127', default: 90, min: 1, max: 127 },
    { name: 'latch', label: 'Latch', about: 'whether it plays on, transposed by the last note held, where nothing is', default: false },
  ],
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

/** Every event engine, by id. */
export const EVENT_ENGINES: readonly EventEngine[] = [ARPEGGIATOR, STEP_SEQUENCER];
export const eventEngineOf = (id: string | undefined): EventEngine | undefined => EVENT_ENGINES.find((e) => e.id === id);

/** A processor page's parameters: its `parameters` map over its engine's defaults. */
export function parametersOf(engine: EventEngine, meta: Readonly<Record<string, YamlValue>>): Record<string, YamlValue> {
  const given = meta.parameters;
  const map = given && typeof given === 'object' && !Array.isArray(given) ? (given as Readonly<Record<string, YamlValue>>) : {};
  return Object.fromEntries(engine.parameters.map((p) => [p.name, map[p.name] ?? p.default]));
}

/** A MIDI file run through an event engine: the same clock, tempo and meter, its notes the engine's. */
export function processEvents(file: MidiFile, engine: EventEngine, values: Readonly<Record<string, YamlValue>>): MidiFile {
  const notes = engine.run(file, values).sort((a, b) => a.tick - b.tick || a.key - b.key);
  const end = Math.max(file.end, ...notes.map((n) => n.tick + n.ticks));
  return { ...file, format: 0, tracks: [{ name: engine.label, notes: notes.length }], notes, end };
}
