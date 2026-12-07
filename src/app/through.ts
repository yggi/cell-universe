// A score heard through a target (decisions 052, 067 and 068), the one way every view plays notes: an instrument of
// cells' renders it in cells' worker and the app's output plays the recording; a device's voice is sent the notes on its
// channel, drums on its keys; this browser's synth plays them as written. Each is the app's one playback, said by what it
// plays and where, looping round the score's own length while the transport loops.
import { forVoice, secondsAt, writeMidi, type MidiFile } from '../core';
import { throughOf } from '../web/cells/client';
import { play as playWav } from './audio';
import { playback } from './playback.svelte';
import { play, timed } from './player';
import type { AuditionTarget } from './targets.svelte';

export interface Through {
  /** Who plays it, so its button knows (a page's name, or a view's own key). */
  readonly key: string;
  readonly title: string;
  readonly page?: string;
  /** Octaves up or down, drums (channel 10) kept on their keys. */
  readonly octave?: number;
  /** 1 is as written. */
  readonly tempo?: number;
  /** 0.5 is straight. */
  readonly swing?: number;
}

/** A score moved by octaves, drums kept. */
export function moved(file: MidiFile, octave: number): MidiFile {
  if (!octave) return file;
  return { ...file, notes: file.notes.map((n) => (n.channel === 9 ? n : { ...n, key: Math.max(0, Math.min(127, n.key + 12 * octave)) })) };
}

/** Where a score's length lies, in seconds: its end, at the tempo given. */
export const lengthOf = (file: MidiFile, tempo = 1): number => secondsAt(file, file.end) / tempo;

/** Says where a target is heard, for the transport. */
export const said = (t: AuditionTarget): string => (t.kind === 'browser' ? 'this browser' : t.kind === 'cells' ? `${t.label} (cells)` : `${t.group} ${t.label}`);

/** Plays a score through a target as the app's one playback; settles once it has begun (a render first, where it is one). */
export async function playThrough(file: MidiFile, target: AuditionTarget, how: Through): Promise<void> {
  const f = moved(file, how.octave ?? 0);
  const tempo = how.tempo ?? 1;
  const say = { key: how.key, title: how.title, through: said(target), ...(how.page ? { page: how.page } : {}) };
  if (target.cells) {
    playback.prepare(how.key);
    try {
      const bytes = writeMidi({ ppq: f.ppq, ...(f.tempos[0] ? { micros: Math.round(f.tempos[0].micros / tempo) } : {}), notes: f.notes, end: f.end });
      const r = await throughOf(bytes, await target.cells());
      if (playback.preparing !== how.key) return; // stopped, or another began, while it rendered
      await playWav(r.wav, 0, { ...say, kind: 'render', lap: lengthOf(f, tempo) });
    } finally {
      if (playback.preparing === how.key) playback.prepare(null);
    }
    return;
  }
  const notes = timed(f, tempo, how.swing ?? 0.5);
  const voice = target.voice;
  const sent = voice ? forVoice(notes, voice) : target.channel ? notes.map((n) => ({ ...n, channel: target.channel! - 1 })) : notes;
  const out = target.kind === 'browser' ? undefined : target.output?.();
  if (target.kind !== 'browser' && !out) throw new Error(`${target.group} is not plugged in.`);
  play(sent, out, { ...say, kind: 'notes' }, lengthOf(f, tempo));
}
