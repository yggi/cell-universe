// What a device was heard sending while the person played it (decision 064): its messages summed up by channel, notes,
// controls named by its driver or the person, programs and its clock, so an agent can say why another device doesn't
// answer: notes on a channel no part of it listens to, a clock not sent, nothing at all. Pure: messages in, a summary out.
import { noteName, readChannelMessage } from '@yggi/webmidi/core';
import type { HeardAs } from '../devices/names';
import type { NamedControl } from '../midi/controls';

/** The longest a device is listened to, ms. */
export const MAX_LISTEN_MS = 30_000;
/** How long, if not said, ms. */
export const LISTEN_MS = 8_000;

export interface HeardChannel {
  readonly channel: number;
  /** The device's part on it, by its name. */
  readonly part?: string;
  readonly notes: number;
  /** The lowest and the highest note heard. */
  readonly range?: readonly [number, number];
  /** Each controller heard, by number, its name where the device's controls name it, its last value. */
  readonly controls: readonly { readonly number: number; readonly name?: string; readonly last: number; readonly words?: string; readonly count: number }[];
  readonly programs: readonly number[];
  /** What the device calls the programs heard, by number. */
  readonly programNames?: Readonly<Record<number, string>>;
  readonly bends: number;
  readonly pressure: number;
}

export interface HeardMidi {
  readonly messages: number;
  readonly channels: readonly HeardChannel[];
  /** Clock pulses (24 a quarter note) and the tempo they make, start, continue and stop. */
  readonly clock?: { readonly pulses: number; readonly bpm?: number; readonly transport: readonly string[] };
  /** System exclusive and other system messages, counted. */
  readonly system: number;
}

/**
 * Messages heard, each its bytes and when, ms, summed up; controls named by `controls` on their channels, and what the
 * device calls each (`says`, asked in order) before that: a control of the program that plays, a value's name.
 */
export function heardFrom(
  messages: readonly { readonly data: ArrayLike<number>; readonly at: number }[],
  controls: readonly NamedControl[] = [],
  as: { readonly part?: (channel: number) => string | undefined; readonly says?: (data: ArrayLike<number>) => HeardAs | undefined } = {},
): HeardMidi {
  const channels = new Map<
    number,
    {
      notes: number;
      lo: number;
      hi: number;
      controls: Map<number, { last: number; count: number; name?: string; words?: string }>;
      programs: number[];
      programNames: Record<number, string>;
      bends: number;
      pressure: number;
    }
  >();
  const ch = (c: number) => {
    let x = channels.get(c);
    if (!x) channels.set(c, (x = { notes: 0, lo: 127, hi: 0, controls: new Map(), programs: [], programNames: {}, bends: 0, pressure: 0 }));
    return x;
  };
  const named = (channel: number, n: number) => controls.find((x) => x.kind === 'cc' && x.channel === channel && x.number === n)?.name;
  const pulses: number[] = [];
  const transport: string[] = [];
  let system = 0;
  for (const { data, at } of messages) {
    const status = data[0] ?? 0;
    if (status === 0xf8) {
      pulses.push(at);
      continue;
    }
    const t = ({ 0xfa: 'start', 0xfb: 'continue', 0xfc: 'stop' } as Record<number, string>)[status];
    if (t) {
      transport.push(t);
      continue;
    }
    const m = readChannelMessage(data);
    if (!m) {
      if (status >= 0xf0) system++;
      continue;
    }
    const c = ch(m.channel + 1);
    const said = as.says?.(data);
    switch (m.type) {
      case 'note_on':
        if (m.velocity > 0) {
          c.notes++;
          c.lo = Math.min(c.lo, m.note);
          c.hi = Math.max(c.hi, m.note);
        }
        break;
      case 'control_change': {
        const k = c.controls.get(m.code) ?? { last: 0, count: 0 };
        const own = said?.parameter.when || !named(m.channel + 1, m.code) ? said?.name : undefined;
        c.controls.set(m.code, { last: m.value, count: k.count + 1, ...(own ? { name: own } : {}), ...(said?.words === undefined ? {} : { words: said.words }) });
        break;
      }
      case 'program_change':
        c.programs.push(m.program);
        if (said?.words !== undefined) c.programNames[m.program] = said.words;
        break;
      case 'pitch_bend':
        c.bends++;
        break;
      case 'channel_aftertouch':
      case 'poly_aftertouch':
        c.pressure++;
        break;
    }
  }
  const bpm = pulses.length > 24 ? Math.round(60_000 / ((pulses[pulses.length - 1]! - pulses[0]!) / (pulses.length - 1)) / 24) : undefined;
  return {
    messages: messages.length,
    channels: [...channels.entries()]
      .sort(([a], [b]) => a - b)
      .map(([channel, x]) => ({
        channel,
        ...(as.part?.(channel) ? { part: as.part(channel)! } : {}),
        notes: x.notes,
        ...(x.notes ? { range: [x.lo, x.hi] as const } : {}),
        controls: [...x.controls.entries()].map(([number, k]) => {
          const name = k.name ?? named(channel, number);
          return { number, ...k, ...(name ? { name } : {}) };
        }),
        programs: x.programs,
        ...(Object.keys(x.programNames).length ? { programNames: x.programNames } : {}),
        bends: x.bends,
        pressure: x.pressure,
      })),
    ...(pulses.length || transport.length ? { clock: { pulses: pulses.length, ...(bpm ? { bpm } : {}), transport } } : {}),
    system,
  };
}

/** What was heard, in a sentence. */
export function heardSays(title: string, h: HeardMidi): string {
  if (!h.messages) return `Nothing was heard from ${title}.`;
  const parts = h.channels.map((c) => {
    const what = [
      c.notes ? `${c.notes} note${c.notes === 1 ? '' : 's'} (${noteName(c.range![0])}–${noteName(c.range![1])})` : '',
      c.controls.length ? `controls ${c.controls.map((k) => `${k.name ?? `CC ${k.number}`}${k.words === undefined ? '' : ` (${k.words})`}`).join(', ')}` : '',
      c.programs.length ? `program ${c.programs.map((p) => (c.programNames?.[p] === undefined ? p : `${p} (${c.programNames[p]})`)).join(', ')}` : '',
      c.bends ? 'the bend' : '',
      c.pressure ? 'pressure' : '',
    ].filter(Boolean);
    return `channel ${c.channel}${c.part ? ` (${c.part})` : ''}: ${what.join(', ') || 'nothing but note-offs'}`;
  });
  const clock = h.clock
    ? `${h.clock.pulses ? `a clock${h.clock.bpm ? ` at ${h.clock.bpm} BPM` : ''}` : ''}${h.clock.transport.length ? `${h.clock.pulses ? ', ' : ''}${h.clock.transport.join(', ')}` : ''}`
    : '';
  return `${title} sent ${h.messages} message${h.messages === 1 ? '' : 's'}: ${[...parts, clock, h.system ? `${h.system} system message${h.system === 1 ? '' : 's'}` : ''].filter(Boolean).join('; ')}.`;
}
