/**
 * Lifted from Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982 (MIT): its `patMerge` and `patEmpty`, ported and
 * typed. The scenes' layout is namirsab/circuit-tracks-tools `docs/ncs-format.md` @ f064cee (MIT), its used flag found
 * 32 bytes into each scene, not before it, on that repository's example projects (read 2027-01-01; `project-edit.test.ts`).
 *
 * A Circuit Tracks project's parts taken and put (decision 225): a pattern as its block of bytes, put in a project in the
 * place of another; a scene with the patterns it chains, put where the project has room for them, never over one it uses;
 * a pattern, a scene or the song of its scenes as MIDI, and a score's notes as patterns. Each put gives a project's bytes
 * anew: nothing is changed in place. Not yet run on the owner's device (cell-universe#60).
 *
 * - **A pattern put** brings its steps, its automation, its steps' first and last, its rate and its order. The
 *   destination keeps bytes 4 to 6 and 8 to 39 of its settings: the firmware's own numbers, and where Circuit Hacks keeps
 *   what belongs to the project.
 * - **A scene** is 40 bytes from `0x40`, 16 of them: for each track in the device's order its chain's first and last
 *   pattern and two bytes of 0, then whether it is used, then 7 bytes. The song, the chain of scenes, is at `0x2C0`.
 */
import type { MidiFile, MidiToWrite } from '../midi/smf';
import {
  DRUM_PATTERN,
  DRUM_SETTINGS,
  NOTE_PATTERN,
  NOTE_SETTINGS,
  patternAt,
  patternLabel,
  patternMidi,
  PATTERNS_PER_TRACK,
  PPQ,
  PROJECT_DRUM_NOTES,
  PROJECT_TEMPO_AT,
  PROJECT_TRACKS,
  readPatterns,
  STEP_BYTES,
  STEP_TICKS,
  STEPS,
  type Pattern,
} from './project';

const SCENES_AT = 0x40;
const SCENE = 40;
export const PROJECT_SCENES = 16;
const SONG_AT = 0x2c0;
/** The notes a step of a synth's or a MIDI track's pattern holds. */
const PER_STEP = 6;
/** The longest gate, 16 steps in sixths (namirsab's notes, confirmed there on hardware). */
const LONGEST = 96;

const isDrum = (track: number) => track >= 4;
const sizeOf = (track: number) => (isDrum(track) ? DRUM_PATTERN : NOTE_PATTERN);
const settingsOf = (track: number) => (isDrum(track) ? DRUM_SETTINGS : NOTE_SETTINGS);
/** Whether a byte of a pattern's settings stays with the project it is put in. */
const stays = (i: number) => (i >= 4 && i < 7) || (i >= 8 && i < 40);

/** A pattern's bytes, as its project holds them. */
export const patternBlock = (ncs: Uint8Array, track: number, index: number): Uint8Array => ncs.slice(patternAt(track, index), patternAt(track, index) + sizeOf(track));

/** A pattern with nothing in it, as the device makes one: 16 steps of 1/16. */
export function emptyPattern(track: number): Uint8Array {
  const b = new Uint8Array(sizeOf(track));
  const S = settingsOf(track);
  if (isDrum(track)) b.fill(7, 32, 64).fill(0xff, 64, 96);
  else
    for (let s = 0; s < STEPS; s++) {
      b[s * STEP_BYTES + 1] = 7;
      for (let u = 0; u < PER_STEP; u++) b[s * STEP_BYTES + 7 + 4 * u] = 0x60;
    }
  b[S] = 15;
  b[S + 2] = 3;
  return b.fill(0xff, S + 40);
}

/** Whether two patterns of a track are one, but for what stays with a project. */
function samePattern(track: number, a: Uint8Array, b: Uint8Array): boolean {
  const S = settingsOf(track);
  return a.length === b.length && a.every((x, i) => x === b[i] || stays(i - S));
}

/** A project with a pattern's block in the place of another of a track of its kind: notes for notes, a drum for a drum. */
export function putPattern(ncs: Uint8Array, track: number, index: number, block: Uint8Array): Uint8Array {
  if (block.length !== sizeOf(track)) throw new Error(`${PROJECT_TRACKS[track]!.label} takes another kind of pattern`);
  const out = ncs.slice();
  const at = patternAt(track, index);
  const S = settingsOf(track);
  block.forEach((x, i) => {
    if (!stays(i - S)) out[at + i] = x;
  });
  return out;
}

/** A scene: whether it is used, and each track's chain of patterns, first to last, in the device's order. */
export interface Scene {
  readonly index: number;
  readonly used: boolean;
  readonly chains: readonly { readonly first: number; readonly last: number }[];
}

/** The project's 16 scenes. */
export function readScenes(ncs: Uint8Array): readonly Scene[] {
  return Array.from({ length: PROJECT_SCENES }, (_, index) => {
    const at = SCENES_AT + SCENE * index;
    const chains = PROJECT_TRACKS.map((_, t) => {
      const [a, z] = [ncs[at + 4 * t]! & 7, ncs[at + 4 * t + 1]! & 7];
      return { first: Math.min(a, z), last: Math.max(a, z) };
    });
    return { index, used: ncs[at + 32] === 1, chains };
  });
}

/** The scenes its song plays, first to last. */
export const songOf = (ncs: Uint8Array): { readonly first: number; readonly last: number } => {
  const [a, z] = [ncs[SONG_AT]! & 15, ncs[SONG_AT + 1]! & 15];
  return { first: Math.min(a, z), last: Math.max(a, z) };
};

/** A scene put in a project, and where its patterns went: each track's first, and whether it had them already. */
export interface ScenePut {
  readonly ncs: Uint8Array;
  readonly chains: readonly { readonly track: number; readonly first: number; readonly last: number; readonly there: boolean }[];
}

/**
 * A project with another's scene in the place of its scene `to`, the patterns it chains with it. Each track's are used
 * where the project has the very same in a row; else they go where it has as many in a row with nothing in them, at their
 * own numbers where it can be. A pattern with something in it is never written over: a track with no room says so.
 */
export function putScene(ncs: Uint8Array, to: number, from: Uint8Array, scene: number): ScenePut | { readonly problem: string } {
  const source = readScenes(from)[scene];
  if (!source) return { problem: `there is no scene ${scene + 1}` };
  // a pattern a scene of the project plays is its own, with notes or without
  const played = (track: number, i: number) => readScenes(ncs).some((s) => s.used && s.index !== to && i >= s.chains[track]!.first && i <= s.chains[track]!.last);
  let out: Uint8Array = ncs.slice();
  const chains: ScenePut['chains'][number][] = [];
  for (const [track, { first, last }] of source.chains.entries()) {
    const blocks = Array.from({ length: last - first + 1 }, (_, i) => patternBlock(from, track, first + i));
    const starts = [first, ...Array.from({ length: PATTERNS_PER_TRACK }, (_, i) => i).filter((i) => i !== first)].filter((i) => i + blocks.length <= PATTERNS_PER_TRACK);
    const empty = emptyPattern(track);
    const has = starts.find((at) => blocks.every((b, i) => samePattern(track, b, patternBlock(ncs, track, at + i))));
    const room = has ?? starts.find((at) => blocks.every((_, i) => !played(track, at + i) && samePattern(track, empty, patternBlock(ncs, track, at + i))));
    if (room === undefined)
      return { problem: `${PROJECT_TRACKS[track]!.label} has no ${blocks.length === 1 ? 'empty pattern' : `${blocks.length} empty patterns in a row`} left for it` };
    if (has === undefined) blocks.forEach((b, i) => (out = putPattern(out, track, room + i, b)));
    chains.push({ track, first: room, last: room + blocks.length - 1, there: has !== undefined });
  }
  const at = SCENES_AT + SCENE * to;
  // (the bytes after its chains are the scene's own: 1.2 keeps mutes with a scene, where is not known here)
  out.set(from.subarray(SCENES_AT + SCENE * scene, SCENES_AT + SCENE * (scene + 1)), at);
  for (const c of chains) out.set([c.first, c.last], at + 4 * c.track);
  out[at + 32] = 1;
  return { ncs: out, chains };
}

/** Its tempo, in beats a minute. */
export const projectTempo = (ncs: Uint8Array): number => ncs[PROJECT_TEMPO_AT]! || 120;
const microsOf = (ncs: Uint8Array) => Math.round(6e7 / projectTempo(ncs));

/** A pattern of a project as one loop, at the project's tempo. */
export const patternLoop = (ncs: Uint8Array, p: Pattern, name?: string): MidiToWrite => ({ ...patternMidi(p, name), micros: microsOf(ncs) });

/** A scene's notes: every track's chain from its start, again and again until the longest has been played once. */
function sceneNotes(all: readonly Pattern[], scene: Scene): { readonly notes: MidiToWrite['notes']; readonly end: number } {
  const tracks = scene.chains.map(({ first, last }, track) => {
    let end = 0;
    const notes: MidiToWrite['notes'][number][] = [];
    for (let i = first; i <= last; i++) {
      const m = patternMidi(all[track * PATTERNS_PER_TRACK + i]!);
      notes.push(...m.notes.map((n) => ({ ...n, tick: n.tick + end })));
      end += m.end!;
    }
    return { notes, end };
  });
  // a track with no note in it says nothing of how long the scene is, unless none has any
  const end = Math.max(...(tracks.some((t) => t.notes.length) ? tracks.filter((t) => t.notes.length) : tracks).map((t) => t.end));
  const notes = tracks.flatMap((t) => {
    const out: MidiToWrite['notes'][number][] = [];
    for (let at = 0; t.notes.length && at < end; at += t.end)
      for (const n of t.notes) if (at + n.tick < end) out.push({ ...n, tick: at + n.tick, ticks: Math.min(n.ticks, end - at - n.tick) });
    return out;
  });
  return { notes: notes.sort((a, b) => a.tick - b.tick), end };
}

/** Scenes one after another as one MIDI file, each track on its default channel, its tempo the project's. */
export function scenesMidi(ncs: Uint8Array, scenes: readonly Scene[], name: string): MidiToWrite | { readonly problem: string } {
  const all = readPatterns(ncs);
  if ('problem' in all) return all;
  let end = 0;
  const notes: MidiToWrite['notes'][number][] = [];
  for (const s of scenes) {
    const one = sceneNotes(all, s);
    notes.push(...one.notes.map((n) => ({ ...n, tick: n.tick + end })));
    end += one.end;
  }
  return { ppq: PPQ, name, micros: microsOf(ncs), meter: { numerator: 4, denominator: 4 }, notes, end };
}

/** A score's notes as patterns of a track in a row, each of up to 32 steps, and how many notes they have no place for. */
export interface PatternsMade {
  readonly blocks: readonly Uint8Array[];
  readonly notes: number;
  readonly left: readonly string[];
}

const counted = (n: number, what: string) => `${n} note${n === 1 ? '' : 's'} ${what}`;

/** The notes of a score a track takes: those on its channel where the score plays several, a drum's own key where one is there. */
function notesFor(track: number, notes: MidiFile['notes']): MidiFile['notes'] {
  const own = notes.filter((n) => n.channel === PROJECT_TRACKS[track]!.channel - 1);
  const mine = own.length ? own : notes;
  if (!isDrum(track)) return mine;
  const hit = mine.filter((n) => n.key === PROJECT_DRUM_NOTES[track - 4]);
  return hit.length ? hit : mine;
}

/**
 * A score as patterns of a track (decision 225): its steps sixteenths unless another rate is named, each note's start and
 * length on the sixths of a step a pattern counts in, two bars of sixteenths to a pattern and `room` of them at most.
 */
export function patternsOf(file: Pick<MidiFile, 'ppq' | 'notes' | 'end'>, track: number, room: number = PATTERNS_PER_TRACK, rate = 3): PatternsMade | { readonly problem: string } {
  const sixth = ((STEP_TICKS[rate]! / PPQ) * file.ppq) / 6;
  const taken = notesFor(track, file.notes).map((n) => ({ ...n, at: Math.round(n.tick / sixth), gate: Math.round(n.ticks / sixth) }));
  if (!taken.length) return { problem: 'it has no notes' };
  const length = Math.max(1, Math.round(file.end / sixth / 6), ...taken.map((n) => Math.floor(n.at / 6) + 1));
  const count = Math.min(room, Math.ceil(length / STEPS));
  const blocks = Array.from({ length: count }, (_, i) => {
    const b = emptyPattern(track);
    b[settingsOf(track)] = Math.min(STEPS, length - STEPS * i) - 1;
    b[settingsOf(track) + 2] = rate;
    return b;
  });
  let beyond = 0;
  let crowded = 0;
  let cut = 0;
  let notes = 0;
  for (const n of [...taken].sort((a, b) => a.at - b.at || a.key - b.key)) {
    const step = Math.floor(n.at / 6);
    const b = blocks[Math.floor(step / STEPS)];
    if (!b) {
      beyond++;
      continue;
    }
    const s = step % STEPS;
    if (isDrum(track)) {
      b[s] = Math.max(b[s]!, n.velocity, 1);
      b[96 + s]! |= 1 << (n.at % 6);
      notes++;
      continue;
    }
    const at = s * STEP_BYTES;
    const held = Array.from({ length: PER_STEP }, (_, u) => u).filter((u) => (b[at]! >> u) & 1);
    if (held.length >= PER_STEP || held.some((u) => b[at + 4 + 4 * u] === n.key)) {
      crowded++;
      continue;
    }
    if (n.gate > LONGEST) cut++;
    b.set([n.key, Math.max(1, Math.min(LONGEST, n.gate)), n.at % 6, Math.max(1, n.velocity)], at + 4 + 4 * held.length);
    b[at]! |= 1 << held.length;
    notes++;
  }
  const left = [
    ...(beyond ? [counted(beyond, `past its ${count * STEPS} steps`)] : []),
    ...(crowded ? [counted(crowded, `more than a step holds`)] : []),
    ...(cut ? [counted(cut, 'cut to 16 steps')] : []),
  ];
  return { blocks, notes, left };
}

/** A pattern and its place in words, as its track names it: `Synth 1 · 3`. */
export const placeLabel = (track: number, index: number): string => patternLabel({ track, index, first: 0, last: 0, rate: 0, notes: [] });
