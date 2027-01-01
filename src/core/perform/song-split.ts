/**
 * A play split into a song a device plays by itself (decision 222): each part a track, its notes as they are heard cut at
 * the piece's sections into scenes, what comes round within a scene kept once, and what is the same in two scenes one clip.
 * A clip that fits the device's steps exactly is steps, which can be edited there; any other is its notes. A score that
 * names no sections is cut where its bars repeat, if they do. `songNotes` says a song's notes again, by its conductor. Pure.
 */
import { Conductor, isSongName, SONG_STEP_TICKS, SONG_TICKS_PER_BEAT, songProblems, type NotesClip, type Song, type SongEntry, type SongScene } from './song';

export interface SplitNote {
  /** When it starts and how long it lasts, in quarter notes. */
  readonly at: number;
  readonly length: number;
  readonly key: number;
  readonly velocity: number;
}
export interface SplitPart {
  readonly name: string;
  readonly drums: boolean;
  /** Its track's controls, by their ids without the track (`route`, `volume`). */
  readonly controls: Readonly<Record<string, number>>;
  /** The instrument the song brings for it. */
  readonly instrument?: string;
  /** The processors the device passes its notes through first, by their names in the song, as `Song.processors`. */
  readonly processors?: readonly (string | null)[];
  readonly notes: readonly SplitNote[];
}
export interface SplitPlay {
  readonly title: string;
  /** Quarter notes in a bar, and in the whole of it. */
  readonly bar: number;
  readonly length: number;
  readonly loops: boolean;
  /** Its tempos in quarter notes a minute, the first from the start. */
  readonly tempos: readonly { readonly at: number; readonly bpm: number }[];
  /** Its sections, where it names any: each where it starts, in quarter notes. */
  readonly sections?: readonly { readonly at: number; readonly label: string }[];
  readonly parts: readonly SplitPart[];
}

/** A step of a pattern as microcell writes it (yggi/microcell `brain/pattern.h`). */
interface PatternStep {
  readonly i: number;
  readonly on: true;
  readonly notes: readonly (readonly [key: number, velocity: number])[];
  readonly gate: number;
  readonly tie?: number;
}
export interface StepsClip {
  readonly format: 'microcell-pattern';
  readonly version: 1;
  readonly name: string;
  readonly drums: boolean;
  readonly length: number;
  readonly rate: number;
  readonly steps: readonly PatternStep[];
}
export type SplitClip = StepsClip | NotesClip;
export interface SplitSong {
  readonly song: Song;
  readonly clips: Readonly<Record<string, SplitClip>>;
  /** What of the play is not in it, each in a few words. */
  readonly left: readonly string[];
}

const STEPS_MOST = 32;
const STEP_NOTES = 4;
const NOTES_LONGEST = 12288;
const BARS_MOST = 128;
const [SLOWEST, FASTEST] = [40, 240];
/** The rates a clip is tried at, sixteenths first: the ones a step is most often edited at. */
const RATES = [2, 1, 0, 4, 5, 3] as const;
/** The blocks, in bars, a score of no sections is tried in; kept where they save a quarter of its notes, the smaller of two that save the same. */
const BLOCKS = [16, 8, 4] as const;
const WORTH = 0.75;
/** How far a note may go on past a scene's end unsaid, in ticks: a legato, not a held note. */
const OVER = 3;

type Tick = readonly [at: number, lasts: number, key: number, velocity: number];
const round2 = (x: number) => Math.round(x * 100) / 100;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** A name a clip or a scene may have, from words. */
function named(words: string, other: string): string {
  const s = words
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 19)
    .replace(/-+$/, '');
  return isSongName(s) ? s : isSongName(`${other}-${s}`) ? `${other}-${s}` : other;
}
/** The first of `name`, `name-2`, … not taken. */
function free(name: string, taken: { has(name: string): boolean }): string {
  for (let i = 1; ; i++) {
    const n = i === 1 ? name : `${name}-${i}`;
    if (!taken.has(n)) return n;
  }
}

/** Notes as steps of a track that sound as they do (a length within a tick), or null: off the grid, too many, too long. */
function stepsOf(notes: readonly Tick[], ticks: number): Pick<StepsClip, 'length' | 'rate' | 'steps'> | null {
  for (const rate of RATES) {
    const step = SONG_STEP_TICKS[rate]!;
    const length = ticks / step;
    if (!Number.isInteger(length) || length > STEPS_MOST) continue;
    const at = new Map<number, Tick[]>();
    if (!notes.every((n) => Math.abs(n[0] - Math.round(n[0] / step) * step) < 0.5)) continue;
    for (const n of notes) at.set(Math.round(n[0] / step), [...(at.get(Math.round(n[0] / step)) ?? []), n]);
    const places = [...at.keys()].sort((a, b) => a - b);
    if (places.some((i) => i >= length)) continue;
    const steps: PatternStep[] = [];
    for (const [k, i] of places.entries()) {
      const chord = at.get(i)!;
      const lasts = chord.map((n) => Math.max(1, Math.round(n[1])));
      const long = Math.max(...lasts);
      const room = ((places[k + 1] ?? length) - i) * step;
      // (a step's notes are let go together, before the next step's)
      if (chord.length > STEP_NOTES || long - Math.min(...lasts) > 1 || long > room + 1) break;
      const held = Math.min(long, room);
      const tie = Math.ceil(held / step);
      const gate = clamp(Math.ceil((100 * (held - (tie - 1) * step)) / step), 5, 99);
      steps.push({ i, on: true, notes: chord.map((n) => [n[2], n[3]] as const), gate, ...(tie > 1 ? { tie } : {}) });
    }
    if (steps.length === places.length) return { length, rate, steps };
  }
  return null;
}

const sound = (p: SplitPart) => JSON.stringify([p.drums, p.instrument, p.processors, Object.entries(p.controls).sort(([a], [b]) => (a < b ? -1 : 1))]);
const joined = (a: SplitPart, b: SplitPart): SplitPart => ({ ...a, name: `${a.name}, ${b.name}`, notes: [...a.notes, ...b.notes] });

/** The parts on at most `most` tracks: drums of one sound one track; others of one sound joined only where there are too many, then the ones with the fewest notes left out. */
function onTracks(parts: readonly SplitPart[], most: number, left: string[]): SplitPart[] {
  const join = (list: readonly SplitPart[], which: (p: SplitPart) => boolean) => {
    const out: SplitPart[] = [];
    for (const p of list) {
      const i = which(p) ? out.findIndex((x) => sound(x) === sound(p)) : -1;
      if (i < 0) out.push(p);
      else out[i] = joined(out[i]!, p);
    }
    return out;
  };
  let out = join(
    parts.filter((p) => p.notes.length),
    (p) => p.drums,
  );
  if (out.length > most) out = join(out, () => true);
  if (out.length > most) {
    const kept = new Set([...out].sort((a, b) => b.notes.length - a.notes.length).slice(0, most));
    left.push(
      `${out
        .filter((p) => !kept.has(p))
        .map((p) => p.name)
        .join(', ')} (it has ${most} tracks)`,
    );
    out = out.filter((p) => kept.has(p));
  }
  return out;
}

/**
 * A play as a song on `tracks` tracks (`t1` on), `globals` the controls it sets besides them, `by` those a part has by the
 * track it came on (1 on); or why it is none.
 */
export function splitPlay(
  play: SplitPlay,
  tracks: number,
  globals: Readonly<Record<string, number>> = {},
  by: (track: number, part: SplitPart) => Readonly<Record<string, number>> = () => ({}),
): SplitSong | { readonly problem: string } {
  const left: string[] = [];
  const parts = onTracks(play.parts, tracks, left);
  if (!parts.length) return { problem: 'nothing of it is heard' };

  // a tempo outside the clock's is said at half or twice, its notes where they were
  const tempos = play.tempos.length ? play.tempos : [{ at: 0, bpm: 120 }];
  let scale = 1;
  while (Math.max(...tempos.map((t) => t.bpm)) * scale > FASTEST) scale /= 2;
  while (Math.min(...tempos.map((t) => t.bpm)) * scale < SLOWEST && Math.max(...tempos.map((t) => t.bpm)) * scale * 2 <= FASTEST) scale *= 2;
  // a bar of whole beats: two or more of the score's in one where its own has none (7/8)
  const own = play.bar * scale;
  const times = [1, 2, 3, 4, 5, 6, 7, 8].find((k) => Math.abs(own * k - Math.round(own * k)) < 1e-6 && own * k >= 1 && own * k <= 16);
  const beats = times ? Math.round(own * times) : 4;
  const bar = beats * SONG_TICKS_PER_BEAT;
  const tick = (quarters: number) => quarters * scale * SONG_TICKS_PER_BEAT;
  const bars = Math.max(1, Math.ceil(tick(play.length) / bar - 0.02));

  const notes = parts.map((p) =>
    p.notes
      .map((n): Tick => [round2(Math.max(0, tick(n.at))), Math.max(0.5, round2(tick(n.length))), n.key, clamp(Math.round(n.velocity), 1, 127)])
      .filter((n) => Math.round(n[0]) < bars * bar && n[2] >= 0 && n[2] <= 127)
      .sort((a, b) => a[0] - b[0] || a[2] - b[2]),
  );

  // the tempo of each bar: what it takes over all of it
  const bpmAt = (b: number): number => {
    const [from, to] = [(b * bar) / tick(1), ((b + 1) * bar) / tick(1)];
    let minutes = 0;
    for (const [i, t] of tempos.entries()) {
      const [lo, hi] = [Math.max(from, i ? t.at : 0), Math.min(to, tempos[i + 1]?.at ?? Infinity)];
      if (hi > lo) minutes += (hi - lo) / t.bpm;
    }
    return clamp(Math.round(((to - from) / minutes) * scale), SLOWEST, FASTEST);
  };
  const bpms = Array.from({ length: bars }, (_, b) => bpmAt(b));
  if (tempos.some((t) => t.at < play.length && Math.abs(Math.round(t.bpm * scale) - t.bpm * scale) > 0.05)) left.push('its tempo to the fraction');

  const most = Math.min(BARS_MOST, Math.floor(NOTES_LONGEST / bar));
  const lines = (list: readonly number[]): number[] => {
    const at = new Set([0, ...list.filter((b) => b > 0 && b < bars), ...bpms.flatMap((v, b) => (b && v !== bpms[b - 1] ? [b] : []))]);
    const out: number[] = [];
    for (const b of [...at].sort((x, y) => x - y)) {
      while (out.length && b - out.at(-1)! > most) out.push(out.at(-1)! + most);
      out.push(b);
    }
    while (bars - out.at(-1)! > most) out.push(out.at(-1)! + most);
    return out;
  };

  const build = (starts: readonly number[], labels: ReadonlyMap<number, string>) => {
    const clips = new Map<string, SplitClip>();
    const kept = parts.map(() => new Map<string, string>());
    const scenes = new Map<string, SongScene>();
    const known = new Map<string, string>();
    const order: [string, number][] = [];
    let stored = 0;
    let cut = 0;
    for (const [k, from] of starts.entries()) {
      const long = (starts[k + 1] ?? bars) - from;
      const play_: Record<string, string> = {};
      for (const [t, p] of parts.entries()) {
        const mine = notes[t]!.filter((n) => Math.round(n[0]) >= from * bar && Math.round(n[0]) < (from + long) * bar).map((n): Tick => {
          const at = round2(Math.max(0, n[0] - from * bar));
          const room = long * bar - at;
          if (n[1] > room + OVER) cut++;
          return [at, Math.min(n[1], round2(room)), n[2], n[3]];
        });
        if (!mine.length) continue;
        // (what comes round, once: the fewest bars that say all of them)
        const said = Array.from({ length: long }, (_, b) =>
          JSON.stringify(mine.filter((n) => Math.floor(Math.round(n[0]) / bar) === b).map((n) => [Math.round((n[0] - b * bar) * 10), Math.round(n[1]), n[2], n[3]])),
        );
        const round = said.findIndex((_, i) => i > 0 && said.every((s, b) => s === said[b % i]));
        const length = (round > 0 ? round : long) * bar;
        const once = mine.filter((n) => Math.round(n[0]) < length);
        const steps = stepsOf(once, length);
        const key = JSON.stringify(steps ?? [length, once]);
        let id = kept[t]!.get(key);
        if (!id) {
          id = free(`${named(p.name, 'track')}-${kept[t]!.size + 1}`, clips);
          kept[t]!.set(key, id);
          clips.set(
            id,
            steps ? { format: 'microcell-pattern', version: 1, name: id, drums: p.drums, ...steps } : { format: 'microcell-notes', version: 1, name: id, length, notes: once },
          );
          stored += once.length;
        }
        play_[`t${t + 1}`] = id;
      }
      const scene: SongScene = { bars: long, ...(Object.keys(play_).length ? { play: play_ } : {}), ...(bpms[from] !== bpms[0] ? { set: { 'clock.bpm': bpms[from]! } } : {}) };
      const key = JSON.stringify(scene);
      let id = known.get(key);
      if (!id) {
        const label = labels.get(from);
        id = free(label ? named(label, 'part') : letters(known.size), scenes);
        known.set(key, id);
        scenes.set(id, scene);
      }
      const last = order.at(-1);
      if (last?.[0] === id && last[1] < 99) last[1]++;
      else order.push([id, 1]);
    }
    return { clips, scenes, order, stored, cut };
  };

  // (a selector over less than bars is no arrangement: a fugue's sixteenths, 1105 of them)
  const labels = new Map<number, string>();
  const said = (play.sections ?? []).map((s) => ({ at: tick(s.at) / bar, label: s.label }));
  const onBars = said.filter((s) => Math.abs(s.at - Math.round(s.at)) < 0.02);
  if (onBars.length * 2 > said.length) for (const s of onBars) if (Math.round(s.at) < bars && !labels.has(Math.round(s.at))) labels.set(Math.round(s.at), s.label);
  let got = build(lines([...labels.keys()]), labels);
  if (labels.size < 2) {
    const blocks = BLOCKS.map((size) => build(lines(Array.from({ length: Math.ceil(bars / size) }, (_, i) => i * size)), labels)).filter(
      (b) => b.cut <= got.cut && b.order.length <= 256 && b.stored <= Math.min(got.stored, WORTH * notes.flat().length),
    );
    if (blocks.length) got = blocks.reduce((a, b) => (b.stored <= a.stored ? b : a));
  }
  if (got.cut) left.push(`the end of ${plural(got.cut, 'note')} held past a scene`);

  const controls: Record<string, number> = { 'clock.bpm': bpms[0]!, ...globals };
  for (const [t, p] of parts.entries()) for (const [id, v] of Object.entries({ ...p.controls, ...by(t + 1, p) })) controls[`t${t + 1}.${id}`] = v;
  const instruments = Object.fromEntries(parts.flatMap((p, t) => (p.instrument ? [[`t${t + 1}`, p.instrument]] : [])));
  const processors = Object.fromEntries(parts.flatMap((p, t) => (p.processors?.length ? [[`t${t + 1}`, p.processors]] : [])));
  const song: Song = {
    format: 'microcell-song',
    version: 1,
    name: play.title,
    beats,
    ...(play.loops ? {} : { laps: 1 }),
    controls,
    ...(Object.keys(instruments).length ? { instruments } : {}),
    ...(Object.keys(processors).length ? { processors } : {}),
    clips: Object.fromEntries([...got.clips].map(([id, c]) => [id, { kind: c.format === 'microcell-notes' ? 'notes' : 'steps' }])),
    scenes: Object.fromEntries(got.scenes),
    order: got.order.map(([id, n]): SongEntry => (n > 1 ? [id, n] : id)),
  };
  const [problem] = songProblems(song);
  return problem ? { problem } : { song, clips: Object.fromEntries(got.clips), left };
}

/** a, b, … z, a2, b2, …: what scenes with no names of their own are called. */
const letters = (n: number): string => String.fromCharCode(97 + (n % 26)) + (n < 26 ? '' : String(Math.floor(n / 26) + 1));

/** A clip's notes, in ticks from its top, as a device plays them. */
function clipNotes(c: SplitClip): { readonly length: number; readonly notes: readonly Tick[] } {
  if (c.format === 'microcell-notes') return c;
  const step = SONG_STEP_TICKS[c.rate]!;
  return {
    length: c.length * step,
    notes: c.steps.flatMap((s) => {
      const lasts = ((s.tie ?? 1) - 1) * step + Math.max(1, Math.floor((step * s.gate) / 100));
      return s.notes.map(([key, velocity]): Tick => [s.i * step, lasts, key, velocity]);
    }),
  };
}

/** The notes one lap of a song plays on each track, in ticks, by its conductor: a note is let go where its clip goes off or starts again. */
export function songNotes({ song, clips }: Pick<SplitSong, 'song' | 'clips'>): Readonly<Record<string, readonly Tick[]>> {
  const conductor = new Conductor({ ...song, laps: 1 });
  const bar = (song.beats ?? 4) * SONG_TICKS_PER_BEAT;
  const out: Record<string, [number, number, number, number][]> = {};
  const letGo = (list: [number, number, number, number][], tick: number) => list.forEach((n) => (n[1] = Math.min(n[1], tick - n[0])));
  for (let tick = 0; ; tick += bar) {
    const line = conductor.bar();
    if (line?.starts ?? true) for (const list of Object.values(out)) letGo(list, tick);
    if (!line) return out;
    for (const [track, [id, at]] of Object.entries(line.plays)) {
      const c = clipNotes(clips[id]!);
      const list = (out[track] ??= []);
      for (let top = -(at % c.length); top < bar; top += c.length)
        for (const [t, lasts, key, velocity] of c.notes) if (Math.round(top + t) >= 0 && Math.round(top + t) < bar) list.push([tick + top + t, lasts, key, velocity]);
    }
  }
}
