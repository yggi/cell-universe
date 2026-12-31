// A play sent to a brain as a song it plays alone (decision 222): each part on one of its tracks, on the instrument of
// cells it is on here, on the synth its setup cables to one of the brain's outs, or else on the brain's SAM2695 by its
// General MIDI program; its notes split into scenes (core's `splitPlay`), and the song's folder written to the card
// (`card.putSong`). What isn't in it, and what plays elsewhere than here, is said as the person is asked.
import {
  cardName,
  gmProgramFor,
  INSTRUMENT_NAME,
  isItem,
  mostAtOnce,
  pieceProblem,
  SONG_GLOBALS,
  songChannel,
  songFiles,
  songFolder,
  songJack,
  songTracks,
  splitPlay,
  forVoice,
  trackControls,
  type DevicePage,
  type LibraryPage,
  type SongTracks,
  type SongVoice,
  type SplitPart,
} from '../../../core';
import { cellsBlockOf } from '../../../core/cells/block';
import { knobMessages } from '../../../core/perform/device-knobs';
import { encodeOf, sectionsOf } from '../../../web/cells/client';
import { cells } from '../../cells.svelte';
import { devices } from '../../devices.svelte';
import { drafts } from '../../drafts.svelte';
import { notify } from '../../notify.svelte';
import { playOnVoices, type HeardVoice } from '../../perform.svelte';
import { setups } from '../../setups.svelte';
import { card } from './card.svelte';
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

    const parts: SplitPart[] = [];
    for (const part of heard.parts) {
      const { target, voicing } = part;
      if (!part.notes.length) continue;
      let voice: SongVoice | undefined;
      let instrument: string | undefined;
      let { notes } = part;
      if (target?.cells) {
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
      const controls = trackControls(tracks, voice, { level: part.level, pan: part.pan, channel: songChannel(ITS_OWN, part.drums) });
      parts.push({ name: part.name, drums: part.drums, controls, ...(instrument ? { instrument } : {}), notes });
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
      SONG_GLOBALS,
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
      files: songFiles(play.title, split, instruments),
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
