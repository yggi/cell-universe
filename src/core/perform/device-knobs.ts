/**
 * A device's voice with knobs of its own (decision 117, #157): a performance's knobs on a part played on a device are its
 * driver's sound parameters on that voice's part (decision 074), each a share from 0 to 1 kept by a word made of the
 * parameter's id, sent as the control change or NRPN its driver documents. A patch's program, a choice or a switch is
 * no knob: a knob sweeps a range. Pure.
 */
import { messagesFor, type DeviceParameter } from '../devices/state';

/** A knob on a device's voice: its key in a voicing's `knobs`, the parameter's name, and where it rests. */
export interface DeviceKnob {
  readonly name: string;
  readonly label: string;
  readonly parameter: DeviceParameter;
  /** Its share at rest: the factory's value where its source says one, else its range's middle. */
  readonly value: number;
}

/** A parameter's id as a voicing's knob is keyed (a word): `synth1.cutoff` is `synth1_cutoff`. */
export const knobKey = (id: string): string => id.replace(/\W+/g, '_');

const rangeOf = (p: DeviceParameter) => (p.domain.kind === 'range' ? p.domain : undefined);

/** A voice's knobs: its part's sound parameters a message reaches over a range, the part's name left off their labels. */
export function deviceKnobs(parameters: readonly DeviceParameter[], part: string, partLabel = ''): DeviceKnob[] {
  return parameters.flatMap((p) => {
    const r = rangeOf(p);
    const a = p.address;
    if (p.aspect !== 'sound' || p.recalls || !r || r.hi <= r.lo || (a.kind !== 'cc' && a.kind !== 'nrpn') || a.part !== part) return [];
    const rest = p.initial !== undefined ? (p.initial - r.lo) / (r.hi - r.lo) : 0.5;
    const label = partLabel && p.name.startsWith(`${partLabel} `) ? p.name.slice(partLabel.length + 1) : p.name;
    return [{ name: knobKey(p.id), label, parameter: p, value: Math.max(0, Math.min(1, rest)) }];
  });
}

/** A share of a knob's range as the value its message carries. */
export function valueOf(k: DeviceKnob, share: number): number {
  const r = rangeOf(k.parameter)!;
  return Math.round(r.lo + Math.max(0, Math.min(1, share)) * (r.hi - r.lo));
}

/** The messages that set a voice's knobs, each as its driver documents it, on the voice's channel (1–16). */
export function knobMessages(knobs: readonly DeviceKnob[], shares: Readonly<Record<string, number>>, channel: number): number[][] {
  const changes = knobs.flatMap((k) => (shares[k.name] === undefined ? [] : [{ parameter: k.parameter, to: valueOf(k, shares[k.name]!) }]));
  return messagesFor(changes, Object.fromEntries(knobs.map((k) => [(k.parameter.address as { part: string }).part, channel])));
}

/** A sixteenth at a tempo, in ms: the least time between two messages of one knob as it sweeps (webmidi decision 014). */
export const sixteenthMs = (bpm: number): number => 60000 / bpm / 4;

/**
 * When a knob's next message may go, given when its last went (ms, or undefined for none) and the least time between:
 * now (0) or after a wait. A sweep faster than that sends its latest value when the wait is over.
 */
export const waitFor = (last: number | undefined, now: number, least: number): number => (last === undefined ? 0 : Math.max(0, last + least - now));
