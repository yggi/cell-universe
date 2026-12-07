/**
 * What passes on a MIDI port one way, tallied for the MIDI tab's overview (decision 096): its clock followed (as
 * `clock.ts` does), its run, the channels heard on, the notes held and the last one, the last control change. Read
 * from the log's tap, never sent; times are handed in, in milliseconds, so nothing here keeps time itself.
 */
import { ClockFollower, type ClockState } from './clock';

/** A run's message: Start, Continue or Stop (MIDI's transport, which this project calls the clock's run, decision 095). */
export type RunSaid = 'start' | 'continue' | 'stop';

/** One way of one port (or of a device's ports, merged), at a moment. */
export interface WayTally {
  /** Messages seen, active sensing left out. */
  readonly count: number;
  /** When anything but active sensing last passed. */
  readonly at?: number;
  /** Its clock as followed, while one comes or came. */
  readonly clock?: ClockState;
  /** When a clock last ticked. */
  readonly clockAt?: number;
  /** Its run's last word (Start, Continue, Stop) and when. */
  readonly run?: { readonly what: RunSaid; readonly at: number };
  /** When each channel (1 to 16, at 0 to 15) was last heard on, or undefined. */
  readonly channels: readonly (number | undefined)[];
  /** The last note played, and when. */
  readonly note?: { readonly number: number; readonly velocity: number; readonly channel: number; readonly at: number };
  /** How many notes are held now. */
  readonly held: number;
  /** The last control change, and when. */
  readonly cc?: { readonly number: number; readonly value: number; readonly channel: number; readonly at: number };
}

export const NO_TRAFFIC: WayTally = { count: 0, channels: Array.from({ length: 16 }, () => undefined), held: 0 };

/** More held notes than this are taken as a stuck note-off, and forgotten. */
const MOST_HELD = 128;

export class WayTallier {
  #clock = new ClockFollower();
  #clocked = false;
  #count = 0;
  #at: number | undefined;
  #clockAt: number | undefined;
  #run: WayTally['run'];
  #channels: (number | undefined)[] = Array.from({ length: 16 }, () => undefined);
  #note: WayTally['note'];
  #held = new Set<number>();
  #cc: WayTally['cc'];

  /** A message passed at a time. */
  take(data: ArrayLike<number>, time: number): void {
    const status = data[0] ?? 0;
    if (status === 0xfe) return;
    this.#count++;
    this.#at = time;
    if (status >= 0xf0) {
      if (this.#clock.take(data, time)) this.#clocked = true;
      if (status === 0xf8) this.#clockAt = time;
      else if (status === 0xfa) this.#run = { what: 'start', at: time };
      else if (status === 0xfb) this.#run = { what: 'continue', at: time };
      else if (status === 0xfc) {
        this.#run = { what: 'stop', at: time };
        this.#held.clear();
      }
      return;
    }
    const channel = status & 0x0f;
    const type = status & 0xf0;
    this.#channels[channel] = time;
    const a = data[1] ?? 0;
    const b = data[2] ?? 0;
    if (type === 0x90 && b > 0) {
      this.#note = { number: a, velocity: b, channel: channel + 1, at: time };
      if (this.#held.size >= MOST_HELD) this.#held.clear();
      this.#held.add(channel * 128 + a);
    } else if (type === 0x80 || type === 0x90) this.#held.delete(channel * 128 + a);
    else if (type === 0xb0) {
      this.#cc = { number: a, value: b, channel: channel + 1, at: time };
      // All Notes Off and All Sound Off let go of what is held
      if (a === 120 || a === 123) for (const k of [...this.#held]) if (k >> 7 === channel) this.#held.delete(k);
    }
  }

  state(now: number): WayTally {
    return {
      count: this.#count,
      ...(this.#at !== undefined ? { at: this.#at } : {}),
      ...(this.#clocked ? { clock: this.#clock.state(now) } : {}),
      ...(this.#clockAt !== undefined ? { clockAt: this.#clockAt } : {}),
      ...(this.#run ? { run: this.#run } : {}),
      channels: [...this.#channels],
      ...(this.#note ? { note: this.#note } : {}),
      held: this.#held.size,
      ...(this.#cc ? { cc: this.#cc } : {}),
    };
  }
}

const later = <T extends { readonly at: number }>(a: T | undefined, b: T | undefined): T | undefined => (!a ? b : !b ? a : b.at > a.at ? b : a);
const max = (a: number | undefined, b: number | undefined) => (a === undefined ? b : b === undefined ? a : Math.max(a, b));

/** A device's ports one way as one: each thing the latest of them said, the counts added. */
export function mergeWays(a: WayTally, b: WayTally): WayTally {
  const at = max(a.at, b.at);
  const clockAt = max(a.clockAt, b.clockAt);
  const clock = !a.clock ? b.clock : !b.clock ? a.clock : (b.clockAt ?? 0) > (a.clockAt ?? 0) ? b.clock : a.clock;
  const run = later(a.run, b.run);
  const note = later(a.note, b.note);
  const cc = later(a.cc, b.cc);
  return {
    count: a.count + b.count,
    ...(at !== undefined ? { at } : {}),
    ...(clock ? { clock } : {}),
    ...(clockAt !== undefined ? { clockAt } : {}),
    ...(run ? { run } : {}),
    channels: a.channels.map((t, i) => max(t, b.channels[i])),
    ...(note ? { note } : {}),
    held: a.held + b.held,
    ...(cc ? { cc } : {}),
  };
}
