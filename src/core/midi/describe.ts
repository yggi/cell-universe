/**
 * A MIDI message told in words (decision 027): what it is, on which channel (1–16, as a device's manual counts), its
 * number and value; a SysEx by its maker. Channel messages are read by webmidi's `readChannelMessage` (the family's
 * reader, held to the hub's `midi-rx` vectors); the rest by the MIDI 1.0 specification's status bytes.
 */
import { readChannelMessage } from '@yggi/webmidi/core';

export type MessageKind =
  | 'note-on'
  | 'note-off'
  | 'poly-pressure'
  | 'cc'
  | 'program'
  | 'pressure'
  | 'bend'
  | 'sysex'
  | 'mtc'
  | 'song-position'
  | 'song-select'
  | 'tune'
  | 'clock'
  | 'start'
  | 'continue'
  | 'stop'
  | 'active-sensing'
  | 'reset'
  | 'unknown';

export interface Described {
  readonly kind: MessageKind;
  /** 1–16, for a channel message. */
  readonly channel?: number;
  /** A note's, a controller's or a program's number. */
  readonly number?: number;
  readonly value?: number;
  /** A SysEx's maker, when its ID is one the app knows. */
  readonly maker?: string;
  readonly text: string;
}

/** The SysEx IDs the app's drivers meet, and the universal ones (the MMA's list). */
const MAKERS: Readonly<Record<string, string>> = {
  '00 20 29': 'Novation',
  '00 20 76': 'Teenage Engineering',
  '7e': 'Universal non-real-time',
  '7f': 'Universal real-time',
  '41': 'Roland',
  '42': 'Korg',
  '43': 'Yamaha',
  '47': 'Akai',
};

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** A note's name, 60 as C4 (scientific pitch; some manuals call it C3), its number shown beside it. */
export const noteName = (n: number): string => `${NAMES[n % 12]}${Math.floor(n / 12) - 1}`;

export const hex = (data: ArrayLike<number>): string => Array.from(data, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');

export function fromHex(text: string): Uint8Array {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  return Uint8Array.from(parts.map((p) => parseInt(p, 16)));
}

/** A SysEx's maker, by its one- or three-byte ID. */
export function makerOf(data: ArrayLike<number>): string | undefined {
  if (data[0] !== 0xf0 || data.length < 2) return undefined;
  const id = data[1] === 0 ? hex([data[1]!, data[2] ?? 0, data[3] ?? 0]).toLowerCase() : hex([data[1]!]).toLowerCase();
  return MAKERS[id];
}

const SYSTEM: Readonly<Record<number, MessageKind>> = {
  0xf1: 'mtc',
  0xf2: 'song-position',
  0xf3: 'song-select',
  0xf6: 'tune',
  0xf8: 'clock',
  0xfa: 'start',
  0xfb: 'continue',
  0xfc: 'stop',
  0xfe: 'active-sensing',
  0xff: 'reset',
};

export function describe(data: ArrayLike<number>): Described {
  const status = data[0] ?? 0;
  if (status === 0xf0) {
    const maker = makerOf(data);
    return { kind: 'sysex', ...(maker ? { maker } : {}), text: `SysEx ${maker ?? 'of an unknown maker'}, ${data.length} bytes` };
  }
  if (status >= 0xf1) {
    const kind = SYSTEM[status] ?? 'unknown';
    if (kind === 'song-position') return { kind, value: (data[1] ?? 0) | ((data[2] ?? 0) << 7), text: `Song position ${(data[1] ?? 0) | ((data[2] ?? 0) << 7)}` };
    if (kind === 'song-select') return { kind, number: data[1] ?? 0, text: `Song ${data[1] ?? 0}` };
    return { kind, text: kind === 'unknown' ? `Unknown ${hex([status])}` : kind[0]!.toUpperCase() + kind.slice(1).replace('-', ' ') };
  }
  const m = readChannelMessage(data);
  if (!m) return { kind: 'unknown', text: `Unknown ${hex(data)}` };
  const channel = m.channel + 1;
  switch (m.type) {
    case 'note_on':
      return m.velocity === 0
        ? { kind: 'note-off', channel, number: m.note, value: 0, text: `Note off ${noteName(m.note)} (${m.note})` }
        : { kind: 'note-on', channel, number: m.note, value: m.velocity, text: `Note on ${noteName(m.note)} (${m.note}) velocity ${m.velocity}` };
    case 'note_off':
      return { kind: 'note-off', channel, number: m.note, value: m.velocity, text: `Note off ${noteName(m.note)} (${m.note})` };
    case 'poly_aftertouch':
      return { kind: 'poly-pressure', channel, number: m.note, value: m.pressure, text: `Pressure ${noteName(m.note)} ${m.pressure}` };
    case 'control_change':
      return { kind: 'cc', channel, number: m.code, value: m.value, text: `CC ${m.code} = ${m.value}` };
    case 'program_change':
      return { kind: 'program', channel, number: m.program, text: `Program ${m.program + 1}` };
    case 'channel_aftertouch':
      return { kind: 'pressure', channel, value: m.pressure, text: `Pressure ${m.pressure}` };
    case 'pitch_bend':
      return { kind: 'bend', channel, value: m.bend, text: `Bend ${m.bend - 8192 >= 0 ? '+' : ''}${m.bend - 8192}` };
  }
}

/** What a log hides unless asked: the clock's ticks and active sensing, a stream rather than events. */
export const isStream = (kind: MessageKind): boolean => kind === 'clock' || kind === 'active-sensing';
