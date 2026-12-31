/**
 * What a clip of a song plays, as lines that come round by themselves (decision 223): a pattern's steps with their swing,
 * ratchets and chance, each of its Euclid lanes at its own length and rate, or a clip's notes as they are. As fifth's
 * sequencer plays them: yggi/microcell `lib/microcell_core/src/microcell/seq/sequencer.h`, `seq/euclid.h` and
 * `brain/set.h` (what a file leaves out) @ 62bdfbd, read there. Pure.
 */
import { SONG_STEP_TICKS } from './song';

/** What starts together: its keys, struck `times` over `lasts` ticks each `every` apart. */
export interface Hit {
  readonly at: number;
  readonly lasts: number;
  readonly keys: readonly number[];
  readonly velocity: number;
  /** How many times it is struck (a ratchet), and how far apart, in ticks. */
  readonly times?: number;
  readonly every?: number;
  /** One of its keys at random each time, not all of them. */
  readonly either?: boolean;
  /** How often it plays, 0 to 1; left out, always. */
  readonly chance?: number;
}
export interface SongLine {
  /** After how many ticks it comes round. */
  readonly length: number;
  readonly hits: readonly Hit[];
}
export interface ClipLines {
  readonly lines: readonly SongLine[];
  /** What of the clip no line says, in a few words each. */
  readonly left: readonly string[];
}
/** What of a track its clips play by: its swing in percent, 50 even, and what it adds to every step's chance, in percent. */
export interface TrackFeel {
  readonly drums: boolean;
  readonly swing: number;
  readonly bias: number;
}

/** A Euclid lane's step in ticks by its `rate` (RATE_TICKS). */
const LANE_TICKS = [48, 24, 16, 12, 8, 6, 4, 3] as const;
/** The drum each of a drum track's sixteen lanes plays (`gear/gm.h` DRUM_PAD_NOTES). */
const LANE_DRUMS = [48, 50, 51, 54, 56, 60, 64, 75, 36, 38, 39, 37, 42, 46, 45, 49] as const;
/** What the first hit of a lane's cycle has above the rest (EuclidGlobals::accent as it comes; no file says another). */
const LANE_ACCENT = 20;
const [CHORD, UP, DOWN, UP_DOWN] = [0, 1, 2, 3];

type Json = Readonly<Record<string, unknown>>;
const objects = (v: unknown): Json[] => (Array.isArray(v) ? v.filter((x): x is Json => typeof x === 'object' && x !== null) : []);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** A number of a file, whole and within what the firmware keeps it to; `other` where it names none. */
const num = (v: unknown, other: number, lo: number, hi: number) => (typeof v === 'number' ? clamp(Math.trunc(v), lo, hi) : other);
const chanceOf = (percent: number) => (percent < 100 ? { chance: Math.max(0, percent) / 100 } : {});

/** A track's steps: where swung, each odd one of a pair late, so a pattern of an odd length comes round in two. */
function stepLine(clip: Json, feel: TrackFeel, left: Set<string>): SongLine {
  const step = SONG_STEP_TICKS[num(clip.rate, 2, 0, 5)]!;
  const length = num(clip.length, 16, 1, 32);
  const late = Math.floor(((clamp(feel.swing, 50, 75) - 50) * step) / 50);
  const rounds = late && length % 2 ? 2 : 1;
  const hits: Hit[] = [];
  for (const s of objects(clip.steps)) {
    const i = num(s.i, -1, -1, 32);
    const notes = (Array.isArray(s.notes) ? s.notes : []).filter(Array.isArray).slice(0, 16);
    if (i < 0 || i >= length || s.on !== true || !notes.length) continue;
    const chance = num(s.prob, 100, 0, 100) + feel.bias;
    if (chance <= 0) continue;
    if (['cutoff', 'resonance', 'fx'].some((k) => typeof s[k] === 'number' && s[k] !== 255)) left.add('sound set step by step');
    const times = num(s.ratchet, 1, 1, 4);
    const tie = clamp(num(s.tie, 1, 1, 32), 1, length - i);
    const gate = num(s.gate, 75, 5, 100);
    const every = Math.max(1, Math.floor(step / times));
    const short = Math.max(1, Math.floor((every * gate) / 100));
    const lasts = times > 1 ? short : gate >= 100 ? tie * step + 1 : (tie - 1) * step + short;
    const by = new Map<number, number[]>();
    for (const [key, velocity] of notes as [unknown, unknown][]) {
      const v = clamp(Math.trunc((num(velocity, 100, 1, 127) * num(s.vel, 100, 1, 127)) / 100), 1, 127);
      by.set(v, [...(by.get(v) ?? []), clamp(num(key, 60, 0, 127) + num(s.pitch, 0, -24, 24), 0, 127)]);
    }
    // (a step's chance is one draw for all its notes: they stay one hit, at the loudest)
    const chords: [number, number[]][] = chance < 100 && by.size > 1 ? [[Math.max(...by.keys()), [...by.values()].flat()]] : [...by];
    for (let round = 0; round < rounds; round++) {
      const n = i + round * length;
      for (const [velocity, keys] of chords)
        hits.push({ at: n * step + (n % 2 ? late : 0), lasts, keys: [...new Set(keys)], velocity, ...(times > 1 ? { times, every } : {}), ...chanceOf(chance) });
    }
  }
  return { length: length * step * rounds, hits: hits.sort((a, b) => a.at - b.at) };
}

/** The steps a lane strikes: its pulses spread evenly from the first, turned, and those flipped by hand (euclidMask). */
function struck(steps: number, pulses: number, rotation: number, flips: number): boolean[] {
  const on = Array.from({ length: steps }, () => false);
  let bucket = steps - pulses;
  for (let i = 0; pulses > 0 && i < steps; i++) {
    bucket += pulses;
    if (bucket < steps) continue;
    bucket -= steps;
    on[(i + rotation) % steps] = true;
  }
  return on.map((x, i) => x !== !!((flips >>> i) & 1));
}

function laneLine(lane: Json, feel: TrackFeel, left: Set<string>): SongLine | undefined {
  const at = num(lane.i, -1, -1, 16);
  if (at < 0 || at >= (feel.drums ? 16 : 8) || lane.muted === true) return undefined;
  const steps = num(lane.steps, 16, 1, 32);
  const on = struck(steps, num(lane.pulses, 0, 0, steps), num(lane.rotation, 0, 0, steps - 1), typeof lane.flips === 'number' ? lane.flips : 0);
  const notes = feel.drums ? [LANE_DRUMS[at]!] : (Array.isArray(lane.notes) ? lane.notes : []).slice(0, 4).map((n) => num(n, 60, 0, 127));
  const places = on.flatMap((x, i) => (x ? [i] : []));
  const chance = num(lane.prob, 100, 0, 100);
  if (!notes.length || !places.length || !chance) return undefined;
  if (num(lane.mutate, 0, 0, 255)) left.add('Euclid lanes’ drift');
  const step = LANE_TICKS[num(lane.rate, 3, 0, 7)]!;
  const gate = num(lane.gate, 50, 5, 800);
  const times = feel.drums && gate > 100 ? clamp(Math.floor(gate / 100), 2, 4) : 1;
  const every = Math.max(1, Math.floor(step / times));
  const lasts = times > 1 ? Math.max(1, Math.floor(every / 2)) : Math.max(1, Math.floor((step * gate) / 100));
  // (an arpeggio goes on over the lane's rounds until both begin again together)
  const arp = feel.drums || notes.length < 2 ? CHORD : num(lane.arp, 0, 0, 4);
  const turn = arp === UP_DOWN ? 2 * (notes.length - 1) : notes.length;
  const order = arp === UP ? notes : arp === DOWN ? [...notes].reverse() : [...notes, ...notes.slice(1, -1).reverse()];
  const arpeggio = arp === UP || arp === DOWN || arp === UP_DOWN;
  let rounds = 1;
  while (arpeggio && (rounds * places.length) % turn) rounds++;
  const velocity = num(lane.vel, 100, 1, 127);
  const hits = Array.from({ length: rounds }, (_, r) =>
    places.map((i, k): Hit => ({
      at: (r * steps + i) * step,
      lasts,
      keys: arpeggio ? [order[(r * places.length + k) % turn]!] : notes,
      velocity: k ? velocity : Math.min(127, velocity + LANE_ACCENT),
      ...(times > 1 ? { times, every } : {}),
      ...(arp !== CHORD && !arpeggio ? { either: true } : {}),
      ...chanceOf(chance),
    })),
  ).flat();
  return { length: rounds * steps * step, hits };
}

/** A clip's file (`microcell-pattern` or `microcell-notes`) as the lines its track plays. */
export function clipLines(clip: unknown, feel: TrackFeel): ClipLines {
  const c = (typeof clip === 'object' && clip !== null ? clip : {}) as Json;
  const left = new Set<string>();
  const lines: SongLine[] = [];
  if (c.format === 'microcell-notes') {
    const chords = new Map<string, Hit>();
    for (const [at, lasts, key, velocity] of (c.notes ?? []) as [number, number, number, number][]) {
      const id = `${at} ${lasts} ${velocity}`;
      chords.set(id, { at, lasts, velocity, keys: [...(chords.get(id)?.keys ?? []), key] });
    }
    lines.push({ length: Number(c.length), hits: [...chords.values()] });
  } else {
    lines.push(stepLine(c, feel, left));
    for (const lane of objects(c.lanes)) lines.push(...[laneLine(lane, feel, left)].filter((l) => l !== undefined));
  }
  return { lines: lines.filter((l) => l.hits.length), left: [...left] };
}
