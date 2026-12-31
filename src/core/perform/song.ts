/**
 * A song a device plays by itself (the family's `song` contract, yggi/music-commons contracts/song, version 1): clips
 * put together as scenes, the scenes in an order, as a folder of files. What is wrong with one in words, and what its
 * conductor plays at each bar line. microcell's `brain/song.h` and `brain/conductor.h` keep the same rules. Pure.
 */

export const SONG_TICKS_PER_BEAT = 24;
/** A steps clip's step in ticks, by its pattern's `rate`. */
export const SONG_STEP_TICKS = [24, 12, 6, 3, 8, 4] as const;
/** The kinds of clip the contract names; a device's manifest may name fewer. */
export const CLIP_KINDS = ['steps', 'notes'] as const;
/** What being switched on again does to a clip's time, in cells' words. */
export const RESTARTS = ['restart', 'resume', 'free'] as const;
export type Restart = (typeof RESTARTS)[number];

export interface SongClip {
  readonly kind: string;
  readonly restart?: Restart;
}
export interface SongScene {
  readonly bars: number;
  /** The clip on each track; one left out is silent. */
  readonly play?: Readonly<Record<string, string>>;
  /** The controls that differ from the song's while it plays. */
  readonly set?: Readonly<Record<string, number>>;
}
export type SongEntry = string | readonly [scene: string, times: number];
export interface Song {
  readonly format: 'microcell-song';
  readonly version: 1;
  readonly name?: string;
  readonly beats?: number;
  /** How many times the order is played; left out, round and round. */
  readonly laps?: number;
  readonly controls?: Readonly<Record<string, number>>;
  readonly instruments?: Readonly<Record<string, string>>;
  /** The processors a track's notes pass first, in order (minor 1); null a link its controls say. */
  readonly processors?: Readonly<Record<string, readonly (string | null)[]>>;
  readonly clips?: Readonly<Record<string, SongClip>>;
  readonly scenes: Readonly<Record<string, SongScene>>;
  readonly order: readonly SongEntry[];
}
/** Any notes at any time, in ticks, in the order they start. */
export interface NotesClip {
  readonly format: 'microcell-notes';
  readonly version: 1;
  readonly name?: string;
  readonly length: number;
  readonly notes: readonly (readonly [at: number, lasts: number, key: number, velocity: number])[];
}

type Json = Readonly<Record<string, unknown>>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const objectOf = (v: unknown): Json => (isObject(v) ? v : {});
const within = (v: unknown, low: number, high: number): boolean => Number.isInteger(v) && (v as number) >= low && (v as number) <= high;
const NAMED = 'a name is a letter, then a-z, 0-9 and -, at most 24';
/** A clip's or a scene's name, which is a file's on any card. */
export const isSongName = (id: string): boolean => /^[a-z][a-z0-9-]{0,23}$/.test(id);

/** What is wrong with a song file, in the contract's order and words, for a device that plays these kinds; empty when it stands. */
export function songProblems(song: unknown, kinds: readonly string[] = CLIP_KINDS): string[] {
  if (!isObject(song) || song.format !== 'microcell-song') return ['not a song'];
  if (!within(song.version, 1, 1)) return [`a song of version ${song.version ?? 0}, read here to 1`];
  const out: string[] = [];
  const clips = objectOf(song.clips);
  const scenes = objectOf(song.scenes);
  const controls = objectOf(song.controls);
  if (song.beats !== undefined && !within(song.beats, 1, 16)) out.push('beats is 1 to 16');
  if (song.laps !== undefined && !within(song.laps, 1, 99)) out.push('laps is 1 to 99, or left out');
  for (const [id, value] of Object.entries(clips)) {
    const { kind = '', restart = 'restart' } = objectOf(value);
    if (!isSongName(id)) out.push(`clip ${id}: ${NAMED}`);
    if (!kinds.some((k) => k === kind)) out.push(`clip ${id}: no kind ${kind} here`);
    if (!RESTARTS.some((r) => r === restart)) out.push(`clip ${id}: restart is restart, resume or free`);
  }
  for (const [id, value] of Object.entries(scenes)) {
    const scene = objectOf(value);
    if (!isSongName(id)) out.push(`scene ${id}: ${NAMED}`);
    if (!within(scene.bars, 1, 128)) out.push(`scene ${id}: bars is 1 to 128`);
    for (const [track, clip] of Object.entries(objectOf(scene.play))) if (!Object.hasOwn(clips, String(clip))) out.push(`scene ${id}: no clip ${clip} for ${track}`);
    for (const control of Object.keys(objectOf(scene.set))) if (!Object.hasOwn(controls, control)) out.push(`scene ${id}: controls gives no ${control} to go back to`);
  }
  const order: readonly unknown[] = Array.isArray(song.order) ? song.order : [];
  if (!within(order.length, 1, 256)) out.push('order is 1 to 256 entries');
  order.forEach((entry, i) => {
    const [scene, times]: readonly unknown[] = Array.isArray(entry) ? entry : [entry, 1];
    if (!Object.hasOwn(scenes, String(scene))) out.push(`order ${i + 1}: no scene ${scene}`);
    if (!within(times, 1, 99)) out.push(`order ${i + 1}: a scene is played 1 to 99 times`);
  });
  return out;
}

/** What is wrong with a notes clip, likewise. */
export function notesProblems(clip: unknown): string[] {
  if (!isObject(clip) || clip.format !== 'microcell-notes') return ['not a notes clip'];
  if (!within(clip.version, 1, 1)) return [`a notes clip of version ${clip.version ?? 0}, read here to 1`];
  const out: string[] = [];
  const length = Number(clip.length);
  if (!within(clip.length, 1, 12288)) out.push('length is 1 to 12288 ticks');
  let before = 0;
  (Array.isArray(clip.notes) ? clip.notes : []).forEach((note: unknown, i) => {
    const [at, lasts, key, velocity]: readonly unknown[] = Array.isArray(note) ? note : [];
    const who = `note ${i + 1}`;
    if (typeof at !== 'number' || !(at >= 0 && at < length)) out.push(`${who}: it starts outside the clip`);
    else if (at < before) out.push(`${who}: it starts before the one before it`);
    else before = at;
    if (typeof lasts !== 'number' || !(lasts > 0)) out.push(`${who}: it lasts no time`);
    if (!within(key, 0, 127) || !within(velocity, 1, 127)) out.push(`${who}: a key is 0 to 127, a velocity 1 to 127`);
  });
  return out;
}

/** What a bar line of a song is. */
export interface SongBar {
  /** Of the order, from 0; `time` which of its times. */
  readonly entry: number;
  readonly time: number;
  /** Whether a scene starts here, the same again too. */
  readonly starts: boolean;
  /** Each track's clip and how far it is from its top, in ticks, not yet brought round at its length. */
  readonly plays: Readonly<Record<string, readonly [clip: string, at: number]>>;
  /** The controls to set here. */
  readonly set: Readonly<Record<string, number>>;
}
interface Place {
  readonly entry: number;
  readonly time: number;
  readonly lap: number;
}

/** A song that stands, played a bar line at a time: the first `bar()` is its tick 0, and null where it is over. */
export class Conductor {
  readonly #song: Song;
  readonly #order: readonly (readonly [string, number])[];
  readonly #barTicks: number;
  #place: Place = { entry: 0, time: 0, lap: 1 };
  #bars = 0;
  #tick = -1;
  #over = false;
  #go: number | null = null;
  #held = false;
  #ready = true;
  /** The controls as the scene playing has them. */
  #values: Readonly<Record<string, number>>;
  /** By track and clip: how far from its top, and how long it has played. */
  readonly #at = new Map<string, number>();
  readonly #played = new Map<string, number>();

  constructor(song: Song) {
    this.#song = song;
    this.#order = song.order.map((e) => (typeof e === 'string' ? [e, 1] : e));
    this.#barTicks = (song.beats ?? 4) * SONG_TICKS_PER_BEAT;
    this.#values = { ...song.controls };
  }

  /** To an entry of the order at the next bar line; the order goes on from there. */
  go(entry: number): void {
    if (entry in this.#order) this.#go = entry;
  }
  /** The scene playing comes round until it is let go on. */
  hold(on: boolean): void {
    this.#held = on;
  }
  /** Whether the scene `next()` names is made ready: until it is, the one playing goes on by the bar. */
  ready(on: boolean): void {
    this.#ready = on;
  }

  /** The entry that starts next as things stand, null where the song ends. */
  next(): number | null {
    return this.#next()?.entry ?? null;
  }

  bar(): SongBar | null {
    if (this.#over) return null;
    if (this.#tick < 0) {
      this.#tick = 0;
      return this.#start();
    }
    this.#tick += this.#barTicks;
    this.#bars++;
    for (const key of this.#keys()) {
      this.#at.set(key, this.#at.get(key)! + this.#barTicks);
      this.#played.set(key, (this.#played.get(key) ?? 0) + this.#barTicks);
    }
    if (this.#go === null && this.#bars < this.#scene().bars) return this.#line(false, {});
    const next = this.#next();
    if (!next) {
      this.#over = true;
      return null;
    }
    if (!this.#ready && this.#order[next.entry]![0] !== this.#order[this.#place.entry]![0]) return this.#line(false, {});
    this.#place = next;
    this.#go = null;
    return this.#start();
  }

  #next(): Place | null {
    const { entry, time, lap } = this.#place;
    if (this.#go !== null) return { entry: this.#go, time: 0, lap };
    if (this.#held) return this.#place;
    if (time + 1 < this.#order[entry]![1]) return { entry, time: time + 1, lap };
    if (entry + 1 < this.#order.length) return { entry: entry + 1, time: 0, lap };
    return this.#song.laps && lap >= this.#song.laps ? null : { entry: 0, time: 0, lap: lap + 1 };
  }

  #scene(): SongScene {
    return this.#song.scenes[this.#order[this.#place.entry]![0]]!;
  }
  #keys(): string[] {
    return Object.entries(this.#scene().play ?? {}).map(([track, clip]) => `${track} ${clip}`);
  }

  #start(): SongBar {
    this.#bars = 0;
    const scene = this.#scene();
    for (const [track, clip] of Object.entries(scene.play ?? {})) {
      const key = `${track} ${clip}`;
      const at = { restart: 0, resume: this.#played.get(key) ?? 0, free: this.#tick };
      this.#at.set(key, at[this.#song.clips![clip]!.restart ?? 'restart']);
    }
    const values: Record<string, number> = { ...this.#song.controls, ...scene.set };
    const set = Object.fromEntries(Object.entries(values).filter(([id, v]) => this.#values[id] !== v));
    this.#values = values;
    return this.#line(true, set);
  }

  #line(starts: boolean, set: Readonly<Record<string, number>>): SongBar {
    const plays = Object.fromEntries(Object.entries(this.#scene().play ?? {}).map(([track, clip]) => [track, [clip, this.#at.get(`${track} ${clip}`)!] as const]));
    return { entry: this.#place.entry, time: this.#place.time, starts, plays, set };
  }
}
