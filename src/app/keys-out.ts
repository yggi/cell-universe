// A processor of cells played out into a device (decision 188): the keys a chain takes, after its processors that run
// here, are a processor's input; its plan is made anew at each key struck or let go, and the notes it plays are sent to
// the device a little ahead of time, timestamped, as cells plans them (`../core/cells/keys-out.ts`). Let go, or stopped,
// what it struck is let go.
import { keysPieceOf, keysPlan, notesOut, takeover, type OutNote } from '../core/cells/keys-out';
import type { Plan } from '@yggi/cells';

/** How far ahead notes are sent, and how often the next are read, in seconds. */
const AHEAD = 0.08;
const EVERY = 0.02;

/** A processor's piece played out: `take` its keys, `stop` it. */
export interface KeysOut {
  take(data: ArrayLike<number>): void;
  stop(): void;
}

/**
 * A processor's piece played out through `send` (MIDI bytes and a time in the page's milliseconds), on the channel of
 * the last key struck; null where its piece reads neither a score's harmony nor the keys held.
 */
export function keysOut(text: string, send: (data: readonly number[], at: number) => void, now: () => number = () => performance.now()): KeysOut | null {
  const piece = keysPieceOf(text);
  if (!piece) return null;
  const start = now() / 1000;
  const held: number[] = [];
  const velocities: number[] = [];
  let channel = 0;
  let plan: Plan | null = null;
  // (read up to here; the notes struck and not yet let go, by key, their end in the piece's seconds)
  let until = 0;
  const sounding = new Map<number, number>();
  // (the lasting notes struck, a chord on the keys held: let go at a takeover that doesn't tie them, cells#1234, #1244)
  let lasting = new Set<number>();
  const piecetime = () => now() / 1000 - start;
  const ms = (t: number) => (start + t) * 1000;
  const play = (n: OutNote) => {
    send([0x90 | channel, n.key, n.velocity], ms(n.at));
    send([0x80 | channel, n.key, 0], ms(n.at + n.dur));
    sounding.set(n.key, Math.max(sounding.get(n.key) ?? 0, n.at + n.dur));
  };
  const read = () => {
    const t = piecetime();
    for (const [k, end] of sounding) if (end < t) sounding.delete(k);
    if (!plan) return void (until = t + AHEAD);
    for (const n of notesOut(plan, Math.max(until, t), t + AHEAD)) play(n);
    until = t + AHEAD;
  };
  const timer = setInterval(read, EVERY * 1000);
  return {
    take(data) {
      const status = data[0] ?? 0;
      const kind = status & 0xf0;
      if (kind !== 0x80 && kind !== 0x90) return;
      const key = data[1] ?? 0;
      const on = kind === 0x90 && (data[2] ?? 0) > 0;
      const at = held.indexOf(key);
      if (at >= 0) (held.splice(at, 1), velocities.splice(at, 1));
      if (on) (held.push(key), velocities.push(data[2] ?? 100), (channel = status & 0x0f));
      const t = piecetime();
      const when = Math.max(t, until);
      const p = keysPlan(piece, held, velocities, when);
      if ('problem' in p) {
        for (const k of lasting) send([0x80 | channel, k, 0], ms(when));
        lasting = new Set();
        plan = null;
        return read();
      }
      const next = takeover(plan, p, when);
      for (const k of next.release) if (lasting.has(k)) send([0x80 | channel, k, 0], ms(when));
      for (const n of next.strike) send([0x90 | channel, n.key, n.velocity], ms(when));
      lasting = new Set([...next.keep.filter((k) => lasting.has(k)), ...next.strike.map((n) => n.key)]);
      plan = next.plan;
      read();
    },
    stop() {
      clearInterval(timer);
      for (const k of new Set([...sounding.keys(), ...lasting])) send([0x80 | channel, k, 0], now());
      sounding.clear();
      lasting = new Set();
      plan = null;
    },
  };
}
