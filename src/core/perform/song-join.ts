/**
 * A song a device plays by itself joined into a score of cells (decision 223), the split's way back (`song-split.ts`): each
 * clip on a track a section with its lines, the order a selector over them by the scenes' names, a voice for each track. A
 * section starts again, goes on or runs free as its clip does, in the same words. What cells has no words for is named.
 * The text alone; what plays its parts is a play's. Pure.
 */
import { GM_KIT, kitVoiceOf } from '@yggi/cells/library';
import { SONG_TICKS_PER_BEAT, songProblems, type Song } from './song';
import { clipLines, type Hit, type SongLine } from './song-lines';

export interface JoinedTrack {
  /** The device's track, from 1. */
  readonly track: number;
  readonly drums: boolean;
  /** Its voices in the text: one, or its drums. */
  readonly voices: readonly string[];
  /** Where its notes lie, by key. */
  readonly range: readonly [number, number];
}
export interface JoinedSong {
  readonly text: string;
  readonly tracks: readonly JoinedTrack[];
  /** How long the order takes once, or as often as the song plays it, in seconds. */
  readonly seconds: number;
  readonly loops: boolean;
  /** What of the song is not in it, each in a few words. */
  readonly left: readonly string[];
}

/** A song's own tempos lie within these: the range its tempo line moves over. */
const [SLOWEST, FASTEST] = [40, 240];
/** The steps a line may be written on, so many a beat, the coarsest that holds every start; the last holds any to a tenth of a tick. */
const GRIDS = [1, 2, 3, 4, 6, 8, 12, 24, 48, 240] as const;
/** How far a start may be from its step, in ticks. */
const START = 0.03;
/** How far a note's end may be from where a line puts it, in ticks: a sixth of a sixty-fourth. */
const ENDS = 0.5;
/** The most levels the notes of a pitched line are written at; more are brought to the nearest of these. */
const LEVELS = 8;
const KITS = 'gm_kit';
/** What a melodic part is played on in the text itself, by where its notes lie: below E3, and above. */
const VOICES = ['ensemble_bass', 'ensemble_lead'] as const;

const significant = (x: number, digits = 4) => String(Number(x.toPrecision(digits))).replace(/^0\./, '.');
const held = (what: string, steps: number) => (steps === 1 ? what : `${what}@${steps}`);
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** A velocity as a level: MIDI's square law, as cells reads it back. */
const levelOf = (velocity: number) => (velocity / 127) ** 2;
/** A clip's name as a cell's: `bass-1` is `bass1`. */
const cellName = (id: string) => id.replace(/[^a-z0-9]+(.)?/gi, (_, c: string | undefined) => (c ?? '').toUpperCase());

/**
 * A line's hits in as few lines as hold them, one hit at a time in each. A level of a line beside it goes on through a
 * section's start (cells 0.43), so a pitched line has one level, and a drum its own (`&bd:0:.5`).
 */
function lanes({ hits, length }: SongLine, drums: boolean): Hit[][] {
  const out: Hit[][] = [];
  for (const h of hits) {
    // (one that sounds on past the line's end is said by a share of its step, its own)
    const over = !h.times && h.at + h.lasts > length + 1.01;
    const lane = out.find((l) => {
      if (over) return false;
      const last = l.at(-1)!;
      const end = last.at + (last.times ? (last.times - 1) * last.every! : 0) + last.lasts;
      return last.at < h.at && end <= h.at + 1.01 && (drums || last.velocity === h.velocity);
    });
    if (lane) lane.push(h);
    else out.push([h]);
  }
  return out;
}

/** Hits at no more than `LEVELS` velocities: a play recorded by hand has one for each note. */
function levelled(hits: readonly Hit[]): readonly Hit[] {
  const all = [...new Set(hits.map((h) => h.velocity))].sort((a, b) => a - b);
  if (all.length <= LEVELS) return hits;
  const wide = (all.at(-1)! - all[0]!) / LEVELS;
  return hits.map((h) => ({ ...h, velocity: Math.round(all[0]! + wide * (Math.min(LEVELS - 1, Math.floor((h.velocity - all[0]!) / wide)) + 0.5)) }));
}

/** The coarsest grid that holds these times, in ticks, each within `near` of a step. */
const gridOf = (times: readonly number[], near: number, from: readonly number[] = GRIDS): number =>
  from.find((g) => times.every((t) => Math.abs(t - (Math.round((t * g) / SONG_TICKS_PER_BEAT) * SONG_TICKS_PER_BEAT) / g) <= near)) ?? GRIDS.at(-1)!;

/** A song and its clips' files, by their names, as a score of cells; or why it is none. */
export function joinSong(song: Song, clips: Readonly<Record<string, unknown>>): JoinedSong | { readonly problem: string } {
  const [problem] = songProblems(song);
  if (problem) return { problem };
  const missing = Object.keys(song.clips ?? {}).find((id) => !clips[id]);
  if (missing) return { problem: `its clip ${missing} is missing` };

  const controls = song.controls ?? {};
  const order = song.order.flatMap((e): string[] => (typeof e === 'string' ? [e] : Array.from({ length: e[1] }, () => e[0])));
  const played = [...new Set(order)];
  const beats = song.beats ?? 4;
  const left = new Set<string>();
  const trackOf = (id: string) => Number(id.slice(1));

  /** The tracks heard in a scene: none muted there, or those alone that are soloed. */
  const heard = (scene: string): string[] => {
    const now = { ...controls, ...song.scenes[scene]!.set };
    const on = Object.keys(song.scenes[scene]!.play ?? {}).filter((t) => /^t\d+$/.test(t) && !now[`${t}.mute`]);
    const solo = Object.entries(now).some(([id, v]) => /^t\d+\.solo$/.test(id) && v);
    return solo ? on.filter((t) => now[`${t}.solo`]) : on;
  };
  const other = new Set(played.flatMap((s) => Object.keys(song.scenes[s]!.set ?? {}).filter((id) => id !== 'clock.bpm' && !/\.(mute|solo)$/.test(id))));
  if (other.size) left.add(`what its scenes set besides the tempo (${[...other].join(', ')})`);
  for (const id of Object.keys(controls)) if (/^t\d+\.p\d$/.test(id) && controls[id]) left.add(`the processors on ${id.split('.')[0]!.toUpperCase()}`);
  if ((song as { motion?: unknown }).motion) left.add('its touch motion');

  // each clip on a track, in the order they are first heard, tracks first
  const plays = played.flatMap((s) => heard(s).map((t) => [t, song.scenes[s]!.play![t]!] as const));
  const tracks = [...new Set(plays.map(([t]) => t))].sort((a, b) => trackOf(a) - trackOf(b));
  const isDrums = (t: string) => {
    const kinds = plays.filter(([x]) => x === t).map(([, c]) => clips[c] as { drums?: unknown });
    return controls[`${t}.channel`] === 10 || kinds.some((c) => c.drums === true);
  };

  const taken = new Set(['bar', 'tempo', 'pace', 'sections', 'song', 'out', ...tracks, ...GM_KIT.flatMap((v) => [v.name])]);
  const free = (name: string): string => {
    // (with the names of what is written beside it)
    const all = (n: string) => ['', 'Bar'].map((x) => n + x);
    let n = name;
    for (let i = 1; all(n).some((x) => taken.has(x)); i++) n = `${name}${letters(i)}`;
    for (const x of all(n)) taken.add(x);
    return n;
  };

  const sections: { track: string; clip: string; name: string }[] = [];
  const body: string[] = [];
  const mix: string[] = [];
  const voices: string[] = [];
  const joined: JoinedTrack[] = [];
  let kits = 0;
  for (const t of tracks) {
    const drums = isDrums(t);
    const feel = { drums, swing: Math.max(controls['clock.swing'] ?? 50, controls[`${t}.swing`] ?? 50), bias: controls[`${t}.prob_bias`] ?? 0 };
    const kit = new Map<number, string>();
    let range: [number, number] = [127, 0];
    const written: string[] = [];
    // (a second kit's drums by names of their own, so each track stays a part)
    const again = drums && kits++ > 0;
    for (const clip of new Set(plays.filter(([x]) => x === t).map(([, c]) => c))) {
      const { lines, left: unsaid } = clipLines(clips[clip], feel);
      for (const u of unsaid) left.add(u);
      const known = lines.flatMap((l) => {
        if (!drums) return [l];
        const hits = l.hits.map((h) => ({ ...h, keys: h.keys.filter((k) => kitVoiceOf(k) !== null) }));
        if (hits.some((h, i) => h.keys.length < l.hits[i]!.keys.length)) left.add('drums outside General MIDI’s');
        return [{ ...l, hits: hits.filter((h) => h.keys.length) }];
      });
      const own = known.filter((l) => l.hits.length);
      if (!own.length) continue;
      const name = free(cellName(clip));
      sections.push({ track: t, clip, name });
      let first = true;
      if (!drums && own.some((l) => levelled(l.hits) !== l.hits)) left.add(`velocities finer than ${LEVELS} levels a clip`);
      for (const line of own)
        for (const lane of lanes(drums ? line : { ...line, hits: levelled(line.hits) }, drums)) {
          const cell = first ? name : free(name);
          first = false;
          for (const h of lane)
            for (const k of h.keys) {
              range = [Math.min(range[0], k), Math.max(range[1], k)];
              if (drums && !kit.has(k)) kit.set(k, again ? free(`${t}${kitVoiceOf(k)!}`) : kitVoiceOf(k)!);
            }
          body.push(
            writeLine(cell, `&${name}Bar`, { length: line.length, hits: lane }, (k, v) =>
              drums ? `&${kit.get(k)!}${v === 127 ? '' : `:0:${significant(levelOf(v))}`}` : String(k - 60),
            ),
          );
          const { velocity } = lane[0]!;
          written.push(drums ? `&${cell}` : `&${cell} * &${t}${velocity === 127 ? '' : ` * ${significant(levelOf(velocity))}`}`);
        }
    }
    if (!written.length) continue;
    if (drums) {
      voices.push(`${[...kit].map(([k, n]) => (n === kitVoiceOf(k) ? `&${n}` : `&${n}=${kitVoiceOf(k)}`)).join(', ')} from ${KITS}`);
    } else {
      voices.push(`&${t} loop=C4 from ${VOICES[(range[0] + range[1]) / 2 < 52 ? 0 : 1]}`);
    }
    mix.push(...written);
    joined.push({ track: trackOf(t), drums, voices: drums ? [...kit.values()] : [t], range });
  }
  if (!sections.length) return { problem: 'it has no notes yet' };

  const unit = order.map((s) => song.scenes[s]!.bars).reduce(gcd);
  const step = unit === 1 ? '1m' : `1m/${unit}`;
  const bpm = (s: string) => clamp(song.scenes[s]!.set?.['clock.bpm'] ?? controls['clock.bpm'] ?? 120);
  const bpms = order.map(bpm);
  const pace: [string, number][] = [];
  for (const [i, s] of order.entries()) {
    const at = significant((bpms[i]! - SLOWEST) / (FASTEST - SLOWEST), 6);
    const long = song.scenes[s]!.bars / unit;
    if (pace.at(-1)?.[0] === at) pace.at(-1)![1] += long;
    else pace.push([at, long]);
  }
  const selector = order.map((s) => {
    const on = new Set(heard(s));
    const plays_ = song.scenes[s]!.play ?? {};
    const at = sections.flatMap((x, i) => (on.has(x.track) && plays_[x.track] === x.clip ? [i] : []));
    return held(at.length ? `[${at.join(',')}]` : '~', song.scenes[s]!.bars / unit);
  });
  // (cells names a section for each step of the selector, so a scene longer than a step is named as often)
  const names = order.flatMap((s) => Array.from({ length: song.scenes[s]!.bars / unit }, () => s));
  const constant = pace.length === 1;
  const text = [
    `&bar meter("${beats}/4") step=&tempo`,
    ...(constant
      ? [`&tempo step=${significant(bpms[0]!, 6)}bpm`]
      : [`&tempo step=${SLOWEST}..${FASTEST}bpm * &pace`, `&pace hold step=${step} ${pace.map(([v, n]) => held(v, n)).join(' ')}`]),
    '',
    `&sections step=4n ${sections.map((s) => `&${s.name}Bar`).join(' ')}`,
    ...sections.map((s) => `&${s.name}Bar restart=${song.clips![s.clip]!.restart ?? 'restart'}`),
    `&song over=&sections step=${step}${song.laps ? ` laps=${song.laps}` : ''} label="${names.join(' · ')}" ${selector.join(' ')}`,
    '',
    ...body,
    '',
    ...voices,
    '',
    `&out map=sample [${mix.join(', ')}]`,
  ].join('\n');
  const once = order.reduce((sum, s, i) => sum + (song.scenes[s]!.bars * beats * 60) / bpms[i]!, 0);
  return { text, tracks: joined, seconds: once * (song.laps ?? 1), loops: !song.laps, left: [...left] };
}

/** b, c, … z, then z1, z2, …: what sets a name apart from one taken. */
const letters = (n: number) => (n < 26 ? String.fromCharCode(97 + n) : `z${n - 25}`);
const clamp = (bpm: number) => Math.min(FASTEST, Math.max(SLOWEST, bpm));

/** One line of cells: its notes at one share of the steps they are held, where one says all their lengths, else each as long as it is. */
function writeLine(name: string, bar: string, line: SongLine, say: (key: number, velocity: number) => string): string {
  const starts = [line.length, ...line.hits.flatMap((h) => [h.at, (h.times ?? 0) * (h.every ?? 0)])];
  const coarse = gridOf(starts, START);
  const share = shareOf(line, coarse);
  const ends = line.hits.flatMap((h) => [h.lasts, ...(h.times ? [h.every!] : [h.at + h.lasts])]);
  const grid =
    share !== undefined
      ? coarse
      : gridOf(
          [...starts, ...ends],
          ENDS / 2,
          GRIDS.filter((g) => g >= coarse),
        );
  const cells = (ticks: number) => Math.round((ticks * grid) / SONG_TICKS_PER_BEAT);
  const notes: string[] = [];
  if (cells(line.hits[0]!.at)) notes.push(held('~', cells(line.hits[0]!.at)));
  for (const [i, h] of line.hits.entries()) {
    const room = (line.hits[i + 1] ? cells(line.hits[i + 1]!.at) : cells(line.length)) - cells(h.at);
    const long = heldFor(h, room, grid, share !== undefined);
    const keys = h.keys.map((k) => say(k, h.velocity));
    const chord = keys.length === 1 ? keys[0]! : `[${keys.join(h.either ? '|' : ',')}]`;
    const [sounds, every] = [Math.max(1, cells(h.lasts)), cells(h.every ?? 0)];
    const once = share !== undefined || sounds >= every ? chord : `${held(chord, sounds)} ${held('~', every - sounds)}`;
    const struck = h.times ? `[${Array.from({ length: h.times }, () => once).join(' ')}]` : chord;
    notes.push(held(`${struck}${h.chance !== undefined ? `?${significant(1 - h.chance)}` : ''}`, long));
    if (room > long) notes.push(held('~', room - long));
  }
  return `&${name} step=${grid === 1 ? bar : `${bar}*${grid}`}${share === undefined || share === 1 ? '' : ` legato=${significant(share)}`} ${notes.join(' ')}`;
}

/** The steps a hit is held for, of those there are to the next. */
function heldFor(h: Hit, room: number, grid: number, up: boolean): number {
  const steps = ((h.times ? h.times * h.every! : h.lasts) * grid) / SONG_TICKS_PER_BEAT;
  return Math.min(room, Math.max(1, up ? Math.ceil(steps - 0.02) : Math.round(steps)));
}

/** The one share of its held steps every hit of a line sounds for, where there is one within `ENDS`. */
function shareOf(line: SongLine, grid: number): number | undefined {
  const tick = SONG_TICKS_PER_BEAT / grid;
  let [lo, hi] = [0, Infinity];
  for (const [i, h] of line.hits.entries()) {
    const room = Math.round(((line.hits[i + 1]?.at ?? line.length) - h.at) / tick);
    const step = h.times ? h.every! : heldFor(h, room, grid, true) * tick;
    [lo, hi] = [Math.max(lo, (h.lasts - ENDS) / step), Math.min(hi, (h.lasts + ENDS) / step)];
  }
  if (lo > hi) return undefined;
  return lo <= 1 && hi >= 1 ? 1 : ([2, 3].map((d) => Number(((lo + hi) / 2).toFixed(d))).find((x) => x >= lo && x <= hi && x > 0) ?? (lo + hi) / 2);
}
