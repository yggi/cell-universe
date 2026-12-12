/**
 * A score's notes edited on its roll (#235 item 3): a note added on a sixteenth or taken away, and the file written back
 * with every other event of every track as it was (its name, tempos, meters, controllers, program changes, SysEx), so an
 * edit changes the notes alone. Beside the drum grid's whole-file writer (decision 118), which only knows one track of
 * drums. Pure.
 */
import { secondsAt, swing, type MidiFile, type MidiNote } from './smf';

/** A note as written: its part (`track`, `channel`), key, velocity, start and length in ticks. */
export type NoteToWrite = Pick<MidiNote, 'track' | 'channel' | 'key' | 'velocity' | 'tick' | 'ticks'>;

/**
 * The sixteenth a time on the roll falls in, as a tick: the last step drawn at or before it, so a note added there is
 * under the tap. The roll's seconds are the file's own through its tempo changes, swung by `swingAmount` and divided by
 * `tempo`, as the score is played.
 */
export function stepAt(file: Pick<MidiFile, 'ppq' | 'tempos'>, seconds: number, tempo = 1, swingAmount = 0.5): number {
  const step = file.ppq / 4;
  const shown = (tick: number) => secondsAt(file, swing(tick, file.ppq, swingAmount)) / tempo;
  // the straight tick at that time, then the steps around it (swing moves a step by less than one)
  const target = seconds * tempo;
  let lo = 0;
  let hi = Math.max(step, file.ppq);
  while (secondsAt(file, hi) < target) hi *= 2;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (secondsAt(file, mid) < target) lo = mid;
    else hi = mid;
  }
  const near = Math.round(lo / step);
  let found = 0;
  for (let s = Math.max(0, near - 2); s <= near + 2; s++) if (shown(s * step) <= seconds + 1e-9) found = s;
  return found * step;
}

/** The notes with one added, in the order a read gives them (by tick, then key). */
export function withNote(notes: readonly NoteToWrite[], note: NoteToWrite): NoteToWrite[] {
  return [...notes, note].sort((a, b) => a.tick - b.tick || a.key - b.key);
}

/** The notes without the one at `index`. */
export const withoutNote = <N>(notes: readonly N[], index: number): N[] => notes.filter((_, i) => i !== index);

/**
 * A MIDI file with its notes replaced by `notes`, each in its track: every other event kept where it was, as it was
 * written (running status spelled out), each track's end at its old end or its last note's, whichever is later; the
 * header kept, its format and division too. A note whose track the file lacks goes in its last.
 */
export function withNotes(bytes: Uint8Array, notes: readonly NoteToWrite[]): Uint8Array | { readonly problem: string } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 14 || tag(0) !== 'MThd') return { problem: 'not a MIDI file: no MThd header' };
  const header = bytes.subarray(0, 8 + view.getUint32(4));
  const count = view.getUint16(10);
  type Event = { tick: number; order: number; data: readonly number[] };
  const tracks: { events: Event[]; end: number }[] = [];
  const others: Uint8Array[] = [];
  let at = header.length;
  while (at + 8 <= bytes.length) {
    const id = tag(at);
    const length = view.getUint32(at + 4);
    const start = at + 8;
    const stop = Math.min(bytes.length, start + length);
    at = start + length;
    if (id !== 'MTrk' || tracks.length >= count) {
      // (an unknown chunk, or one past the header's count, kept after the tracks)
      others.push(bytes.subarray(start - 8, stop));
      continue;
    }
    const events: Event[] = [];
    let p = start;
    let tick = 0;
    let status = 0;
    const vlq = () => {
      let v = 0;
      for (let i = 0; i < 4 && p < stop; i++) {
        const b = bytes[p++]!;
        v = (v << 7) | (b & 0x7f);
        if (!(b & 0x80)) break;
      }
      return v;
    };
    while (p < stop) {
      tick += vlq();
      let b = bytes[p]!;
      if (b & 0x80) p++;
      else if (status) b = status;
      else return { problem: `track ${tracks.length}: data with no status at byte ${p}` };
      if (b === 0xff) {
        const from = p - 1;
        const type = bytes[p++]!;
        const len = vlq();
        p += len;
        if (type === 0x2f) break;
        events.push({ tick, order: 0, data: [...bytes.subarray(from, p)] });
        continue;
      }
      if (b === 0xf0 || b === 0xf7) {
        const from = p - 1;
        const len = vlq();
        p += len;
        events.push({ tick, order: 0, data: [...bytes.subarray(from, p)] });
        continue;
      }
      status = b;
      const kind = b & 0xf0;
      const d1 = bytes[p++] ?? 0;
      const two = !(kind === 0xc0 || kind === 0xd0);
      const d2 = two ? (bytes[p++] ?? 0) : 0;
      if (kind === 0x90 || kind === 0x80) continue; // notes: written anew below
      events.push({ tick, order: 0, data: two ? [b, d1, d2] : [b, d1] });
    }
    tracks.push({ events, end: tick });
  }
  if (!tracks.length) return { problem: 'no MTrk chunk' };
  for (const n of notes) {
    const t = tracks[Math.max(0, Math.min(tracks.length - 1, n.track))]!;
    const ch = n.channel & 0x0f;
    const key = Math.max(0, Math.min(127, Math.round(n.key)));
    const on = Math.max(0, Math.round(n.tick));
    const off = on + Math.max(1, Math.round(n.ticks));
    t.events.push({ tick: on, order: 2, data: [0x90 | ch, key, Math.max(1, Math.min(127, Math.round(n.velocity)))] });
    t.events.push({ tick: off, order: 1, data: [0x80 | ch, key, 0] });
    t.end = Math.max(t.end, off);
  }
  const chunks = tracks.map((t) => {
    // (a stable sort: events of one tick keep the order they were written in, offs before ons)
    const events = t.events.map((e, i) => ({ ...e, i })).sort((a, b) => a.tick - b.tick || a.order - b.order || a.i - b.i);
    const body: number[] = [];
    let now = 0;
    for (const e of events) {
      body.push(...vlqOf(e.tick - now), ...e.data);
      now = e.tick;
    }
    body.push(...vlqOf(Math.max(0, t.end - now)), 0xff, 0x2f, 0);
    const out = new Uint8Array(8 + body.length);
    out.set([0x4d, 0x54, 0x72, 0x6b], 0);
    new DataView(out.buffer).setUint32(4, body.length);
    out.set(body, 8);
    return out;
  });
  const parts = [header, ...chunks, ...others];
  const out = new Uint8Array(parts.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of parts) (out.set(c, o), (o += c.length));
  return out;
}

/** A number as a MIDI variable-length quantity: seven bits a byte, the high bit set on all but the last. */
function vlqOf(n: number): number[] {
  const out = [n & 0x7f];
  for (let v = n >>> 7; v > 0; v >>>= 7) out.unshift((v & 0x7f) | 0x80);
  return out;
}
