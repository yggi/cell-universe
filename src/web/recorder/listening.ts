// An input listened to for a soundcheck (decision 097): opened as Record opens one (the browser's processing off, every
// channel it gives up to those asked), its blocks kept on the page in a rolling buffer of a few seconds, only of the
// channels wanted, so a note's span can be cut out by its frames once they have all arrived. Short spans, read on the
// page; a take of its own goes through the recorder's worker instead (decision 024).

import { RollingBuffer } from '../../core';
import { openRecordInput } from './input';

export interface Listening {
  readonly rate: number;
  /** The channels the input gives. */
  readonly channels: number;
  readonly label: string;
  /** The frame the input is at now, counted from its first block. */
  now(): number;
  /** The channels kept, `[from, to)`, once every frame of it has arrived; undefined when the ring has let some go. */
  read(from: number, to: number): Promise<Float32Array[] | undefined>;
  close(): void;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * An input opened and listened to: `keep` the channels kept from it (by index from 0; all when none are said, once its
 * count is known), `seconds` how far back a span may start.
 */
export async function openListening(o: {
  readonly deviceId?: string;
  readonly channels?: number;
  readonly seconds: number;
  readonly keep?: (channels: number) => readonly number[];
}): Promise<Listening> {
  const input = await openRecordInput({ channels: o.channels ?? 32, ...(o.deviceId ? { deviceId: o.deviceId } : {}) });
  const { context, channels } = input;
  const rate = context.sampleRate;
  const keep = (o.keep?.(channels) ?? Array.from({ length: channels }, (_, i) => i)).filter((c) => c >= 0 && c < channels);
  if (!keep.length) {
    input.close();
    throw new Error(`The input gives ${channels} channel${channels === 1 ? '' : 's'}, none of those wanted.`);
  }
  const ring = new RollingBuffer(rate, keep.length, Math.max(5, Math.min(300, o.seconds)));
  // the context's frame the first block began at: a span is said in frames from it
  let first: number | undefined;
  input.audio.onmessage = (e: MessageEvent<{ frame: number; data: Float32Array[] }>) => {
    first ??= e.data.frame;
    ring.push(keep.map((c) => e.data.data[c]!));
  };
  await context.resume();
  // the first block, so a span's frames count from somewhere: two seconds at most
  for (const end = performance.now() + 2000; first === undefined && performance.now() < end;) await wait(20);
  if (first === undefined) {
    input.close();
    throw new Error(`${input.label} sends nothing: is it plugged in, and allowed?`);
  }
  return {
    rate,
    channels,
    label: input.label,
    now: () => Math.round(context.currentTime * rate) - first!,
    async read(from, to) {
      // blocks reach the page a little after the context passes them: wait for the last, a second at most
      for (const end = performance.now() + 1000; ring.end < to && performance.now() < end;) await wait(20);
      return ring.read(Math.max(0, from), to);
    },
    close: () => input.close(),
  };
}
