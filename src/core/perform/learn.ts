/**
 * A controller's control bound to an instrument's knob, kept on the setup (decision 129, after 115): a control change, by
 * the device it came from, its channel and its number, turns a knob of an instrument (a page of cells, or a device's
 * voice) wherever that instrument plays while the setup is the one the app runs on: on its page, and on every voice of it
 * in a performance. Bound by the person from the next control change heard. Pure.
 */
import { readChannelMessage } from '@yggi/webmidi/core';
import { controlTarget, type SetupControl } from '../format/library';
import type { Performance } from './performance';

/** A control change as heard: the port it came in on, a channel from 1 to 16, a control's number from 0 to 119. */
export interface Heard {
  readonly port: string;
  readonly channel: number;
  readonly cc: number;
}

/** What a control turns: a knob of the voice `to` (an instrument's page, or a device's `<page>#<voice>`). */
export interface KnobTarget {
  readonly to: string;
  readonly knob: string;
}

/** A control change's control and its value as a share from 0 to 1; undefined for any other message, and for a channel mode message (120–127). */
export function controlOf(data: Uint8Array, port: string): { control: Heard; share: number } | undefined {
  const m = readChannelMessage(data);
  if (m?.type !== 'control_change' || m.code >= 120) return undefined;
  return { control: { port, channel: m.channel + 1, cc: m.code }, share: m.value / 127 };
}

/** A voice's id as a control's `to` and `voice`: `devices/ct#synth2` is the device's page and its voice. */
export function targetOf(id: string): { readonly to: string; readonly voice?: string } {
  const at = id.indexOf('#');
  return at < 0 ? { to: id } : { to: id.slice(0, at), voice: id.slice(at + 1) };
}

/** A control binding a knob: the device it comes from, its channel and number, and the knob it turns. */
export const bindingOf = (from: string, heard: Pick<Heard, 'channel' | 'cc'>, t: KnobTarget): SetupControl => ({
  from,
  channel: heard.channel,
  cc: heard.cc,
  ...targetOf(t.to),
  knob: t.knob,
});

const sameControl = (a: Pick<SetupControl, 'from' | 'channel' | 'cc'>, b: Pick<SetupControl, 'from' | 'channel' | 'cc'>) =>
  a.from === b.from && a.channel === b.channel && a.cc === b.cc;
const turns = (c: SetupControl, t: KnobTarget) => controlTarget(c) === t.to && c.knob === t.knob;

/** The control a knob is bound to, where one is. */
export const controlFor = (controls: readonly SetupControl[], t: KnobTarget): SetupControl | undefined => controls.find((c) => turns(c, t));

/** The controls with one more: a knob has one control, and a control turns one knob, so whatever either had is let go. */
export const withControl = (controls: readonly SetupControl[], c: SetupControl): SetupControl[] => [
  ...controls.filter((x) => !sameControl(x, c) && !turns(x, { to: controlTarget(c), knob: c.knob })),
  c,
];

export const withoutControl = (controls: readonly SetupControl[], t: KnobTarget): SetupControl[] => controls.filter((x) => !turns(x, t));

/** The controls a control change from a device turns. */
export const controlsHeard = (controls: readonly SetupControl[], from: string, heard: Pick<Heard, 'channel' | 'cc'>): SetupControl[] =>
  controls.filter((c) => sameControl(c, { from, ...heard }));

/** The voices of a performance a control turns, by their place: every voice on its instrument, whatever part it plays. */
export const voicesTurned = (p: Performance, c: Pick<SetupControl, 'to' | 'voice'>): number[] => p.voicings.flatMap((v, i) => (v.to === controlTarget(c) ? [i] : []));

/** A control told in a few words: `CC 74 · ch 1 · Faderfox`, the device by its title, by the name it has there where one is given. */
export const controlName = (c: Pick<SetupControl, 'channel' | 'cc'>, device: string, named?: string): string =>
  `${named ? `${named} · ` : ''}CC ${c.cc} · ch ${c.channel} · ${device}`;

/**
 * A binding kept in this browser by the score it performed, as decision 115 kept them, read to move onto a setup: its
 * port by its label, channel and number, and the knob it turned on an instrument; one not whole is left out.
 */
export interface KeptBinding {
  readonly port: string;
  readonly channel: number;
  readonly cc: number;
  readonly to: string;
  readonly knob: string;
}

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const isWord = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** Every binding kept in this browser by score (decision 115's `performance.knob-bindings`), whole ones alone. */
export function keptBindingsOf(v: unknown): KeptBinding[] {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return [];
  return Object.values(v as Record<string, unknown>).flatMap((list) =>
    (Array.isArray(list) ? list : []).flatMap((b: unknown) => {
      if (!b || typeof b !== 'object') return [];
      const { to, knob, control } = b as Record<string, unknown>;
      if (!isWord(to) || !isWord(knob) || !control || typeof control !== 'object') return [];
      const { port, channel, cc } = control as Record<string, unknown>;
      if (!isWord(port) || !isInt(channel, 1, 16) || !isInt(cc, 0, 119)) return [];
      return [{ port, channel, cc, to, knob }];
    }),
  );
}

/**
 * Bindings kept in this browser moved onto a setup's controls: each by the device page its port is (`deviceOf`), a knob
 * kept on two scores once (the later kept); those whose port is no device's are left, to move once it is.
 */
export function movedBindings(
  controls: readonly SetupControl[],
  kept: readonly KeptBinding[],
  deviceOf: (port: string) => string | undefined,
): { readonly controls: SetupControl[]; readonly moved: number; readonly left: KeptBinding[] } {
  let out = [...controls];
  let moved = 0;
  const left: KeptBinding[] = [];
  for (const b of kept) {
    const from = deviceOf(b.port);
    if (!from) {
      left.push(b);
      continue;
    }
    out = withControl(out, bindingOf(from, b, b));
    moved++;
  }
  return { controls: out, moved, left };
}

/**
 * Only the latest of many: `run` given each value pushed, never two at once, and while one runs, only the last value
 * pushed meanwhile runs after it; none is lost but those another overtook. A controller's knob at 30 Hz is turned as
 * fast as a turn completes.
 */
export function latest<T>(run: (v: T) => Promise<unknown>): (v: T) => void {
  let busy = false;
  let next: { v: T } | undefined;
  const go = (v: T): void => {
    busy = true;
    void Promise.resolve()
      .then(() => run(v))
      .catch(() => {})
      .then(() => {
        busy = false;
        const n = next;
        next = undefined;
        if (n) go(n.v);
      });
  };
  return (v) => {
    if (busy) next = { v };
    else go(v);
  };
}
