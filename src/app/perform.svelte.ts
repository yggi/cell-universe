// A score performed (decision 069): each of its parts (a track's notes on a channel) on a target of its own, a synth's
// channel, a device's drums, an instrument of cells', this browser, or none, all started on one clock as the app's one
// playback, looping round the score's length while the transport loops. Cells' parts are rendered first, each in its
// worker, so nothing starts until everything can. Which part goes where is kept in this browser by the score's page, not
// in the library: a field on the page is a change to the format, and waits on the owner (docs/questions.md).
import { forVoice, notesOfPart, scorePartsOf, writeMidi, type MidiFile, type ScorePart } from '../core';
import { throughOf } from '../web/cells/client';
import { output as audioOutput } from './audio';
import { keepJson, keptJson } from './kept';
import { playback } from './playback.svelte';
import { playParts, timed, type Part } from './player';
import { chosen, targets as declared, type AuditionTarget } from './targets.svelte';
import { lengthOf } from './through';

/** A part's target by its id, or `off`. */
export type Assignment = Readonly<Record<string, string>>;
export const OFF = 'off';

const KEY = (page: string) => `perform:${page}`;

/** The assignment kept for a score's page, each part not kept given an instrument named for its range, else the target last chosen for drums or for pitches. */
export function assignmentOf(page: string, parts: readonly ScorePart[], list: readonly AuditionTarget[] = declared()): Record<string, string> {
  const v = keptJson(KEY(page));
  const kept = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {};
  const out: Record<string, string> = {};
  for (const p of parts) {
    const k = kept[p.id];
    const first = chosen.for(p.drums, list);
    // (by its range, an instrument of the same kind named for it, where there is one: below E3 a bass, from C4 a lead, between a pad)
    const words = p.drums ? [] : p.range[1] < 52 ? [/bass/i] : p.range[0] >= 60 ? [/lead/i, /keys/i] : [/pad/i, /keys/i, /chord/i];
    const fits = list.filter((t) => t.kind === first?.kind && t.role === 'pitched');
    const named = words.map((w) => fits.find((t) => w.test(t.label))).find(Boolean);
    out[p.id] = k === OFF || list.some((t) => t.id === k) ? k! : ((named ?? first)?.id ?? OFF);
  }
  return out;
}

export const keepAssignment = (page: string, a: Assignment): void => keepJson(KEY(page), a);

/** A part's notes alone, as a file of their own. */
const partFile = (file: MidiFile, part: ScorePart): MidiFile => ({ ...file, notes: notesOfPart(file.notes, part) });

/** Plays a score's parts each through its target, together; settles once they have begun, or throws why not. */
export async function perform(file: MidiFile, assignment: Assignment, said: { key: string; title: string; page?: string }): Promise<void> {
  const list = declared();
  const parts: Part[] = [];
  const renders: Promise<Uint8Array>[] = [];
  const used: AuditionTarget[] = [];
  for (const part of scorePartsOf(file)) {
    const target = list.find((t) => t.id === assignment[part.id]);
    if (!target) continue;
    used.push(target);
    const f = partFile(file, part);
    if (target.cells) {
      const bytes = writeMidi({ ppq: f.ppq, ...(f.tempos[0] ? { micros: f.tempos[0].micros } : {}), notes: f.notes, end: file.end });
      renders.push(target.cells().then((text) => throughOf(bytes, text).then((r) => r.wav)));
      continue;
    }
    const notes = timed(f, 1, 0.5);
    const sent = target.voice ? forVoice(notes, target.voice) : target.channel ? notes.map((n) => ({ ...n, channel: target.channel! - 1 })) : notes;
    if (target.kind === 'browser') parts.push({ notes: sent });
    else {
      const out = target.output?.();
      if (!out) throw new Error(`${target.group} is not plugged in.`);
      parts.push({ notes: sent, output: out });
    }
  }
  if (!used.length) throw new Error('Every part is off.');
  playback.prepare(said.key);
  try {
    const { context } = audioOutput();
    const wavs = await Promise.all(renders);
    const buffers = await Promise.all(wavs.map((w) => context.decodeAudioData(w.slice().buffer as ArrayBuffer)));
    if (playback.preparing !== said.key) return; // stopped while it rendered
    const where = [...new Set(used.map((t) => (t.kind === 'browser' ? 'this browser' : t.kind === 'cells' ? 'cells' : t.group)))].join(', ');
    playParts(parts, { ...said, kind: 'performance', through: `${used.length} part${used.length === 1 ? '' : 's'} on ${where}` }, lengthOf(file), buffers);
  } finally {
    if (playback.preparing === said.key) playback.prepare(null);
  }
}
