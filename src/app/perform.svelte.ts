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
  writeMidi,
  writePage,
  isItem,
  PERFORM_ENGINE,
  type ItemPage,
  type MidiFile,
  type Performance,
  type ScorePart,
  type YamlValue,
} from '../core';
import { throughOf } from '../web/cells/client';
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

/** Plays a score as performed, every voice together; settles once it has begun, or throws why not. */
export async function perform(file: MidiFile, performed: Performance, said: { key: string; title: string; page?: string }): Promise<void> {
  const p = followed(file, performed);
  const list = declared();
  const parts = scorePartsOf(file);
  const out: Part[] = [];
  const renders: Promise<Uint8Array>[] = [];
  const used: AuditionTarget[] = [];
  for (const v of p.voicings) {
    const part = parts.find((x) => x.id === v.part);
    const target = list.find((t) => t.id === v.to);
    if (!part || !target) continue;
    used.push(target);
    const f = moved(partFile(file, part), p.transpose + (v.transpose ?? 0));
    if (target.cells) {
      const micros = f.tempos[0] ? Math.round(f.tempos[0].micros / p.tempo) : undefined;
      const bytes = writeMidi({ ppq: f.ppq, ...(micros ? { micros } : {}), notes: f.notes, end: file.end });
      renders.push(target.cells().then(async (text) => (await throughOf(bytes, text, undefined, (await soundsFor(text)).sounds)).wav));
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
  if (!used.length) throw new Error(p.voicings.length ? 'None of its voices is here: a device not plugged in, or an instrument gone.' : 'No part has a voice.');
  playback.setLoop(p.loop);
  playback.prepare(said.key);
  try {
    const { context } = audioOutput();
    const wavs = await Promise.all(renders);
    const buffers = await Promise.all(wavs.map((w) => context.decodeAudioData(w.slice().buffer as ArrayBuffer)));
    if (playback.preparing !== said.key) return; // stopped while it rendered
    playParts(out, { ...said, kind: 'performance', through: where(used) }, lengthOf(file, p.tempo), buffers, scoreBpm(file.tempos[0]?.micros, p.tempo));
  } finally {
    if (playback.preparing === said.key) playback.prepare(null);
  }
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
