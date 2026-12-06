// A sequence an agent asks the app to play on its own clock (decision 063): steps at times from its start, each a control
// a driver declares set, a pad or note played for a length, a slot played on a sampler's speaker, or a take recorded.
// Checked and planned here, purely: each device by its page, each control by the name its driver gives it, nothing
// sent that no driver declares; the messages a driver's cautions match gathered, so the person is asked once, first.
import type { Caution } from '../devices/remote-control';
import type { NamedControl } from '../midi/controls';

/** The most steps one sequence holds, and how long it may run, so one call stays one the person can follow. */
export const MAX_STEPS = 64;
export const MAX_SEQUENCE_MS = 5 * 60_000;
/** A note played with no length named sounds this long; a take with no length named is this long. */
export const NOTE_MS = 500;
export const TAKE_MS = 5_000;

export type SequenceStep =
  | { readonly at: number; readonly do: 'set'; readonly device: string; readonly control: string; readonly value: number }
  | { readonly at: number; readonly do: 'note'; readonly device: string; readonly control: string; readonly velocity?: number; readonly length?: number }
  | { readonly at: number; readonly do: 'slot'; readonly device: string; readonly slot: string }
  | { readonly at: number; readonly do: 'record'; readonly length?: number; readonly input?: string };

/** What the planner knows of a device: its controls and cautions on the channels set, whether it plays a slot, its audio input. */
export interface SequenceDevice {
  readonly title: string;
  readonly controls: readonly NamedControl[];
  readonly cautions: readonly Caution[];
  /** A slot as the device names it (`1` is the EP-133's `001`), or undefined where it has none such; absent when it plays none. */
  readonly plays?: (slot: string) => string | undefined;
  readonly input?: string;
}

export type SequenceEvent =
  | { readonly at: number; readonly kind: 'midi'; readonly device: string; readonly data: readonly number[]; readonly what: string }
  | { readonly at: number; readonly kind: 'slot'; readonly device: string; readonly slot: string; readonly what: string }
  | { readonly at: number; readonly kind: 'record'; readonly length: number; readonly input?: string; readonly what: string };

export interface SequencePlan {
  /** In the order they happen. */
  readonly events: readonly SequenceEvent[];
  /** How long it runs, to its last note's end and its last take's. */
  readonly length: number;
  /** What the person is asked once before it starts: each caution a message matches, by device. */
  readonly asks: readonly { readonly device: string; readonly caution: Caution }[];
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** The control a name means on a device: its name as the driver gives it, in any case and spacing. */
function controlNamed(info: SequenceDevice, name: string): NamedControl | string {
  const c = info.controls.find((x) => norm(x.name) === norm(name));
  if (c) return c;
  const words = norm(name).split(' ');
  const near = info.controls.filter((x) => words.some((w) => w.length > 1 && norm(x.name).includes(w))).slice(0, 6);
  return `${info.title} has no control ${name}${near.length ? `; nearest: ${near.map((x) => x.name).join(', ')}` : ''} (device_controls lists them)`;
}

const byte = (v: number) => Math.max(0, Math.min(127, Math.round(v)));
const status = (kind: number, channel: number) => kind | ((channel - 1) & 0x0f);

/**
 * A sequence checked and planned: each step's device and control found, its values in range, its messages made; or what
 * is wrong with it, by step. `info` gives what is known of a device by its page's name, or why it can't play.
 */
export function planSequence(steps: readonly SequenceStep[], info: (device: string) => SequenceDevice | string): SequencePlan | { readonly problem: string } {
  if (!steps.length) return { problem: 'the sequence has no steps' };
  if (steps.length > MAX_STEPS) return { problem: `${steps.length} steps: at most ${MAX_STEPS}` };
  const events: SequenceEvent[] = [];
  const asks = new Map<string, { device: string; caution: Caution }>();
  const takes: [number, number][] = [];
  for (const [i, s] of steps.entries()) {
    const at = `step ${i + 1}`;
    if (!Number.isFinite(s.at) || s.at < 0 || s.at > MAX_SEQUENCE_MS) return { problem: `${at}: at ${s.at} ms, not within 0–${MAX_SEQUENCE_MS}` };
    if (s.do === 'record') {
      const length = s.length ?? TAKE_MS;
      if (!(length >= 100 && length <= MAX_SEQUENCE_MS)) return { problem: `${at}: a take of ${length} ms, not within 100–${MAX_SEQUENCE_MS}` };
      if (s.input !== undefined) {
        const d = info(s.input);
        if (typeof d === 'string') return { problem: `${at}: ${d}` };
        if (!d.input) return { problem: `${at}: ${d.title} has no audio input to record from` };
      }
      if (takes.some(([a, b]) => s.at < b && a < s.at + length)) return { problem: `${at}: a take while another is under way; one input records one take at a time` };
      takes.push([s.at, s.at + length]);
      events.push({ at: s.at, kind: 'record', length, ...(s.input !== undefined ? { input: s.input } : {}), what: `a take of ${length / 1000} s` });
      continue;
    }
    const d = info(s.device);
    if (typeof d === 'string') return { problem: `${at}: ${d}` };
    if (s.do === 'slot') {
      if (!d.plays) return { problem: `${at}: ${d.title} can’t play a slot on its own speaker` };
      const slot = d.plays(s.slot);
      if (slot === undefined) return { problem: `${at}: ${d.title} has no slot ${s.slot}` };
      events.push({ at: s.at, kind: 'slot', device: s.device, slot, what: `slot ${slot} on ${d.title}` });
      continue;
    }
    const c = controlNamed(d, s.control);
    if (typeof c === 'string') return { problem: `${at}: ${c}` };
    if (s.do === 'set') {
      if (c.kind !== 'cc') return { problem: `${at}: ${c.name} is a ${c.kind}, not a control to set; play it with "note"` };
      if (!(s.value >= 0 && s.value <= 127)) return { problem: `${at}: ${c.name} takes 0–127, not ${s.value}` };
      events.push({ at: s.at, kind: 'midi', device: s.device, data: [status(0xb0, c.channel), c.number!, byte(s.value)], what: `${c.name} to ${byte(s.value)}` });
    } else {
      if (c.kind !== 'note') return { problem: `${at}: ${c.name} is a ${c.kind}, not a note to play; set it with "set"` };
      const velocity = s.velocity ?? 100;
      const length = s.length ?? NOTE_MS;
      if (!(velocity >= 1 && velocity <= 127)) return { problem: `${at}: a velocity of ${velocity}, not within 1–127` };
      if (!(length >= 1 && s.at + length <= MAX_SEQUENCE_MS)) return { problem: `${at}: a note of ${length} ms, past the sequence’s ${MAX_SEQUENCE_MS / 60_000} minutes` };
      events.push({ at: s.at, kind: 'midi', device: s.device, data: [status(0x90, c.channel), c.number!, byte(velocity)], what: `${c.name} played` });
      events.push({ at: s.at + length, kind: 'midi', device: s.device, data: [status(0x80, c.channel), c.number!, 0], what: `${c.name} let go` });
    }
    // the step's first message, the one that changes something: a control set, a note struck
    const first = events.at(s.do === 'note' ? -2 : -1)!;
    if (first.kind === 'midi') for (const caution of d.cautions) if (caution.matches(first.data)) asks.set(`${s.device} ${caution.id}`, { device: s.device, caution });
  }
  // a note let go and played again at the same time: the let-go first, so the note sounds
  events.sort((a, b) => a.at - b.at || rank(a) - rank(b));
  const length = Math.max(...events.map((e) => (e.kind === 'record' ? e.at + e.length : e.at)));
  if (length > MAX_SEQUENCE_MS) return { problem: `it runs ${length} ms, past ${MAX_SEQUENCE_MS / 60_000} minutes` };
  return { events, length, asks: [...asks.values()] };
}

const rank = (e: SequenceEvent) => (e.kind === 'midi' && (e.data[0]! & 0xf0) === 0x80 ? 0 : 1);
