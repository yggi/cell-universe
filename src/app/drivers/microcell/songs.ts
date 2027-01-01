// A play sent to a brain as a song it plays alone (decision 222): each part on one of its tracks, on the instrument of
// cells it is on here, on the synth its setup cables to one of the brain's outs, or else on the brain's SAM2695 by its
// General MIDI program; its notes split into scenes (core's `splitPlay`), and the song's folder written to the card
// (`card.putSong`). What isn't in it, and what plays elsewhere than here, is said as the person is asked. And a song
// taken from its card (decision 223): joined into a score of cells (core's `joinSong`) and a play whose parts are its
// tracks, each on the library's instrument of its name, the synth cabled to its out, or an instrument that stands in for
// the brain's own sound; that play sent back puts them on the brain's own again, set as they were.
import {
  backOnTrack,
  cardName,
  chainKept,
  gmProgramFor,
  INSTRUMENT_NAME,
  isItem,
  joinSong,
  madeScorePages,
  mostAtOnce,
  partVoice,
  performanceFrontmatter,
  pieceProblem,
  plainPerformance,
  readMidi,
  readSong,
  scorePartsOf,
  setOf,
  setYaml,
  SONGS,
  settingsKept,
  SONG_GLOBALS,
  songChannel,
  songFiles,
  songFolder,
  songJack,
  songMoved,
  songSettings,
  songSound,
  songTracks,
  splitPlay,
  forVoice,
  freeName,
  freeTitle,
  slug,
  trackControls,
  trackName,
  trackNamed,
  writePage,
  type CardSong,
  type DevicePage,
  type LibraryPage,
  type Performance,
  type SongTracks,
  type SongVoice,
  type SplitPart,
} from '../../../core';
import { cellsBlockOf } from '../../../core/cells/block';
import { knobMessages } from '../../../core/perform/device-knobs';
import type { Song } from '../../../core/perform/song';
import { encodeOf, midiOfText, sectionsOf } from '../../../web/cells/client';
import { sha256 } from '../../../web/codec';
import { cells } from '../../cells.svelte';
import { keep } from '../../changes.svelte';
import { devices } from '../../devices.svelte';
import { drafts } from '../../drafts.svelte';
import { notify } from '../../notify.svelte';
import { openPerformance, playOnVoices, voiceFor, type HeardVoice } from '../../perform.svelte';
import { now, session } from '../../session.svelte';
import { setups } from '../../setups.svelte';
import { BROWSER, targets } from '../../targets.svelte';
import { card, givesOf } from './card.svelte';
import { manifestOf } from './program.svelte';
import { takesOf } from './slots.svelte';

/** A part's channel before its track is known. */
const ITS_OWN = 0;

const tracksOf = (page: DevicePage): SongTracks | undefined => songTracks(page.driver ? manifestOf({ driver: page.driver }) : undefined);

/** The devices plugged in that play songs from their card. */
export const songTakers = (): DevicePage[] => devices.pages().filter((p) => tracksOf(p) && devices.foundFor(p));

/** The brain's jack a cable of its setup leaves for another device's MIDI, by that device. */
function cabled(page: DevicePage, tracks: SongTracks): ReadonlyMap<string, string> {
  const { wires } = setups.graph(setups.around(page.name).setup);
  const out = new Map<string, string>();
  for (const w of wires) {
    const jack = w.out?.split('.')[0];
    if (w.signal === 'midi' && w.from === page.name && jack && songJack(tracks, jack) && !out.has(w.to)) out.set(w.to, jack);
  }
  return out;
}

/** A play's page sent to a brain as a song, as it is saved. */
export async function sendSong(page: DevicePage, play: LibraryPage): Promise<boolean> {
  const tracks = tracksOf(page);
  const takes = takesOf(page);
  if (!tracks) return false;
  try {
    await cells.refresh();
    const heard = await playOnVoices(play);
    const outs = cabled(page, tracks);
    const instruments = new Map<string, Uint8Array>();
    /** The name each instrument goes by in the song, by what it is and where its knobs are. */
    const names = new Map<string, string>();
    /** What plays on its SAM2695 that doesn't here, and why. */
    const instead: string[] = [];
    const left = [...heard.left];
    /** What a song taken from it had set (decision 223). */
    const kept = settingsKept(Object.fromEntries(setOf(play.meta.set).set.flatMap((s) => (s.page === page.name ? [[s.at, s.value]] : []))));

    /** An instrument of cells written for it, its knobs where the play has them; its name in the song, or why it can't be. */
    const instrumentFor = async (part: HeardVoice): Promise<string | { readonly why: string }> => {
      const { target, voicing } = part;
      const known = JSON.stringify([target!.id, Object.entries(voicing.knobs ?? {}).sort()]);
      const was = names.get(known);
      if (was) return was;
      try {
        const piece = await encodeOf(target!.id, await target!.cells!(), target!.label, { ...voicing.knobs });
        const why = takes ? pieceProblem(piece, takes) : 'it plays no instruments of cells';
        if (why) return { why };
        let name = cardName(target!.label, INSTRUMENT_NAME);
        for (let i = 2; instruments.has(name); i++) name = `${cardName(target!.label, INSTRUMENT_NAME - 3)} ${i}`;
        names.set(known, name);
        instruments.set(name, piece.code);
        return name;
      } catch (e) {
        return { why: e instanceof Error ? e.message : String(e) };
      }
    };

    /** The processors its own tracks pass their notes through, by name, and the songs that say which (decision 223). */
    const processors = new Map<string, Uint8Array>();
    const folder = `${songFolder(play.title)}/song.json`;
    const songs = heard.parts.some((p) => trackNamed(p.name))
      ? (await card.keptFiles(page, (path) => path.endsWith('/song.json')))
          .sort((a, b) => Number(b.path === folder) - Number(a.path === folder))
          .flatMap(({ data }) => {
            try {
              return [JSON.parse(new TextDecoder().decode(data)) as unknown];
            } catch {
              return [];
            }
          })
      : [];

    const parts: SplitPart[] = [];
    for (const part of heard.parts) {
      const { target, voicing } = part;
      if (!part.notes.length) continue;
      let voice: SongVoice | undefined;
      let instrument: string | undefined;
      let { notes } = part;
      const was = trackNamed(part.name);
      // (its own sound again, where what stood in for it here still does)
      const own = !!was?.standIn && was.standIn === target?.label && kept.track(was.track).route !== undefined;
      if (own) {
        if (kept.track(was.track).route === tracks.routes.get('CEL')) {
          instrument = was.label;
          const code = await card.keptFile(page, (path) => path.endsWith(`/instruments/${was.label}.celb`));
          if (code) instruments.set(instrument, code);
        }
      } else if (target?.cells) {
        const got = await instrumentFor(part);
        if (typeof got === 'string') [voice, instrument] = [{ on: 'cells' }, got];
        else instead.push(`${part.name} (${target.label}: ${got.why})`);
      } else if (target?.device && target.channel) {
        const jack = outs.get(target.device);
        if (jack) {
          const set = target.knobs?.length ? knobMessages(target.knobs, voicing.knobs, target.channel, voicing.chosen) : [];
          const program = set.find((m) => (m[0]! & 0xf0) === 0xc0)?.[1] ?? part.program;
          voice = { on: 'gear', jack, channel: target.channel, ...(program !== undefined ? { program } : {}) };
          if (target.voice)
            notes = forVoice(
              notes.map((n) => ({ ...n, channel: 0 })),
              target.voice,
            );
          if (set.some((m) => (m[0]! & 0xf0) !== 0xc0)) left.push(`the knobs set on ${target.group} ${target.label}`);
        } else instead.push(`${part.name} (${target.group} is on none of ${page.title}’s outs in the setup)`);
      } else instead.push(target ? `${part.name} (${target.label} is played by this browser)` : `${part.name} (its voice is gone)`);
      voice ??= { on: 'sam', program: part.program ?? (part.drums ? 0 : gmProgramFor(part.range)) };
      const set = trackControls(tracks, voice, { level: part.level, pan: part.pan, channel: songChannel(ITS_OWN, part.drums) });
      const turned = !!voicing.knobs && Object.keys(voicing.knobs).length > 0;
      const controls = was ? backOnTrack(tracks, set, kept.track(was.track), { level: part.level, pan: part.pan, own, turned }) : set;
      const chain = was ? chainKept(songs, was.track, controls) : undefined;
      for (const name of chain ?? []) {
        const code = name && !processors.has(name) ? await card.keptFile(page, (path) => path.endsWith(`/processors/${name}.celb`)) : undefined;
        if (name && code) processors.set(name, code);
      }
      parts.push({ name: part.name, drums: part.drums, controls, ...(instrument ? { instrument } : {}), ...(chain ? { processors: chain } : {}), notes });
    }

    const text = isItem(heard.source) && heard.source.cells ? cellsBlockOf(await cells.textOf(heard.source))?.text : undefined;
    // (a text cells can't read any more leaves the score with no sections, not the play unsent)
    const sections = text ? await sectionsOf(text).catch(() => []) : [];
    const split = splitPlay(
      {
        title: play.title,
        bar: heard.bar,
        length: heard.length,
        loops: heard.loops,
        tempos: heard.tempos,
        sections: sections.map((s) => ({ at: heard.quarterAt(s.at), label: s.label })),
        parts,
      },
      tracks.count,
      { ...kept.globals, ...SONG_GLOBALS },
      // (its own sounds' channels are its tracks' numbers, known once it is known which part is on which)
      (track, part): Record<string, number> => (part.controls.channel === ITS_OWN ? { channel: songChannel(track, false) } : {}),
    );
    if ('problem' in split) throw new Error(split.problem);
    const used = new Set(Object.values(split.song.instruments ?? {}));
    for (const name of instruments.keys()) if (!used.has(name)) instruments.delete(name);
    const most = mostAtOnce(parts.filter((p) => p.instrument && used.has(p.instrument)));
    if (tracks.voices && most > tracks.voices) left.push(`some notes where ${most} sound at once: its instruments of cells play ${tracks.voices}`);
    return await card.putSong(page, {
      title: play.title,
      folder: songFolder(play.title),
      files: songFiles(play.title, split, instruments, processors),
      scenes: Object.keys(split.song.scenes).length,
      tracks: new Set(Object.values(split.song.scenes).flatMap((s) => Object.keys(s.play ?? {}))).size,
      left: [...new Set([...left, ...split.left, ...(drafts.has(play.name) ? ['changes not saved yet'] : [])])],
      instead,
    });
  } catch (e) {
    notify(`${play.title} can’t be sent to ${page.title}: ${e instanceof Error ? e.message : String(e)}.`, 'error');
    return false;
  }
}

/** Whether a song on its card is one of a brain's, whose tracks can be parts of a play here. */
export const hasTracks = (page: DevicePage): boolean => !!tracksOf(page);

/** The other devices plugged in whose cards keep songs: what one on this card can be put on. */
export const songPlayers = (page: DevicePage): DevicePage[] => devices.pages().filter((p) => p.name !== page.name && givesOf(p)?.folders.includes(SONGS) && devices.foundFor(p));

/**
 * A song on a device's card put on another's (decision 224): its folder read and kept, the instruments the other lacks
 * encoded from the library's of that name, and what it won't play of it said as the person is asked.
 */
export async function copySong(page: DevicePage, from: CardSong, to: DevicePage): Promise<boolean> {
  let files: ReadonlyMap<string, Uint8Array> | undefined;
  const read = await card.takeFolder(page, from, (got) => {
    files = got;
    return Promise.resolve(`${from.name} read from ${page.title}.`);
  });
  if (!read || !files) return false;
  try {
    const tracks = tracksOf(page);
    const song = readSong(from.folder, files);
    const moved = songMoved(from, files, manifestOf(to)!, (t) => (tracks && 'song' in song && songSound(tracks, song.song as Song, t)?.label) || 'another sound');
    if ('problem' in moved) throw new Error(moved.problem);
    await cells.refresh();
    const own = targets().filter((t) => t.kind === 'cells' && t.cells);
    const takes = takesOf(to);
    const left = [...moved.left];
    const brought: [string, Uint8Array][] = [];
    for (const name of moved.wants) {
      const here = own.find((t) => plain(cardName(t.label, INSTRUMENT_NAME)) === plain(name));
      const piece = here && (await encodeOf(here.id, await here.cells!(), here.label).catch(() => undefined));
      if (piece && takes && !pieceProblem(piece, takes)) brought.push([`${moved.folder}/instruments/${name}.celb`, piece.code]);
      else left.push(`what ${name} plays (neither ${to.title} nor the library has it)`);
    }
    return await card.putSong(to, {
      title: from.name,
      folder: moved.folder,
      files: new Map([...brought, ...moved.files]),
      scenes: moved.scenes,
      tracks: moved.tracks,
      left,
      instead: [],
    });
  } catch (e) {
    notify(`${from.name} can’t be put on ${to.title}: ${e instanceof Error ? e.message : String(e)}.`, 'error');
    return false;
  }
}

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * A song on a brain's card taken into the library as a score of cells and a play of it (decision 223): its folder read and
 * kept as it is, joined, each track a part.
 */
export function takeSong(page: DevicePage, from: CardSong): Promise<boolean> {
  return card.takeFolder(page, from, async (files) => {
    const tracks = tracksOf(page);
    const read = readSong(from.folder, files);
    if (!tracks) throw new Error(`${page.title} plays no songs.`);
    const joined = 'problem' in read ? read : joinSong(read.song as Song, read.clips);
    if ('problem' in read || 'problem' in joined) throw new Error(`${from.name} can’t be taken: ${'problem' in joined ? joined.problem : ''}.`);
    const song = read.song as Song;
    const left = [...joined.left];
    const taken = session.library?.pages.values() ?? [];
    const title = freeTitle(song.name?.trim() || from.name, 'processors/performances/', taken);

    await cells.refresh();
    const bytes = await midiOfText(joined.text, title, joined.seconds);
    const midi = readMidi(bytes);
    if ('problem' in midi) throw new Error(`${from.name} can’t be taken: ${midi.problem}.`);
    const score = await madeScorePages({
      dir: `scores/${slug(page.title, 'device')}`,
      title,
      bytes,
      sha256,
      source: `[[${page.name}]]`,
      about: `The song “${from.name}” as it was on ${page.title}’s card (\`${from.folder}\`): its clips the sections, its order the line that plays them.\n\n\`\`\`cells\n${joined.text}\n\`\`\``,
      taken: session.taken,
      added: now(),
      tags: ['song', 'cells'],
    });
    if ('problem' in score) throw new Error(`${from.name} can’t be taken: ${score.problem}.`);

    const outs = cabled(page, tracks);
    const voices = targets();
    const own = voices.filter((t) => t.kind === 'cells');
    const voicings: { part: string; to: string }[] = [];
    const names: Record<string, string> = {};
    const strips: { part: string; level: number; pan?: number }[] = [];
    const standIns: string[] = [];
    for (const part of scorePartsOf(midi)) {
      // (by its track's own name: a score of one part labels it otherwise)
      const voice = partVoice({ label: midi.tracks[part.track]?.name ?? part.label });
      const track = joined.tracks.find((t) => t.voices.includes(voice))?.track;
      const sound = track ? songSound(tracks, song, track) : undefined;
      if (!track || !sound) continue;
      const there = sound.instrument
        ? own.find((t) => plain(cardName(t.label, INSTRUMENT_NAME)) === plain(sound.instrument!))
        : voices.find((t) => !!t.device && !!sound.jack && outs.get(t.device) === sound.jack && t.channel === sound.channel);
      const target = there ?? voiceFor(part, own) ?? BROWSER;
      const name = trackName(track, sound.label, there ? undefined : target.label);
      if (!there) standIns.push(`${target.label} for ${sound.label} on T${track}`);
      if (Object.keys(song.controls ?? {}).some((id) => new RegExp(`^t${track}\\.k\\d$`).test(id))) left.push(`how the knobs of T${track}’s instrument are turned`);
      voicings.push({ part: part.id, to: target.id });
      names[part.id] = name;
      if (sound.level !== 1 || sound.pan) strips.push({ part: name, level: sound.level, ...(sound.pan ? { pan: sound.pan } : {}) });
    }
    const performance: Performance = { ...plainPerformance(voicings), loop: joined.loops, names, ...(strips.length ? { mix: { strips, main: [] } } : {}) };
    const at = freeName(`processors/performances/${slug(title, 'performance')}`, session.taken);
    await keep({
      say: `${title} taken from ${page.title}.`,
      creates: [...score.files.map((f) => f.path), `${at}.md`],
      write: [
        ...score.files,
        {
          path: `${at}.md`,
          data: writePage({
            frontmatter: {
              ...performanceFrontmatter(title, now(), score.name, performance, ['song'], session.layered ? 'layer' : 'play'),
              set: setYaml(Object.entries(songSettings(tracks, song)).map(([at, value]) => ({ page: page.name, at, value }))),
            },
            body: `\nHow [[${score.name}]] was played on [[${page.name}]]: a part for each of its tracks, and what they were set to there. An instrument in brackets stands in for a sound of ${page.title}’s own; sent back to it, that sound plays again.\n`,
          }),
        },
      ],
    });
    openPerformance(at);
    const said = [standIns.length ? `Here ${standIns.join(', ')}.` : '', left.length ? `Not in it: ${[...new Set(left)].join(', ')}.` : ''].filter(Boolean).join(' ');
    return `${title} is in the library as a score and a play.${said ? ` ${said}` : ''}`;
  });
}
