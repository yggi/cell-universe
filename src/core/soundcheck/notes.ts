/**
 * Which notes a run plays and when (decision 097): a range of keys every so many semitones, or a drum voice's pads; each
 * note listened to for `BEFORE_MS` of silence first (its floor and hum), then held, let ring, and `LATENCY_MS` more. And where a voice is
 * heard: the track of an interface's input its signal enters, followed along the setup's path to the computer. Pure.
 */
import type { TrackSpec } from '../audio/tracks';
import type { Wire } from '../setups/setup';
import { BEFORE_MS } from '../setups/listen';

export const NOTE_BOUNDS = {
  /** Notes in one run. */
  notes: 128,
  /** ms a note is held. */
  hold: [50, 10_000],
  /** ms it is let ring after its release. */
  tail: [0, 10_000],
  /** Semitones between the notes of a range. */
  every: [1, 12],
  /** ms a whole run takes at most. */
  runMs: 10 * 60_000,
} as const;

export interface NotePlan {
  /** The notes, lowest first. */
  readonly keys: readonly number[];
  readonly velocity: number;
  readonly holdMs: number;
  readonly tailMs: number;
}

export const NOTE_DEFAULTS = { lo: 36, hi: 84, every: 1, velocity: 100, holdMs: 1000, tailMs: 500 } as const;

/** A key from its name (`C4`, `f#2`, `Bb3`) or its number; undefined for neither. */
export function keyOf(s: string): number | undefined {
  const t = s.trim();
  if (/^\d{1,3}$/.test(t)) return Number(t) <= 127 ? Number(t) : undefined;
  const m = /^([a-gA-G])([#♯b♭]?)(-?\d)$/.exec(t);
  if (!m) return undefined;
  const base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1]!.toLowerCase() as 'c']!;
  const shift = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
  const key = (Number(m[3]) + 1) * 12 + base + shift;
  return key >= 0 && key <= 127 ? key : undefined;
}

/** The keys from `lo` to `hi`, both included, every `every` semitones. */
export function keysOf(lo: number, hi: number, every = 1): number[] {
  const out: number[] = [];
  const step = Math.max(1, Math.round(every));
  for (let k = Math.max(0, Math.min(lo, hi)); k <= Math.min(127, Math.max(lo, hi)); k += step) out.push(k);
  return out;
}

/**
 * ms listened to after a note's ring before the next note's silence begins: what an input's latency delays still counts
 * as the note's, so it never reaches the next one's silence and is taken for its floor.
 */
export const LATENCY_MS = 200;

/** ms left out at either end of a note's silence when it is measured: where an input's jitter may carry the last note's ring or this one's start. */
export const GUARD_MS = 50;

/** The part of a note's silence measured, in frames from the silence's start to the note-on at `on`. */
export function silenceOf(on: number, rate: number): { readonly from: number; readonly to: number } {
  const guard = Math.round((GUARD_MS / 1000) * rate);
  return on > 4 * guard ? { from: guard, to: on - guard } : { from: 0, to: on };
}

/** How long one note takes: its silence before, held, its ring, and the input's latency after. */
export const noteMs = (p: Pick<NotePlan, 'holdMs' | 'tailMs'>): number => BEFORE_MS + p.holdMs + p.tailMs + LATENCY_MS;

/** How long a run takes. */
export const runMs = (p: NotePlan): number => p.keys.length * noteMs(p);

/** What stops a plan, in words; undefined when it can run. */
export function planProblem(p: NotePlan): string | undefined {
  const B = NOTE_BOUNDS;
  if (!p.keys.length) return 'No notes to play.';
  if (p.keys.length > B.notes) return `${p.keys.length} notes: at most ${B.notes} in one run.`;
  if (p.keys.some((k) => !Number.isInteger(k) || k < 0 || k > 127)) return 'A note outside 0 to 127.';
  if (!(p.velocity >= 1 && p.velocity <= 127)) return 'A velocity outside 1 to 127.';
  if (!(p.holdMs >= B.hold[0] && p.holdMs <= B.hold[1])) return `Held ${p.holdMs} ms: ${B.hold[0]} to ${B.hold[1]} ms.`;
  if (!(p.tailMs >= B.tail[0] && p.tailMs <= B.tail[1])) return `A ring of ${p.tailMs} ms: ${B.tail[0]} to ${B.tail[1]} ms.`;
  if (runMs(p) > B.runMs) return `${Math.ceil(runMs(p) / 1000)} s: a run takes at most ${B.runMs / 60_000} minutes.`;
  return undefined;
}

/**
 * The jack of the interface a signal enters where `path` (a setup's `listenPath`) reaches the computer, by its driver's
 * id; undefined where the path ends at a device's own USB audio, which is heard whole.
 */
export function jackOfPath(path: readonly Wire[]): string | undefined {
  if (path.length < 2) return undefined;
  const last = path[path.length - 1]!;
  const into = last.via === 'usb' ? path[path.length - 2]!.in : last.in;
  // a stream's key is `jack.signal.direction`, behind `device#` where the jack is one of the computer's own interfaces'
  return into?.split('#').pop()!.split('.')[0];
}

/** The track a jack is heard on, by the driver's tracks (`TrackSpec.jack`); undefined where none names it, so the input is heard whole. */
export const trackOfJack = (jack: string | undefined, tracks: readonly TrackSpec[] | undefined): TrackSpec | undefined => (jack ? tracks?.find((t) => t.jack === jack) : undefined);

/** The track a signal on `path` is heard on. */
export const trackOfPath = (path: readonly Wire[], tracks: readonly TrackSpec[] | undefined): TrackSpec | undefined => trackOfJack(jackOfPath(path), tracks);
