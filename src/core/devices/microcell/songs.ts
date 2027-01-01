/**
 * A play's parts on a brain's tracks, and a song as files for its card (decision 222): what each track of fifth's is set
 * to for an instrument of cells, a synth on one of its MIDI outs or its SAM2695, from the controls its manifest declares;
 * the song's folder as yggi/microcell `lib/microcell_core/src/microcell/brain/song_shelf.h` @ fae8a12 reads it
 * (`/songs/<name>/`: `clips/`, `instruments/`, `song.json`, written last). And a song's folder read back (decision 223): its files, and what its tracks played on. Pure.
 */
import { pieceName } from './cells';
import type { Manifest } from './manifest';

/** The folder a brain keeps its songs in, and the one it keeps scenes in by themselves, each a song of one scene. */
export const SONGS = '/songs';
export const SCENES = '/scenes';
/** A brain's routes by what it calls them (its `brain/routes.h`), and which of its jacks' outs is which. */
const ROUTE_OF: Readonly<Record<string, string>> = { 'bus-b': 'L6M', 'bus-c': 'EXT', 'bus-d': 'D' };
const DRUMS = 10;
/** A track's controls that are its clips' (its steps' length and rate), its instrument's or its gear's to say: never sent as they rest. */
const OTHERS = /^(length|rate|route|channel|program|bank|k\d|p\d)$/;
/** What a synth of somebody else's is not told: it keeps the sound it has. */
const GEAR = /^(mute|solo|transpose_follow|scale_lock|swing|gate|prob_bias)$/;
/** What the notes pass unchanged by: a play's are worked out already. */
const AS_WRITTEN: Readonly<Record<string, number>> = { transpose_follow: 0, scale_lock: 0 };

export interface SongTracks {
  readonly count: number;
  readonly routes: ReadonlyMap<string, number>;
  /** A track's controls as they rest. */
  readonly rest: Readonly<Record<string, number>>;
  /** The notes its own instruments of cells play at once. */
  readonly voices: number;
}

/** What a device that plays songs says of its tracks; undefined for one that keeps none. */
export function songTracks(m: Manifest | undefined): SongTracks | undefined {
  if (!m?.files?.folders.includes(SONGS)) return undefined;
  const of = (t: number) => m.controls.filter((c) => c.id.startsWith(`t${t}.`));
  let count = 0;
  while (of(count + 1).length) count++;
  const route = m.controls.find((c) => c.id === 't1.route');
  if (!count || !route?.options) return undefined;
  return {
    count,
    routes: new Map(route.options.map((o, i) => [o, route.lo + i])),
    rest: Object.fromEntries(of(1).flatMap((c) => (OTHERS.test(c.id.slice(3)) || c.type === 'trigger' ? [] : [[c.id.slice(3), c.def]]))),
    voices: m.cells?.voices ?? 0,
  };
}

/** Where a part is played on the device: an instrument of cells it holds, a synth on one of its outs, or its SAM2695. */
export type SongVoice =
  { readonly on: 'cells' } | { readonly on: 'gear'; readonly jack: string; readonly channel: number; readonly program?: number } | { readonly on: 'sam'; readonly program: number };

/** Whether one of its outs is a route of its tracks. */
export const songJack = (tracks: SongTracks, jack: string): boolean => tracks.routes.has(ROUTE_OF[jack] ?? '');

const byte = (x: number) => Math.max(0, Math.min(127, Math.round(x)));

/**
 * A track's controls for a part. `level` 0 to 1 and `pan` -1 to 1 are its strip's: over the volume a track rests
 * at, as its square root: a volume is heard squared on every route of the device's own (General MIDI 2's curve, 40 log; on
 * cells fifth's `cells/sound.h`).
 * `channel` is given where the voice names none.
 */
export function trackControls(tracks: SongTracks, voice: SongVoice, part: { readonly level: number; readonly pan: number; readonly channel: number }): Record<string, number> {
  const { rest, routes } = tracks;
  const route = routes.get(voice.on === 'cells' ? 'CEL' : voice.on === 'sam' ? 'SAM' : (ROUTE_OF[voice.jack] ?? ''));
  if (route === undefined) throw new Error('it has no such route');
  const own = voice.on === 'gear' ? Object.fromEntries(Object.entries(rest).filter(([k]) => GEAR.test(k))) : rest;
  const pan: Record<string, number> = part.pan ? { pan: byte(64 + 63 * part.pan) } : {};
  const volume: Record<string, number> = voice.on === 'gear' && part.level === 1 ? {} : { volume: byte((rest.volume ?? 100) * Math.sqrt(part.level)) };
  return {
    route,
    channel: voice.on === 'gear' ? voice.channel : part.channel,
    ...own,
    ...volume,
    ...pan,
    ...AS_WRITTEN,
    ...(voice.on === 'sam' ? { bank: 0, program: voice.program } : voice.on === 'gear' && voice.program !== undefined ? { program: voice.program } : {}),
  };
}

/** The channel a part of the device's own sounds is on: a track's number, drums General MIDI's (the one kit there, where cells play it). */
export const songChannel = (track: number, drums: boolean): number => (drums ? DRUMS : track);

/** What a song sets besides its tracks: no swing, which its notes have in them. */
export const SONG_GLOBALS: Readonly<Record<string, number>> = { 'clock.swing': 50 };

/** The most notes of these parts that sound at once. */
export function mostAtOnce(parts: readonly { readonly notes: readonly { readonly at: number; readonly length: number }[] }[]): number {
  const ends = parts.flatMap((p) => p.notes.flatMap((n) => [[n.at, 1] as const, [n.at + n.length - 1e-6, -1] as const])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let [now, most] = [0, 0];
  for (const [, by] of ends) most = Math.max(most, (now += by));
  return most;
}

/** General MIDI's program for a part that names none: a bass below E3, strings between, a piano from C4. */
export const gmProgramFor = (range: readonly [number, number]): number => (range[1] < 52 ? 33 : range[0] >= 60 ? 0 : 48);

/** A name as a file's on a card: a piece's, without what a card's paths can't have; at most `most` characters. */
export function cardName(title: string, most = 40): string {
  const s = pieceName(title)
    .replace(/[^A-Za-z0-9 _.-]/g, '_')
    .slice(0, most)
    .replace(/^[. ]+|[. ]+$/g, '');
  return s || 'song';
}
/** The most characters of an instrument's name in a song: its path has 96, the longest song's name 40 of them. */
export const INSTRUMENT_NAME = 30;

/** A song's folder on the card. */
export const songFolder = (title: string): string => `${SONGS}/${cardName(title)}`;

/** A song as files, by path, in the order they are written: `song.json` last, so a song that is there is whole. */
export function songFiles(
  title: string,
  { song, clips }: { readonly song: object; readonly clips: Readonly<Record<string, unknown>> },
  instruments: ReadonlyMap<string, Uint8Array>,
  processors: ReadonlyMap<string, Uint8Array> = new Map(),
): Map<string, Uint8Array> {
  const at = songFolder(title);
  const text = (v: unknown) => Uint8Array.from(`${JSON.stringify(v)}\n`, (c) => c.charCodeAt(0));
  return new Map([
    ...[...instruments].map(([name, code]) => [`${at}/instruments/${name}.celb`, code] as const),
    ...[...processors].map(([name, code]) => [`${at}/processors/${name}.celb`, code] as const),
    ...Object.entries(clips).map(([id, c]) => [`${at}/clips/${id}.json`, text(c)] as const),
    [`${at}/song.json`, text({ ...song, name: cardName(title) })] as const,
  ]);
}

/** A song's or a scene's folder on a card. */
export interface CardSong {
  readonly name: string;
  readonly folder: string;
  readonly files: readonly string[];
}

/** The songs among a card's files, each a folder with its `song.json`, in their paths' order. */
export function songsAmong(paths: readonly string[]): CardSong[] {
  const by = new Map<string, string[]>();
  for (const path of paths) {
    const [, top, name, ...rest] = path.split('/');
    if (!rest.length || (`/${top}` !== SONGS && `/${top}` !== SCENES)) continue;
    const folder = `/${top}/${name}`;
    by.set(folder, [...(by.get(folder) ?? []), path]);
  }
  return [...by].filter(([folder, files]) => files.includes(`${folder}/song.json`)).map(([folder, files]) => ({ name: folder.split('/')[2]!, folder, files }));
}

/** What a song's file says of its tracks. */
interface SongTold {
  readonly controls?: Readonly<Record<string, number>>;
  readonly instruments?: Readonly<Record<string, string>>;
  readonly processors?: Readonly<Record<string, readonly (string | null)[]>>;
}

/** A song's folder read: the song as it says it is, not yet checked, and its clips by their names; or why it can't be. */
export function readSong(
  folder: string,
  files: ReadonlyMap<string, Uint8Array>,
): { readonly song: unknown; readonly clips: Readonly<Record<string, unknown>> } | { readonly problem: string } {
  const parsed = (path: string): unknown => JSON.parse(new TextDecoder().decode(files.get(path)));
  const clips: Record<string, unknown> = {};
  let at = `${folder}/song.json`;
  try {
    const song = parsed(at);
    for (at of files.keys()) {
      const id = at.startsWith(`${folder}/clips/`) ? at.slice(folder.length + 7).replace(/\.json$/, '') : undefined;
      if (id) clips[id] = parsed(at);
    }
    return { song, clips };
  } catch {
    return { problem: `${at.slice(folder.length + 1)} can’t be read` };
  }
}

/** A song on its way to another device's card (decision 224). */
export interface MovedSong {
  readonly folder: string;
  readonly files: Map<string, Uint8Array>;
  /** The instruments of cells it names that it doesn't bring and the device doesn't have by that name. */
  readonly wants: readonly string[];
  /** What the device won't play of it. */
  readonly left: readonly string[];
  readonly scenes: number;
  readonly tracks: number;
}

/** What a scene sets that a device without a brain plays. */
const PLAYED_SETS = /^(t\d+\.(mute|solo|swing|prob_bias)|clock\.swing)$/;

/**
 * A song's or scene's folder as another device that plays songs takes it: under the folder it keeps such in. One with
 * tracks (`songTracks`) plays all of it; one without (protocell, yggi/microcell `brain/song_play.h`) plays the tracks
 * on instruments of cells, as many as it has parts for. `sound` says what a track is on, for those it leaves out.
 */
export function songMoved(from: CardSong, files: ReadonlyMap<string, Uint8Array>, to: Manifest, sound: (track: number) => string): MovedSong | { readonly problem: string } {
  const read = readSong(from.folder, files);
  if ('problem' in read) return read;
  const song = read.song as SongTold & { readonly scenes?: Readonly<Record<string, { readonly play?: object; readonly set?: object }>> };
  const top = from.folder.slice(0, from.folder.lastIndexOf('/'));
  const folder = `${to.files?.folders.includes(top) ? top : SONGS}/${from.name}`;
  const scenes = Object.values(song.scenes ?? {});
  const tracks = [...new Set(scenes.flatMap((s) => Object.keys(s.play ?? {})))].sort();
  const named = song.instruments ?? {};
  const has = new Set(to.engines.filter((e) => e.id === 'cells').flatMap((e) => e.factory));
  const wants = [...new Set(tracks.flatMap((t) => named[t] ?? []))].filter((n) => !has.has(n) && !files.has(`${from.folder}/instruments/${n}.celb`));
  const left: string[] = [];
  if (!songTracks(to)) {
    const on = tracks.filter((t) => named[t]);
    const number = (t: string) => Number(t.slice(1));
    left.push(...tracks.filter((t) => !named[t]).map((t) => `T${number(t)} (${sound(number(t))})`));
    const most = to.cells?.wholes?.parts ?? on.length;
    if (on.length > most) left.push(`${on.length - most} of its ${on.length} tracks of cells, those with the fewest notes: ${most} play at once there`);
    left.push(...on.filter((t) => song.processors?.[t]?.some((p) => p)).map((t) => `the processors on T${number(t)}`));
    if (scenes.some((s) => Object.keys(s.set ?? {}).some((id) => !PLAYED_SETS.test(id)))) left.push('the sounds and the tempo its scenes set');
  }
  return {
    folder,
    // (song.json last, as it is written)
    files: new Map(
      [...files].map(([path, b]) => [folder + path.slice(from.folder.length), b] as const).sort(([a], [b]) => Number(a.endsWith('/song.json')) - Number(b.endsWith('/song.json'))),
    ),
    wants,
    left,
    scenes: scenes.length,
    tracks: tracks.length,
  };
}

/** What a track of a song plays on. */
export interface SongSound {
  readonly route: string;
  /** The jack its route goes out of, where it is one of the device's outs. */
  readonly jack?: string;
  readonly channel: number;
  /** Its instrument of cells, by its name in the song. */
  readonly instrument?: string;
  /** What it is in a few words: its instrument, or its route. */
  readonly label: string;
  readonly level: number;
  readonly pan: number;
}

/** The routes to its own sounds. */
const OWN_SOUNDS: ReadonlySet<string> = new Set(['SAM', 'CEL', 'CHP']);
/** A route as it is said. */
const ROUTE_LABEL: Readonly<Record<string, string>> = { SAM: 'SAM2695', L6M: 'L6max', EXT: 'Bus C', 'A+C': 'Bus A and C', D: 'Bus D', CEL: 'Cells', CHP: 'Chip' };

/** A strip's level and pan for a track's volume and pan: `trackControls`' way back. A synth's of its own is its own to say. */
function stripOf(tracks: SongTracks, route: string, volume: number | undefined, pan: number | undefined): { readonly level: number; readonly pan: number } {
  const own = OWN_SOUNDS.has(route);
  const share = own && volume !== undefined ? volume / (tracks.rest.volume ?? 100) : 1;
  const three = (x: number) => Math.round(x * 1000) / 1000;
  return { level: three(Math.min(1, share ** 2)), pan: own && pan !== undefined ? three(Math.max(-1, (pan - 64) / 63)) : 0 };
}

/** What a song's track plays on, by the device's routes; undefined where its route is none of them. */
export function songSound(tracks: SongTracks, song: SongTold, track: number): SongSound | undefined {
  const of = (k: string) => song.controls?.[`t${track}.${k}`];
  const route = [...tracks.routes].find(([, v]) => v === (of('route') ?? 0))?.[0];
  if (!route) return undefined;
  const jack = Object.entries(ROUTE_OF).find(([, r]) => r === route)?.[0];
  const instrument = route === 'CEL' ? song.instruments?.[`t${track}`] : undefined;
  return {
    route,
    ...(jack ? { jack } : {}),
    channel: of('channel') ?? track,
    ...(instrument ? { instrument } : {}),
    label: instrument ?? ROUTE_LABEL[route] ?? route,
    ...stripOf(tracks, route, of('volume'), of('pan')),
  };
}

/** What a song's notes have in them once they are written out, or its clips say: no setting of the device's any more. */
const IN_ITS_NOTES = /^(t\d+\.(mute|solo|swing|prob_bias|length|rate)|clock\.\w+)$/;

/**
 * A song's settings as a play sets them on the device: every control its notes don't have in them, a track's where it
 * isn't at rest, since every control of a track is sent with it (`trackControls`).
 */
export const songSettings = (tracks: SongTracks, song: SongTold): Record<string, number> =>
  Object.fromEntries(
    Object.entries(song.controls ?? {}).filter(
      ([id, v]) => !IN_ITS_NOTES.test(id) && !(/^t\d+\./.test(id) && (tracks.rest[id.slice(id.indexOf('.') + 1)] === v || (/\.p\d$/.test(id) && !v))),
    ),
  );

/** A play's part named for its track, and for what stands in here for a sound of the device's own: `T4 kit_808 (Drum kit)`. */
export const trackName = (track: number, label: string, standIn?: string): string => `T${track} ${label}${standIn ? ` (${standIn})` : ''}`;
export function trackNamed(name: string): { readonly track: number; readonly label: string; readonly standIn?: string } | undefined {
  const m = /^T(\d+) (.+?)(?: \((.+)\))?$/.exec(name);
  return m ? { track: Number(m[1]), label: m[2]!, ...(m[3] ? { standIn: m[3] } : {}) } : undefined;
}

/**
 * The processors a track's links hold, by name, from the songs kept of its card, the likeliest first: a link's control is
 * a slot, and the song it was taken with says what was in it. `controls` are the track's now; undefined where none is
 * known by name. The device's own (its steps) stay null, said by their control.
 */
export function chainKept(songs: readonly unknown[], track: number, controls: Readonly<Record<string, number>>): (string | null)[] | undefined {
  const names: (string | null)[] = [];
  for (const [id, slot] of Object.entries(controls)) {
    const link = /^p(\d)$/.exec(id)?.[1];
    if (!link || !slot) continue;
    const k = Number(link) - 1;
    const said = songs.flatMap((s) => {
      const told = (s ?? {}) as SongTold;
      const name = told.controls?.[`t${track}.${id}`] === slot ? told.processors?.[`t${track}`]?.[k] : undefined;
      return typeof name === 'string' ? [name] : [];
    })[0];
    if (!said) continue;
    while (names.length < k) names.push(null);
    names[k] = said;
  }
  return names.length ? names : undefined;
}

/** What a play sets on a device, by control: its tracks' and the rest; empty where it sets nothing there. */
export function settingsKept(values: Readonly<Record<string, unknown>>): {
  readonly globals: Readonly<Record<string, number>>;
  readonly track: (n: number) => Readonly<Record<string, number>>;
} {
  const all = Object.entries(values).filter((x): x is [string, number] => typeof x[1] === 'number' && !IN_ITS_NOTES.test(x[0]));
  return {
    globals: Object.fromEntries(all.filter(([at]) => !/^t\d+\./.test(at))),
    track: (n) => Object.fromEntries(all.flatMap(([at, v]) => (at.startsWith(`t${n}.`) ? [[at.slice(at.indexOf('.') + 1), v]] : []))),
  };
}

/**
 * A track's controls with what a song taken from the device had on it (`kept`) back in their place. `own`: it plays the
 * device's own sound again, whatever its route; else only what fits the route it has now. A strip moved here says the
 * volume and the pan, a knob turned here (`turned`) the instrument's.
 */
export function backOnTrack(
  tracks: SongTracks,
  controls: Readonly<Record<string, number>>,
  kept: Readonly<Record<string, number>>,
  part: { readonly level: number; readonly pan: number; readonly own: boolean; readonly turned?: boolean },
): Record<string, number> {
  if (kept.route === undefined || (!part.own && kept.route !== controls.route)) return { ...controls };
  const route = [...tracks.routes].find(([, v]) => v === kept.route)?.[0] ?? '';
  const was = stripOf(tracks, route, kept.volume, kept.pan);
  const moved = Math.abs(was.level - part.level) > 0.002 || Math.abs(was.pan - part.pan) > 0.002;
  const skip = (k: string) => (moved && (k === 'volume' || k === 'pan')) || (part.turned && /^k\d$/.test(k));
  const fits = kept.route === controls.route || OWN_SOUNDS.has(route);
  const base = fits ? controls : Object.fromEntries(Object.entries(controls).filter(([k]) => GEAR.test(k) || (moved && (k === 'volume' || k === 'pan'))));
  return { ...base, ...Object.fromEntries(Object.entries(kept).filter(([k]) => !skip(k))) };
}
