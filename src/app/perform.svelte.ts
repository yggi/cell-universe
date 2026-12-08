// A score performed (decision 069), the one way a score is played: each of its parts (a track's notes on a channel) on
// as many voices as the person gives it (a device's voice, an instrument of cells', this browser), each voice moved by
// semitones of its own, the whole moved, at a tempo and a swing, looping or not; started on one clock as the app's one
// playback (decision 067), cells' voices rendered first. What a score's page was last performed as is kept in this
// browser; a performance worth keeping is a page of its own, engine `perform`, kept and sent like a mixer's preset.
import {
  forVoice,
  freeName,
  notesOfPart,
  performanceFrontmatter,
  performanceOf,
  plainPerformance,
  scorePartsOf,
  secondsAt,
  slug,
  writePage,
  isItem,
  PEAK_BLOCK,
  peaksOfWav,
  samplePages,
  PERFORM_ENGINE,
  PERFORMANCE_TAG,
  type ItemPage,
  type MidiFile,
  type Performance,
  type ScorePart,
  type YamlValue,
} from '../core';
import { knobCellOf, performancePiece, voiceLine, type CellsVoice } from '../core/cells/perform';
import { instrumentOf } from '../core/cells/through';
import { panelOfPage, performOf, type Sounds } from '../web/cells/client';
import { playLive, type LivePiece } from '../web/cells/live';
import { sha256 } from '../web/codec';
import { keepPeaks } from '../web/peaks';
import { output as audioOutput } from './audio';
import { clocks, scoreBpm } from './clock.svelte';
import { keep, type Plan } from './changes.svelte';
import { soundsFor } from './cells-sounds';
import { keepJson, keptJson } from './kept';
import { playback } from './playback.svelte';
import { playParts, timed, type Part } from './player';
import { everyPage } from './remotes.svelte';
import { route } from './route.svelte';
import { now, session } from './session.svelte';
import { chosen, targets as declared, type AuditionTarget } from './targets.svelte';

/** The voice a part is first given: an instrument named for its range of the kind last chosen, else the target last chosen for drums or for pitches. */
export function voiceFor(part: ScorePart, list: readonly AuditionTarget[] = declared()): AuditionTarget | undefined {
  const first = chosen.for(part.drums, list);
  // (below E3 a bass, from C4 a lead, between a pad)
  const words = part.drums ? [] : part.range[1] < 52 ? [/bass/i] : part.range[0] >= 60 ? [/lead/i, /keys/i] : [/pad/i, /keys/i, /chord/i];
  const fits = list.filter((t) => t.kind === first?.kind && t.role === 'pitched');
  return words.map((w) => fits.find((t) => w.test(t.label))).find(Boolean) ?? first;
}

/** Every part on the voice first given it. */
export const defaultPerformance = (parts: readonly ScorePart[], list: readonly AuditionTarget[] = declared()): Performance =>
  plainPerformance(parts.flatMap((p) => (voiceFor(p, list) ? [{ part: p.id, to: voiceFor(p, list)!.id }] : [])));

/** Every part on one voice (an audition: a score heard on the voice its page is). */
export const allOn = (parts: readonly ScorePart[], to: AuditionTarget, transpose = 0): Performance => ({
  ...plainPerformance(parts.map((p) => ({ part: p.id, to: to.id }))),
  transpose,
});

const KEY = (page: string) => `performance:${page}`;

/** What a score's page was last performed as in this browser, its voices still declared; else each part on its first voice. */
export function lastPerformance(page: string, parts: readonly ScorePart[], list: readonly AuditionTarget[] = declared()): Performance {
  const kept = keptJson(KEY(page));
  if (kept && typeof kept === 'object') {
    const p = performanceOf({ parameters: kept as Record<string, unknown> });
    const ids = new Set(parts.map((x) => x.id));
    const voicings = p.voicings.filter((v) => ids.has(v.part));
    if (voicings.length || p.voicings.length === 0) return { ...p, voicings };
  }
  return defaultPerformance(parts, list);
}

export const keepPerformance = (page: string, p: Performance): void => keepJson(KEY(page), performanceFrontmatter('', '', page, p).parameters);

/** The performances kept of a score, by title. */
export const performancesOf = (score: string): ItemPage[] =>
  everyPage()
    .filter((p): p is ItemPage => isItem(p as ItemPage) && p.kind === 'processor' && (p as ItemPage).engine === PERFORM_ENGINE)
    .filter((p) => !!p.source && 'page' in p.source && p.source.page === score)
    .sort((a, b) => a.title.localeCompare(b.title));

/** Where a performance of a score is kept and what is written there: a page beside the score's processors. */
export function performancePlan(score: ItemPage, p: Performance, title: string): { readonly at: string; readonly plan: Plan } {
  const name = title.trim() || `${score.title}, performed`;
  const at = freeName(`processors/performances/${slug(name, 'performance')}`, (n) => !!session.library?.pages.has(n));
  return {
    at,
    plan: {
      say: `Kept ${name}: ${p.voicings.length} voice${p.voicings.length === 1 ? '' : 's'} over ${score.title}.`,
      write: [
        {
          path: `${at}.md`,
          data: writePage({ frontmatter: performanceFrontmatter(name, now(), score.name, p), body: `\nHow [[${score.name}]] is performed: each part on its voices.\n` }),
        },
      ],
    },
  };
}

/** A performance kept as a page beside the score's processors; its page's name. */
export async function savePerformance(score: ItemPage, p: Performance, title: string): Promise<string | undefined> {
  let at: string | undefined;
  await session.task('Keeping a performance…', async () => {
    const made = performancePlan(score, p, title);
    at = made.at;
    await keep(made.plan);
  });
  return at;
}

/** A kept performance changed to this one, its title and its page's prose kept. */
export async function updatePerformance(page: ItemPage, score: string, p: Performance): Promise<void> {
  const added = typeof page.meta.added === 'string' ? page.meta.added : now();
  await session.task('Keeping the performance…', async () => {
    await keep({
      say: `${page.title} kept as it plays now.`,
      write: [
        {
          path: `${page.name}.md`,
          data: writePage({
            frontmatter: { ...(page.meta as Record<string, YamlValue>), ...performanceFrontmatter(page.title, added, score, p), tags: [...page.tags] },
            body: page.body,
          }),
        },
      ],
    });
  });
}

export const openPerformance = (name: string): void => route.go('processors', name);

/** Where a score's length lies, in seconds: its end, at the tempo given. */
const lengthOf = (file: MidiFile, tempo = 1): number => secondsAt(file, file.end) / tempo;

/** A part's notes alone, as a file of their own. */
const partFile = (file: MidiFile, part: ScorePart): MidiFile => ({ ...file, notes: notesOfPart(file.notes, part) });
const moved = (f: MidiFile, by: number): MidiFile => (by ? { ...f, notes: f.notes.map((n) => (n.channel === 9 ? n : { ...n, key: Math.max(0, Math.min(127, n.key + by)) })) } : f);

/** Says where a performance is heard, for the transport. */
function where(used: readonly AuditionTarget[]): string {
  const places = [...new Set(used.map((t) => (t.kind === 'browser' ? 'this browser' : t.kind === 'cells' ? `${t.label}` : `${t.group} ${t.label}`)))];
  return places.length <= 2 ? places.join(' and ') : `${places.length} voices`;
}

/** A performance's voices on instruments of cells, as cells takes them (decision 105): each part moved, on its instrument's id, a kit's parts its drums. */
interface CellsVoicing {
  readonly voices: CellsVoice[];
  /** Each voice's place among the performance's voicings, and whether its instrument plays recordings. */
  readonly of: number[];
  readonly recorded: boolean[];
  readonly pages: { name: string; text: string }[];
  readonly sounds: Record<string, Uint8Array>;
  readonly problems: string[];
}

/** Whether cells' live shell plays a host's recordings (yggi/cells#1097); until it does, a voice that plays them is rendered beside it. */
const SHELL_HEARS_SOUNDS = false;

async function cellsVoice(into: CellsVoicing, at: number, target: AuditionTarget, f: MidiFile, knobs: Readonly<Record<string, number>> | undefined): Promise<void> {
  const text = await target.cells!();
  const instrument = instrumentOf(text);
  if (!instrument) return void into.problems.push(`${target.label} names no instrument of cells.`);
  const { sounds, problems } = await soundsFor(text);
  if (!into.pages.some((x) => x.name === target.id)) {
    into.pages.push({ name: target.id, text });
    Object.assign(into.sounds, sounds);
    into.problems.push(...problems);
  }
  const drums = target.role === 'drums';
  // (a kit's members, read by cells, so a drum it lacks is lent by cells' kit wherever the piece is written)
  const members = drums ? ((await panelOfPage(target.id, text).catch(() => null))?.members ?? undefined) : undefined;
  into.voices.push({ notes: f.notes, instrument, drums, ...(knobs ? { knobs } : {}), ...(members ? { members } : {}) });
  into.of.push(at);
  into.recorded.push(Object.keys(sounds).length > 0);
}

/** A performance's parts sorted: those a device or this browser plays, timed, and those cells renders, as one piece. */
async function voicesOf(file: MidiFile, p: Performance) {
  const list = declared();
  const parts = scorePartsOf(file);
  const out: Part[] = [];
  const used: AuditionTarget[] = [];
  const cellsVoices: CellsVoicing = { voices: [], of: [], recorded: [], pages: [], sounds: {}, problems: [] };
  for (const [at, v] of p.voicings.entries()) {
    const part = parts.find((x) => x.id === v.part);
    const target = list.find((t) => t.id === v.to);
    if (!part || !target) continue;
    used.push(target);
    const f = moved(partFile(file, part), p.transpose + (v.transpose ?? 0));
    if (target.cells) {
      await cellsVoice(cellsVoices, at, target, f, v.knobs);
      continue;
    }
    const notes = timed(f, p.tempo, p.swing);
    const sent = target.voice ? forVoice(notes, target.voice) : target.channel ? notes.map((n) => ({ ...n, channel: target.channel! - 1 })) : notes;
    if (target.kind === 'browser') out.push({ notes: sent });
    else {
      const o = target.output?.();
      if (!o) throw new Error(`${target.group} is not plugged in.`);
      out.push({ notes: sent, output: o });
    }
  }
  return { out, used, cellsVoices };
}

/** The cells voices rendered by cells as one piece, at the performance's tempo; for `seconds`, or cells' own window. */
function renderVoices(file: MidiFile, p: Performance, c: CellsVoicing, title: string, seconds?: number) {
  const micros = Math.round((file.tempos[0]?.micros ?? 500000) / p.tempo);
  // (a snapshot: a voice's knobs are the view's state, which a worker's message can't clone)
  const performance = $state.snapshot({ ppq: file.ppq, micros, ...(file.meters[0] ? { meter: file.meters[0] } : {}), end: file.end, title, voices: c.voices });
  return performOf(performance, c.pages, seconds, c.sounds as Sounds);
}

/** The voices of cells of a performance whose indices are `which`, as a voicing of their own. */
const some = (c: CellsVoicing, which: readonly number[]): CellsVoicing => ({
  ...c,
  voices: which.map((i) => c.voices[i]!),
  of: which.map((i) => c.of[i]!),
  recorded: which.map((i) => c.recorded[i]!),
});

/** The piece a performance's voices of cells play live: round and round, its knobs those of `p`. */
function livePiece(file: MidiFile, p: Performance, c: CellsVoicing, title: string) {
  const micros = Math.round((file.tempos[0]?.micros ?? 500000) / p.tempo);
  const voices = c.voices.map((v, i) => {
    const knobs = p.voicings[c.of[i]!]?.knobs;
    return { notes: v.notes, instrument: v.instrument, drums: v.drums, ...(v.members ? { members: v.members } : {}), ...(knobs ? { knobs: { ...knobs } } : {}) };
  });
  return performancePiece({ ppq: file.ppq, micros, ...(file.meters[0] ? { meter: file.meters[0] } : {}), end: file.end, title, voices, endless: true });
}

/** What plays live now: the performance's key, the piece, and how its voicings are its lines (#156). */
let live: { readonly key: string; readonly piece: LivePiece; rebuild(p: Performance): string | null; line(voicing: number): string | undefined } | null = null;

/**
 * A knob of a voicing turned while its performance plays live (#156): turned in place where cells moves it live, else
 * the piece written anew and swapped in on its beat; false where it doesn't play live (it plays again as changed).
 */
export async function turnLive(key: string, p: Performance, voicing: number, knob: string, value: number, moves: boolean): Promise<boolean> {
  const now = live;
  const line = now?.key === key ? now.line(voicing) : undefined;
  if (!now || !line) return false;
  if (moves && (await now.piece.knob(knobCellOf(line, knob), value))) return true;
  const text = now.rebuild(p);
  return text !== null && now.piece.load(text);
}

/** Whether a performance plays live now, by its key. */
export const playsLive = (key: string): boolean => live?.key === key;

/** Plays a score as performed, every voice together; settles once it has begun, or throws why not. */
export async function perform(file: MidiFile, performed: Performance, said: { key: string; title: string; page?: string }): Promise<void> {
  const p = followed(file, performed);
  const { out, used, cellsVoices } = await voicesOf(file, p);
  if (!used.length) throw new Error(p.voicings.length ? 'None of its voices is here: a device not plugged in, or an instrument gone.' : 'No part has a voice.');
  playback.prepare(said.key);
  let piece: LivePiece | null = null;
  try {
    const { context, node } = audioOutput();
    void context.resume();
    // the voices of cells live, on cells' shell (#156); one that plays recordings rendered beside it until the shell hears them
    const all = cellsVoices.voices.map((_, i) => i);
    const liveOnes = all.filter((i) => SHELL_HEARS_SOUNDS || !cellsVoices.recorded[i]);
    const renderOnes = all.filter((i) => !liveOnes.includes(i));
    const liveVoices = some(cellsVoices, liveOnes);
    const written = liveOnes.length ? livePiece(file, p, liveVoices, said.title) : null;
    if (written && 'problem' in written) throw new Error(written.problem);
    const lap = written ? written.lap : lengthOf(file, p.tempo);
    const renderVoicing = some(cellsVoices, renderOnes);
    const wavs = renderOnes.length ? [(await renderVoices(file, p, renderVoicing, said.title, lap)).wav] : [];
    const buffers = await Promise.all(wavs.map((w) => context.decodeAudioData(w.slice().buffer as ArrayBuffer)));
    if (playback.preparing !== said.key) return; // stopped while it rendered
    if (written) {
      piece = await playLive({ text: written.text, pages: cellsVoices.pages, sounds: cellsVoices.sounds, context, destination: node });
      if (playback.preparing !== said.key) return piece.close(); // stopped while it started
      const lines = new Map(liveVoices.of.map((v, i) => [v, voiceLine(i)]));
      const it = piece;
      live = {
        key: said.key,
        piece: it,
        line: (v) => lines.get(v),
        rebuild: (next) => {
          const r = livePiece(file, { ...p, voicings: next.voicings }, liveVoices, said.title);
          return 'problem' in r ? null : r.text;
        },
      };
    }
    const it = piece;
    const playing = playParts(
      out,
      { ...said, kind: 'performance', through: where(used), loop: p.loop },
      lap,
      buffers,
      scoreBpm(file.tempos[0]?.micros, p.tempo),
      it
        ? {
            start: it.start,
            close: () => {
              it.close();
              if (live?.piece === it) live = null;
            },
          }
        : undefined,
    );
    piece = null;
    // a device leading: its tempo followed while it plays (decision 106), a part cells renders keeping it where it began
    const began = clocks.leading()?.bpm;
    if (began && !buffers.length && !it) void playing.ended.then(clocks.onTempo((bpm) => playback.retempo(said.key, bpm / began)));
  } finally {
    piece?.close();
    if (playback.preparing === said.key) playback.prepare(null);
  }
}

/**
 * A performance's voices of cells rendered to a recording (decision 105), headless and whole: its length at its tempo,
 * the rest rings out; a part on a device or this browser isn't in it, and the note says which. Its source is the score.
 */
export async function renderPerformance(file: MidiFile, p: Performance, score: string, title: string): Promise<string | undefined> {
  let at: string | undefined;
  await session.task(`Rendering ${title}…`, async () => {
    const { used, cellsVoices } = await voicesOf(file, { ...p, loop: false });
    if (!cellsVoices.voices.length) throw new Error('No voice of it is an instrument of cells: only those render.');
    const left = used.filter((t) => !t.cells).map((t) => `${t.group} ${t.label}`);
    const r = await renderVoices(file, p, cellsVoices, title, lengthOf(file, p.tempo));
    const said = [...cellsVoices.problems, ...r.diagnostics];
    const got = await samplePages(
      { name: `${title}.wav`, bytes: r.wav },
      {
        dir: 'recordings/rendered',
        sha256,
        added: now(),
        tags: ['rendered', 'cells', PERFORMANCE_TAG],
        title,
        source: `[[${score}]]`,
        note: `[[${score}]] performed on instruments of cells and rendered by cells: ${r.seconds.toFixed(2)} s, peak ${r.peakDb.toFixed(1)} dBFS.${left.length ? ` Left out, played elsewhere: ${[...new Set(left)].join(', ')}.` : ''}${said.length ? ` cells said: ${said.slice(0, 5).join('; ')}.` : ''}`,
        taken: session.taken,
      },
    );
    if ('problem' in got) throw new Error(got.problem);
    const peaks = peaksOfWav(r.wav);
    if (!('problem' in peaks) && peaks.block === PEAK_BLOCK) await keepPeaks(session.store!, got.hash, peaks);
    await keep({ say: `${title} rendered: ${r.seconds.toFixed(2)} s.`, write: got.files });
    at = got.files[1]!.path.replace(/\.md$/, '');
  });
  return at;
}

/** A performance at the leader's tempo while a device leads and is heard with one (decision 080), else as it is. */
export function followed(file: MidiFile, p: Performance): Performance {
  const bpm = clocks.leading()?.bpm;
  return bpm ? { ...p, tempo: bpm / scoreBpm(file.tempos[0]?.micros) } : p;
}

/**
 * A performance armed to start on the leader's Start (or Continue) and stop on its Stop, while a device leads
 * (decision 080): one at a time, by its key; arming another disarms it.
 */
class Armed {
  key = $state<string | null>(null);
  #off: (() => void) | null = null;

  arm(file: MidiFile, p: Performance, said: { key: string; title: string; page?: string }, failed: (why: string) => void): void {
    this.disarm();
    this.key = said.key;
    this.#off = clocks.onRun((what) => {
      if (what === 'stop') {
        if (playback.playing(said.key)) playback.stop();
        return;
      }
      if (!playback.playing(said.key)) perform(file, p, said).catch((e: unknown) => failed(e instanceof Error ? e.message : String(e)));
    });
  }

  disarm(): void {
    this.#off?.();
    this.#off = null;
    this.key = null;
  }
}

export const armed = new Armed();
