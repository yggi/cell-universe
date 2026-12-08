// A sequence an agent asks the app to play on its own clock (decisions 063 and 064): steps at times from its start, each a
// control a driver declares set (of any kind it declares), a note played for a length (a driver's pad, or a number on a
// part's channel), a slot played on a sampler's speaker, or a take recorded.
// Checked and planned here, purely: each device by its page, each control by the name its driver gives it, nothing
// sent that no driver declares or the person learned; each step's impact (decision 073) judged by the actor's allowance:
// done, gathered so the person is asked once, first, or refused before anything is sent.
import { controlChange14, parameterMessages } from '@yggi/webmidi/core';
import { IMPACT_WORDS, messageImpact, verdictOf, type Allowance, type Impact, type ImpactClass } from '../devices/impacts';
import type { Grid } from '../midi/grid';
import { ownImpact, type DeviceControl, type NamedControl } from '../midi/controls';

/** The most steps one sequence holds, and how long it may run, so one call stays one the person can follow. */
export const MAX_STEPS = 64;
export const MAX_SEQUENCE_MS = 5 * 60_000;
/** A note played with no length named sounds this long; a take with no length named is this long. */
export const NOTE_MS = 500;
export const TAKE_MS = 5_000;

export type SequenceStep =
  | {
      readonly at: number;
      readonly do: 'set';
      readonly device: string;
      readonly control: string;
      /** 0–127, or what the value means where the driver names its values (`"Delay"`). */
      readonly value?: number | string;
      /** A 14-bit control's, an NRPN's or an RPN's full value, 0–16383, in place of `value` (which sends `value × 128`). */
      readonly value14?: number;
    }
  | {
      readonly at: number;
      readonly do: 'note';
      readonly device: string;
      /** A note control by its driver's name (a pad), or `note` by number on a `part`'s channel (its first, if none named). */
      readonly control?: string;
      readonly note?: number;
      readonly part?: string;
      readonly velocity?: number;
      readonly length?: number;
    }
  | { readonly at: number; readonly do: 'slot'; readonly device: string; readonly slot: string }
  | { readonly at: number; readonly do: 'record'; readonly length?: number; readonly input?: string };

/** A device's part on the channel set for it: what a note by number is played on. */
export interface SequencePart {
  readonly id: string;
  readonly label: string;
  readonly channel: number;
}

/** What the planner knows of a device: its parts, controls and its driver's impact classes on the channels set, whether it plays a slot, its audio input. */
export interface SequenceDevice {
  readonly title: string;
  readonly parts?: readonly SequencePart[];
  readonly controls: readonly DeviceControl[];
  readonly classes: readonly ImpactClass[];
  /** A slot as the device names it (`1` is the EP-133's `001`), or undefined where it has none such; absent when it plays none. */
  readonly plays?: (slot: string) => string | undefined;
  readonly input?: string;
}

export type SequenceEvent = (
  | { readonly at: number; readonly kind: 'midi'; readonly device: string; readonly data: readonly number[]; readonly what: string }
  | { readonly at: number; readonly kind: 'slot'; readonly device: string; readonly slot: string; readonly what: string }
  | { readonly at: number; readonly kind: 'record'; readonly length: number; readonly input?: string; readonly what: string }
) & {
  /** What it does to its device (decision 073), and whether the actor may do it at once or once asked. */
  readonly impact: Impact;
  readonly asked: boolean;
};

/** A question asked once, first: an impact on a device, said by the class that made it so or by the impact's own words. */
export interface SequenceAsk {
  readonly device: string;
  readonly impact: Impact;
  readonly id: string;
  readonly says: string;
}

export interface SequencePlan {
  /** In the order they happen. */
  readonly events: readonly SequenceEvent[];
  /** How long it runs, to its last note's end and its last take's. */
  readonly length: number;
  /** What the person is asked once before it starts: each impact past the actor's free ones, by device. */
  readonly asks: readonly SequenceAsk[];
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** The control a name means on a device: its name as the driver gives it, in any case and spacing. */
function controlNamed(info: SequenceDevice, name: string): DeviceControl | string {
  const c = info.controls.find((x) => norm(x.name) === norm(name));
  if (c) return c;
  const words = norm(name).split(' ');
  const near = info.controls.filter((x) => words.some((w) => w.length > 1 && norm(x.name).includes(w))).slice(0, 6);
  return `${info.title} has no control ${name}${near.length ? `; nearest: ${near.map((x) => x.name).join(', ')}` : ''} (device_controls lists them)`;
}

const byte = (v: number) => Math.max(0, Math.min(127, Math.round(v)));
const status = (kind: number, channel: number) => kind | ((channel - 1) & 0x0f);
/** A note-on on a channel (1–16): what a note control plays, as a sequence sends it and an agent is told it is asked first. */
export const noteOn = (channel: number, note: number, velocity = 100): number[] => [status(0x90, channel), note & 0x7f, byte(velocity)];
const FULL = 16383;

/**
 * What setting a control sends, by its kind (webmidi's writers): a controller, a 14-bit controller's two halves, an
 * NRPN's or an RPN's four controllers, a program change; a value by number, or by the meaning its driver names. A kind
 * the app doesn't send (the bend, pressure, a note) is said.
 */
export function controlMessages(
  c: NamedControl,
  value: number | string | undefined,
  value14?: number,
): { readonly messages: readonly (readonly number[])[]; readonly shown: string } | string {
  let v: number | undefined;
  if (typeof value === 'string') {
    const i = (c.values ?? []).findIndex((x) => norm(x) === norm(value));
    if (i < 0) return `${c.name} has no value ${value}${c.values?.length ? `; its values: ${c.values.slice(0, 24).join(', ')}` : ''}`;
    v = i;
  } else v = value;
  const wide = c.kind === 'cc14' || c.kind === 'nrpn' || c.kind === 'rpn';
  if (value14 !== undefined && !wide) return `${c.name} is a ${c.kind}: value14 is for a 14-bit control, an NRPN or an RPN`;
  if (value14 !== undefined && !(Number.isInteger(value14) && value14 >= 0 && value14 <= FULL)) return `${c.name} takes value14 0–${FULL}, not ${value14}`;
  if (value14 === undefined && v === undefined) return `${c.name} needs a value`;
  if (v !== undefined && !(Number.isInteger(v) && v >= 0 && v <= 127)) return `${c.name} takes 0–127, not ${v}`;
  const shown = typeof value === 'string' ? `${value} (${v})` : value14 !== undefined ? `${value14} of ${FULL}` : String(v);
  const ch = c.channel - 1;
  switch (c.kind) {
    case 'cc':
      return { messages: [[status(0xb0, c.channel), c.number!, byte(v!)]], shown };
    case 'program':
      return { messages: [[status(0xc0, c.channel), byte(v!)]], shown };
    case 'cc14':
      return { messages: controlChange14(ch, c.number!, value14 ?? v! * 128), shown };
    case 'nrpn':
    case 'rpn':
      return { messages: parameterMessages({ type: c.kind, channel: ch, parameter: c.number!, value: value14 ?? v! * 128 }), shown };
    case 'note':
      return `${c.name} is a note, not a control to set; play it with "note"`;
    default:
      return `${c.name} is a ${c.kind}, which the app doesn't send`;
  }
}

/**
 * A sequence checked and planned: each step's device and control found, its values in range, its messages made; or what
 * is wrong with it, by step. `info` gives what is known of a device by its page's name, or why it can't play.
 */
export function planSequence(steps: readonly SequenceStep[], info: (device: string) => SequenceDevice | string, allowance: Allowance): SequencePlan | { readonly problem: string } {
  if (!steps.length) return { problem: 'the sequence has no steps' };
  if (steps.length > MAX_STEPS) return { problem: `${steps.length} steps: at most ${MAX_STEPS}` };
  const events: SequenceEvent[] = [];
  const asks = new Map<string, SequenceAsk>();
  /** A step's impact judged: whether it is asked, or why it may not be done. */
  const judge = (at: string, device: string, title: string, what: string, impact: Impact, classes: readonly ImpactClass[]): { asked: boolean } | { problem: string } => {
    const v = verdictOf(impact, allowance);
    if (v === 'never') return { problem: `${at}: ${what} is ${IMPACT_WORDS[impact].label.toLowerCase()} on ${title} (it ${IMPACT_WORDS[impact].says}), past what is allowed` };
    if (v === 'ask') {
      const said = classes.filter((c) => c.impact === impact);
      const id = said.map((c) => c.id).join(' ') || `impact:${impact}`;
      asks.set(`${device} ${id}`, { device, impact, id, says: said.map((c) => c.says).join(' ') || `${what} ${IMPACT_WORDS[impact].says}.` });
    }
    return { asked: v === 'ask' };
  };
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
      events.push({ at: s.at, kind: 'record', length, ...(s.input !== undefined ? { input: s.input } : {}), what: `a take of ${length / 1000} s`, impact: 'read', asked: false });
      continue;
    }
    const d = info(s.device);
    if (typeof d === 'string') return { problem: `${at}: ${d}` };
    if (s.do === 'slot') {
      if (!d.plays) return { problem: `${at}: ${d.title} can’t play a slot on its own speaker` };
      const slot = d.plays(s.slot);
      if (slot === undefined) return { problem: `${at}: ${d.title} has no slot ${s.slot}` };
      const what = `slot ${slot} on ${d.title}`;
      const j = judge(at, s.device, d.title, what, 'trigger', []);
      if ('problem' in j) return j;
      events.push({ at: s.at, kind: 'slot', device: s.device, slot, what, impact: 'trigger', ...j });
      continue;
    }
    let problem: string | undefined;
    const push = (when: number, data: readonly number[], what: string, control?: DeviceControl) => {
      // a learned control is experimental until the person says what it does; a driver's is its kind's but where a class says
      const e = messageImpact(data, d.classes, ownImpact(control));
      const j = judge(at, s.device, d.title, what, e.impact, e.classes);
      if ('problem' in j) problem ??= j.problem;
      else events.push({ at: when, kind: 'midi', device: s.device, data, what, impact: e.impact, ...j });
    };
    if (s.do === 'set') {
      const c = controlNamed(d, s.control);
      if (typeof c === 'string') return { problem: `${at}: ${c}` };
      const m = controlMessages(c, s.value, s.value14);
      if (typeof m === 'string') return { problem: `${at}: ${m}` };
      m.messages.forEach((data, k) => push(s.at, data, k === 0 ? `${c.name} to ${m.shown}` : `${c.name}, its message ${k + 1}`, c));
    } else {
      let channel: number;
      let note: number;
      let name: string;
      let control: DeviceControl | undefined;
      if (s.control !== undefined) {
        const c = controlNamed(d, s.control);
        if (typeof c === 'string') return { problem: `${at}: ${c}` };
        if (c.kind !== 'note') return { problem: `${at}: ${c.name} is a ${c.kind}, not a note to play; set it with "set"` };
        [channel, note, name, control] = [c.channel, c.number!, c.name, c];
      } else {
        if (s.note === undefined || !(Number.isInteger(s.note) && s.note >= 0 && s.note <= 127)) return { problem: `${at}: a note needs a control, or a note 0–127` };
        const parts = d.parts ?? [];
        const part = s.part === undefined ? parts[0] : parts.find((p) => norm(p.id) === norm(s.part!) || norm(p.label) === norm(s.part!));
        if (!part)
          return { problem: `${at}: ${d.title} has ${s.part === undefined ? 'no MIDI part' : `no part ${s.part}; its parts: ${parts.map((p) => p.label).join(', ') || 'none'}`}` };
        [channel, note, name] = [part.channel, s.note, `note ${s.note} on ${part.label} (channel ${part.channel})`];
      }
      const velocity = s.velocity ?? 100;
      const length = s.length ?? NOTE_MS;
      if (!(velocity >= 1 && velocity <= 127)) return { problem: `${at}: a velocity of ${velocity}, not within 1–127` };
      if (!(length >= 1 && s.at + length <= MAX_SEQUENCE_MS)) return { problem: `${at}: a note of ${length} ms, past the sequence’s ${MAX_SEQUENCE_MS / 60_000} minutes` };
      push(s.at, noteOn(channel, note, velocity), `${name} played`, control);
      push(s.at + length, [status(0x80, channel), note, 0], `${name} let go`, control);
    }
    if (problem) return { problem };
  }
  // a note let go and played again at the same time: the let-go first, so the note sounds; else in the order made
  events.sort((a, b) => a.at - b.at || rank(a) - rank(b));
  const length = Math.max(...events.map((e) => (e.kind === 'record' ? e.at + e.length : e.at)));
  if (length > MAX_SEQUENCE_MS) return { problem: `it runs ${length} ms, past ${MAX_SEQUENCE_MS / 60_000} minutes` };
  return { events, length, asks: [...asks.values()] };
}

const rank = (e: SequenceEvent) => (e.kind === 'midi' && (e.data[0]! & 0xf0) === 0x80 ? 0 : 1);

/** The quarters a bar of the leader's grid is taken to be, where a sequence on it starts: its meter isn't heard. */
export const GRID_BAR = 4;

/**
 * A sequence on the clock's grid (decision 106): each step's `at` and `length` given in quarter notes at the grid's tempo,
 * made ms; and when it starts, ms on the grid's clock, the grid's first bar of `GRID_BAR` quarters at least `leadMs` after
 * `nowMs`. The grid's `origin` is its tick 0, in seconds on the same clock.
 */
export function onGrid(steps: readonly SequenceStep[], grid: Grid, nowMs: number, leadMs: number): { readonly steps: SequenceStep[]; readonly startMs: number } {
  const quarterMs = 60_000 / grid.bpm;
  const ms = (beats: number) => Math.round(beats * quarterMs);
  const bars = Math.ceil((nowMs + leadMs - grid.origin * 1000) / (quarterMs * GRID_BAR));
  return {
    steps: steps.map((s) => ({ ...s, at: ms(s.at), ...('length' in s && s.length !== undefined ? { length: ms(s.length) } : {}) }) as SequenceStep),
    startMs: grid.origin * 1000 + bars * GRID_BAR * quarterMs,
  };
}
