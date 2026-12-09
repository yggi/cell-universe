/**
 * A Standard MIDI File read (the MIDI Association's SMF 1.0: `MThd`, then `MTrk` chunks of delta-timed events, running
 * status, meta and SysEx events skipped by their lengths): its notes with their times, its tempo and meter changes, its
 * tracks' names. Pure. What a score page records and the app plays.
 */
import type { MidiFacts } from '../format/library';

export interface MidiNote {
  readonly track: number;
  /** 0–15; 9 is General MIDI's drums. */
  readonly channel: number;
  readonly key: number;
  readonly velocity: number;
  readonly tick: number;
  /** Length in ticks; a note never released lasts to its track's end. */
  readonly ticks: number;
}

/** A controller or a program change of a track (cells' `ccN=` and `program=`, decision 132): its message as written. */
export interface MidiControl {
  readonly track: number;
  readonly channel: number;
  readonly tick: number;
  /** The message: a control change (0xB0, 0–119 a controller, never a channel mode message) or a program change (0xC0). */
  readonly data: readonly number[];
}

export interface Tempo {
  readonly tick: number;
  /** Microseconds a quarter note. */
  readonly micros: number;
}

export interface Meter {
  readonly tick: number;
  readonly numerator: number;
  readonly denominator: number;
}

export interface MidiFile {
  readonly format: number;
  /** Ticks a quarter note. A file timed in SMPTE frames is read as 120 BPM at frames × ticks a second. */
  readonly ppq: number;
  readonly tracks: readonly { readonly name?: string; readonly notes: number }[];
  readonly notes: readonly MidiNote[];
  /** Its controllers and program changes in tick order, where it has any (decision 132). */
  readonly controls?: readonly MidiControl[];
  /** Tempo changes in tick order, the first at tick 0 (120 BPM when the file names none). */
  readonly tempos: readonly Tempo[];
  readonly meters: readonly Meter[];
  /** The last event's tick. */
  readonly end: number;
}

export function readMidi(bytes: Uint8Array): MidiFile | { readonly problem: string } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 14 || tag(0) !== 'MThd') return { problem: 'not a MIDI file: no MThd header' };
  const headerLength = view.getUint32(4);
  const format = view.getUint16(8);
  const count = view.getUint16(10);
  const division = view.getUint16(12);
  let ppq = division;
  let smpte = false;
  if (division & 0x8000) {
    const fps = 256 - (division >> 8);
    ppq = (fps === 29 ? 29.97 : fps) * (division & 0xff) * 0.5; // ticks a second, as 120 BPM's quarter is half a second
    smpte = true;
  }
  if (!ppq) return { problem: 'a division of 0 ticks' };

  const notes: MidiNote[] = [];
  const controls: MidiControl[] = [];
  const tempos: Tempo[] = [];
  const meters: Meter[] = [];
  const tracks: { name?: string; notes: number }[] = [];
  let end = 0;
  let at = 8 + headerLength;
  for (let t = 0; t < count && at + 8 <= bytes.length;) {
    const id = tag(at);
    const length = view.getUint32(at + 4);
    const start = at + 8;
    const stop = Math.min(bytes.length, start + length);
    at = start + length;
    if (id !== 'MTrk') continue;
    const track = t++;
    let p = start;
    let tick = 0;
    let status = 0;
    let name: string | undefined;
    let count = 0;
    const open = new Map<number, { tick: number; velocity: number }[]>();
    const vlq = () => {
      let v = 0;
      for (let i = 0; i < 4 && p < stop; i++) {
        const b = bytes[p++]!;
        v = (v << 7) | (b & 0x7f);
        if (!(b & 0x80)) break;
      }
      return v;
    };
    const close = (channel: number, key: number, at: number) => {
      const k = channel * 128 + key;
      const held = open.get(k);
      const on = held?.shift();
      if (!on) return;
      notes.push({ track, channel, key, velocity: on.velocity, tick: on.tick, ticks: at - on.tick });
      count++;
    };
    while (p < stop) {
      tick += vlq();
      let b = bytes[p]!;
      if (b & 0x80) p++;
      else if (status) b = status;
      else return { problem: `track ${track}: data with no status at byte ${p}` };
      if (b === 0xff) {
        const type = bytes[p++]!;
        const len = vlq();
        const data = bytes.subarray(p, p + len);
        p += len;
        if (type === 0x03 && name === undefined) name = new TextDecoder().decode(data).trim();
        else if (type === 0x51 && len >= 3) tempos.push({ tick, micros: (data[0]! << 16) | (data[1]! << 8) | data[2]! });
        else if (type === 0x58 && len >= 2) meters.push({ tick, numerator: data[0]!, denominator: 2 ** data[1]! });
        else if (type === 0x2f) break;
        continue;
      }
      if (b === 0xf0 || b === 0xf7) {
        const len = vlq(); // (read first: `p += vlq()` would add to p as it was before the length)
        p += len;
        continue;
      }
      status = b;
      const kind = b & 0xf0;
      const channel = b & 0x0f;
      const d1 = bytes[p++] ?? 0;
      const d2 = kind === 0xc0 || kind === 0xd0 ? 0 : (bytes[p++] ?? 0);
      if (kind === 0x90 && d2 > 0) {
        const k = channel * 128 + d1;
        open.set(k, [...(open.get(k) ?? []), { tick, velocity: d2 }]);
      } else if (kind === 0x80 || (kind === 0x90 && d2 === 0)) close(channel, d1, tick);
      else if (kind === 0xb0 && d1 < 120) controls.push({ track, channel, tick, data: [b, d1, d2] });
      else if (kind === 0xc0) controls.push({ track, channel, tick, data: [b, d1] });
    }
    for (const [k, held] of open)
      for (const on of held) (notes.push({ track, channel: k >> 7, key: k & 127, velocity: on.velocity, tick: on.tick, ticks: tick - on.tick }), count++);
    end = Math.max(end, tick);
    tracks.push({ ...(name ? { name } : {}), notes: count });
  }
  if (!tracks.length) return { problem: 'no MTrk chunk' };
  tempos.sort((a, b) => a.tick - b.tick);
  if (smpte || !tempos.length || tempos[0]!.tick > 0) tempos.unshift({ tick: 0, micros: 500000 });
  meters.sort((a, b) => a.tick - b.tick);
  notes.sort((a, b) => a.tick - b.tick || a.key - b.key);
  controls.sort((a, b) => a.tick - b.tick);
  return { format, ppq, tracks, notes, ...(controls.length ? { controls } : {}), tempos: smpte ? [tempos[0]!] : tempos, meters, end };
}

/** Seconds at a tick, through the file's tempo changes. */
export function secondsAt(file: Pick<MidiFile, 'ppq' | 'tempos'>, tick: number): number {
  let seconds = 0;
  let from = 0;
  let micros = file.tempos[0]?.micros ?? 500000;
  for (const t of file.tempos) {
    if (t.tick >= tick) break;
    seconds += ((t.tick - from) * micros) / file.ppq / 1e6;
    from = t.tick;
    micros = t.micros;
  }
  return seconds + ((tick - from) * micros) / file.ppq / 1e6;
}

/** Beats a minute of a tempo, to two places. */
export const bpm = (t: Tempo): number => Math.round(6e9 / t.micros) / 100;

/**
 * A tick moved by swing: each quarter note's first eighth stretched to `amount` of the quarter, its second squeezed into
 * the rest, so the off-beat lands later (0.5 is straight, 2/3 a triplet's shuffle); a quarter's start never moves.
 */
export function swing(tick: number, ppq: number, amount: number): number {
  if (amount === 0.5) return tick;
  const q = Math.floor(tick / ppq) * ppq;
  const f = (tick - q) / ppq;
  const g = f < 0.5 ? (f / 0.5) * amount : amount + ((f - 0.5) / 0.5) * (1 - amount);
  return q + g * ppq;
}

/** What a score page records of a MIDI file. */
export function midiFacts(file: MidiFile): MidiFacts {
  const m = file.meters[0];
  return {
    tracks: file.tracks.length,
    notes: file.notes.length,
    seconds: Math.round(secondsAt(file, file.end) * 100) / 100,
    tempo: bpm(file.tempos[0]!),
    ...(m ? { meter: `${m.numerator}/${m.denominator}` } : {}),
    ppq: file.ppq,
  };
}

/** What `writeMidi` writes: one track of notes, its name, one tempo and one meter. */
export interface MidiToWrite {
  readonly ppq: number;
  readonly name?: string;
  /** Microseconds a quarter note; 500000 (120 BPM) when absent. */
  readonly micros?: number;
  readonly meter?: { readonly numerator: number; readonly denominator: number };
  readonly notes: readonly Pick<MidiNote, 'channel' | 'key' | 'velocity' | 'tick' | 'ticks'>[];
  /** The track's end, in ticks; its last note's end when absent or earlier. */
  readonly end?: number;
}

/**
 * A Standard MIDI File of format 0 written (SMF 1.0): one `MTrk` with the track's name, its tempo and meter at tick 0,
 * then each note as a note on and a note off (velocity 0 off as a note off, 0x80), an off before an on at the same tick,
 * no running status. `readMidi` reads back what it was given. Pure.
 */
export function writeMidi(m: MidiToWrite): Uint8Array {
  const events: { tick: number; order: number; data: number[] }[] = [];
  const text = (s: string) => [...new TextEncoder().encode(s)];
  if (m.name) events.push({ tick: 0, order: 0, data: [0xff, 0x03, ...vlqOf(text(m.name).length), ...text(m.name)] });
  const micros = m.micros ?? 500000;
  events.push({ tick: 0, order: 0, data: [0xff, 0x51, 3, (micros >> 16) & 0xff, (micros >> 8) & 0xff, micros & 0xff] });
  if (m.meter) events.push({ tick: 0, order: 0, data: [0xff, 0x58, 4, m.meter.numerator, Math.round(Math.log2(m.meter.denominator)), 24, 8] });
  // a division a file's header can hold: a whole number of ticks a quarter below 2^15; a file read in SMPTE frames has a
  // fractional one (its ticks a second, halved), so its ticks are scaled to 960 a quarter, the same times
  const ppq = Number.isInteger(m.ppq) && m.ppq >= 1 && m.ppq <= 0x7fff ? m.ppq : 960;
  const scale = ppq / m.ppq;
  let end = Math.round((m.end ?? 0) * scale);
  for (const n of m.notes) {
    const ch = n.channel & 0x0f;
    const key = Math.max(0, Math.min(127, Math.round(n.key)));
    const on = Math.max(0, Math.round(n.tick * scale));
    const off = on + Math.max(1, Math.round(n.ticks * scale));
    events.push({ tick: on, order: 2, data: [0x90 | ch, key, Math.max(1, Math.min(127, Math.round(n.velocity)))] });
    events.push({ tick: off, order: 1, data: [0x80 | ch, key, 0] });
    end = Math.max(end, off);
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const body: number[] = [];
  let at = 0;
  for (const e of events) {
    body.push(...vlqOf(e.tick - at), ...e.data);
    at = e.tick;
  }
  body.push(...vlqOf(end - at), 0xff, 0x2f, 0);
  const out = new Uint8Array(14 + 8 + body.length);
  const view = new DataView(out.buffer);
  out.set([0x4d, 0x54, 0x68, 0x64], 0);
  view.setUint32(4, 6);
  view.setUint16(8, 0);
  view.setUint16(10, 1);
  view.setUint16(12, ppq);
  out.set([0x4d, 0x54, 0x72, 0x6b], 14);
  view.setUint32(18, body.length);
  out.set(body, 22);
  return out;
}

/** A number as a MIDI variable-length quantity: seven bits a byte, the high bit set on all but the last. */
function vlqOf(n: number): number[] {
  const out = [n & 0x7f];
  for (let v = n >>> 7; v > 0; v >>>= 7) out.unshift((v & 0x7f) | 0x80);
  return out;
}
