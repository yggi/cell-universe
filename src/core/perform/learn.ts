/**
 * A controller's knob bound to a performance's knob (decision 115, #155): a control change, by the port it came in on,
 * its channel and its number, turns an instrument of cells' knob on the voices of one part on one instrument. Bound by
 * the person from the next control change heard, kept in this browser by the score it performs; keyed by the part and
 * the instrument rather than a voice's place, so it survives an edit of the performance. Pure.
 */
import { readChannelMessage } from '@yggi/webmidi/core';
import type { Performance } from './performance';

/** A control on a controller: the port's label, a channel from 1 to 16, a control change's number from 0 to 127. */
export interface Control {
  readonly port: string;
  readonly channel: number;
  readonly cc: number;
}

/** What a control turns: a knob of the instrument `to` on the voices of a part. */
export interface KnobTarget {
  readonly part: string;
  readonly to: string;
  readonly knob: string;
}

export interface KnobBinding extends KnobTarget {
  readonly control: Control;
}

/** A control change's control and its value as a share from 0 to 1, or undefined for any other message. */
export function controlOf(data: Uint8Array, port: string): { control: Control; share: number } | undefined {
  const m = readChannelMessage(data);
  if (m?.type !== 'control_change') return undefined;
  return { control: { port, channel: m.channel + 1, cc: m.code }, share: m.value / 127 };
}

export const sameControl = (a: Control, b: Control): boolean => a.port === b.port && a.channel === b.channel && a.cc === b.cc;
export const sameTarget = (a: KnobTarget, b: KnobTarget): boolean => a.part === b.part && a.to === b.to && a.knob === b.knob;

/** The bindings with one more: a knob has one control, and a control turns one knob, so whatever either had is let go. */
export const withBinding = (bindings: readonly KnobBinding[], b: KnobBinding): KnobBinding[] => [
  ...bindings.filter((x) => !sameTarget(x, b) && !sameControl(x.control, b.control)),
  b,
];

export const withoutBinding = (bindings: readonly KnobBinding[], t: KnobTarget): KnobBinding[] => bindings.filter((x) => !sameTarget(x, t));

/** The voices a binding turns, by their place in the performance: every voice of its part on its instrument. */
export const voicesTurned = (p: Performance, t: KnobTarget): number[] => p.voicings.flatMap((v, i) => (v.part === t.part && v.to === t.to ? [i] : []));

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const isWord = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** Bindings read back from what was kept: each one whole, or left out. */
export function bindingsOf(v: unknown): KnobBinding[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((b: unknown) => {
    if (!b || typeof b !== 'object') return [];
    const { part, to, knob, control } = b as Record<string, unknown>;
    if (!isWord(part) || !isWord(to) || !isWord(knob) || !control || typeof control !== 'object') return [];
    const { port, channel, cc } = control as Record<string, unknown>;
    if (!isWord(port) || !isInt(channel, 1, 16) || !isInt(cc, 0, 127)) return [];
    return [{ part, to, knob, control: { port, channel, cc } }];
  });
}

/** A control told in a few words: `CC 74 · ch 1 · port`. */
export const controlName = (c: Control): string => `CC ${c.cc} · ch ${c.channel} · ${c.port}`;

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
