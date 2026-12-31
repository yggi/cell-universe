/**
 * A play's parts on a brain's tracks, and a song as files for its card (decision 222): what each track of fifth's is set
 * to for an instrument of cells, a synth on one of its MIDI outs or its SAM2695, from the controls its manifest declares;
 * the song's folder as yggi/microcell `lib/microcell_core/src/microcell/brain/song_shelf.h` @ fae8a12 reads it
 * (`/songs/<name>/`: `clips/`, `instruments/`, `song.json`, written last). Pure.
 */
import { pieceName } from './cells';
import type { Manifest } from './manifest';

/** The folder a brain keeps its songs in. */
export const SONGS = '/songs';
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
 * at. On the cells route a volume is the level itself (fifth's `cells/parts.h`), on General MIDI's its square root (the
 * volume curve of General MIDI 2, 40 log).
 * `channel` is given where the voice names none.
 */
export function trackControls(tracks: SongTracks, voice: SongVoice, part: { readonly level: number; readonly pan: number; readonly channel: number }): Record<string, number> {
  const { rest, routes } = tracks;
  const route = routes.get(voice.on === 'cells' ? 'CEL' : voice.on === 'sam' ? 'SAM' : (ROUTE_OF[voice.jack] ?? ''));
  if (route === undefined) throw new Error('it has no such route');
  const own = voice.on === 'gear' ? Object.fromEntries(Object.entries(rest).filter(([k]) => GEAR.test(k))) : rest;
  const pan: Record<string, number> = part.pan ? { pan: byte(64 + 63 * part.pan) } : {};
  const volume: Record<string, number> =
    voice.on === 'gear' && part.level === 1 ? {} : { volume: byte((rest.volume ?? 100) * (voice.on === 'cells' ? part.level : Math.sqrt(part.level))) };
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
): Map<string, Uint8Array> {
  const at = songFolder(title);
  const text = (v: unknown) => Uint8Array.from(`${JSON.stringify(v)}\n`, (c) => c.charCodeAt(0));
  return new Map([
    ...[...instruments].map(([name, code]) => [`${at}/instruments/${name}.celb`, code] as const),
    ...Object.entries(clips).map(([id, c]) => [`${at}/clips/${id}.json`, text(c)] as const),
    [`${at}/song.json`, text({ ...song, name: cardName(title) })] as const,
  ]);
}
