/**
 * A device's voice with knobs of its own (decisions 117 and 119, #157): a performance's knobs on a part played on a
 * device are its driver's sound parameters on that voice's part (decision 074), and the controls the person learned on
 * its page on that voice's channel (decision 027), each a share from 0 to 1 kept by a word made of the parameter's id,
 * sent as the control change, NRPN or program change documented or learned. A choice (a patch, an oscillator's type)
 * is picked, not swept, and kept in a voicing's `chosen` as the device labels it (`synth2_patch: 6`); a switch is no
 * knob. Pure.
 */
import { messagesFor, programName, type DeviceParameter } from '../devices/state';
import { addressOf, learnedImpact, type DeviceControl } from '../midi/controls';
import { choiceOf, type Choice } from './performance';

/** A knob on a device's voice: its key in a voicing's `knobs`, the parameter's name, and where it rests. */
export interface DeviceKnob {
  readonly name: string;
  readonly label: string;
  readonly parameter: DeviceParameter;
  /** Its share at rest: the factory's value where its source says one, else its range's middle (a choice's first). */
  readonly value: number;
  /** A choice's labels, in order: picked, not swept. */
  readonly choices?: readonly string[];
  /** Learned on the device's page, not documented by a driver: its impact the person's (decision 073). */
  readonly learned?: boolean;
}

/** A parameter's id as a voicing's knob is keyed (a word): `synth1.cutoff` is `synth1_cutoff`. */
export const knobKey = (id: string): string => id.replace(/\W+/g, '_');

const rangeOf = (p: DeviceParameter) => (p.domain.kind === 'range' ? p.domain : undefined);
const choicesOf = (p: DeviceParameter) => (p.domain.kind === 'choice' && p.domain.choices.length > 1 ? p.domain.choices : undefined);

/**
 * A voice's knobs: its part's sound parameters a message reaches over a range or a choice (a patch a program change
 * recalls among them, first), the part's name left off their labels.
 */
export function deviceKnobs(parameters: readonly DeviceParameter[], part: string, partLabel = ''): DeviceKnob[] {
  const knobs = parameters.flatMap((p): DeviceKnob[] => {
    const r = rangeOf(p);
    const c = choicesOf(p);
    const a = p.address;
    if (p.aspect !== 'sound' || a.kind === 'menu' || a.part !== part) return [];
    if (!(r && r.hi > r.lo && (a.kind === 'cc' || a.kind === 'nrpn')) && !c) return [];
    if (p.recalls && a.kind !== 'program') return [];
    const own = partLabel && p.name.startsWith(`${partLabel} `) ? p.name.slice(partLabel.length + 1) : p.name;
    // (one for a single program says which: another of that number may stand beside it)
    const chosen = p.when && parameters.find((x) => x.id === p.when!.parameter);
    const label = p.when && chosen ? `${own}, on ${programName(chosen, p.when.value) ?? `program ${p.when.value + 1}`}` : own;
    if (c) {
      const at = p.initial === undefined ? 0 : c.reduce((i, x, j) => (x.from <= p.initial! ? j : i), 0);
      return [{ name: knobKey(p.id), label, parameter: p, value: at / (c.length - 1), choices: c.map((x) => x.label) }];
    }
    const rest = p.initial !== undefined ? (p.initial - r!.lo) / (r!.hi - r!.lo) : 0.5;
    return [{ name: knobKey(p.id), label, parameter: p, value: Math.max(0, Math.min(1, rest)) }];
  });
  return [...knobs.filter((k) => k.parameter.recalls), ...knobs.filter((k) => !k.parameter.recalls)];
}

/**
 * The controls the person learned on a device's page as knobs of its voice on `channel` (its part `part`): each
 * controller and NRPN, swept from 0 to 127 (an NRPN by its coarse half, Data Entry's CC 6), keyed `learned_` and its
 * address; a driver's own parameter at the same address keeps its place.
 */
export function learnedKnobs(controls: readonly DeviceControl[], part: string, channel: number, documented: readonly DeviceKnob[] = []): DeviceKnob[] {
  const taken = new Set(documented.map((k) => k.parameter.address).map((a) => (a.kind === 'cc' ? `cc ${a.number}` : a.kind === 'nrpn' ? `nrpn ${a.msb * 128 + a.lsb}` : '')));
  return controls.flatMap((c): DeviceKnob[] => {
    if (c.source !== 'learned' || c.channel !== channel || (c.kind !== 'cc' && c.kind !== 'nrpn') || c.number === undefined) return [];
    if (taken.has(`${c.kind} ${c.number}`)) return [];
    const address: DeviceParameter['address'] =
      c.kind === 'cc' ? { kind: 'cc', part, number: c.number } : { kind: 'nrpn', part, msb: Math.floor(c.number / 128), lsb: c.number % 128 };
    const parameter: DeviceParameter = {
      id: `learned.${addressOf(c).replace(/\W+/g, '_')}`,
      name: c.name,
      aspect: 'sound',
      domain: { kind: 'range', lo: 0, hi: 127 },
      address,
      seen: `learned on the device's page, ${learnedImpact(c)} as the person said`,
    };
    return [{ name: knobKey(parameter.id), label: c.name, parameter, value: 0.5, learned: true }];
  });
}

/** A share of a knob's range as the value its message carries. */
export function valueOf(k: DeviceKnob, share: number): number {
  const r = rangeOf(k.parameter)!;
  return Math.round(r.lo + Math.max(0, Math.min(1, share)) * (r.hi - r.lo));
}

/** The choice a knob rests on, as a voicing keeps it: the factory's where its source says one, else the first. */
export const restingChoice = (k: DeviceKnob): Choice => choiceOf(k.choices?.[Math.round(k.value * ((k.choices?.length ?? 1) - 1))] ?? '');

/** The value a choice's message carries, by its label; undefined where the knob has no such choice. */
export function choiceValue(k: DeviceKnob, chosen: Choice): number | undefined {
  const c = choicesOf(k.parameter);
  const at = k.choices?.indexOf(String(chosen)) ?? -1;
  return c && at >= 0 ? c[at]!.from : undefined;
}

/**
 * The messages that set a voice's knobs, each as its driver documents it, on the voice's channel (1–16): a patch
 * recalled first, since a recall sets every other parameter of its part, then the rest over it.
 */
export function knobMessages(
  knobs: readonly DeviceKnob[],
  shares: Readonly<Record<string, number>> = {},
  channel: number,
  chosen: Readonly<Record<string, Choice>> = {},
): number[][] {
  const ordered = [...knobs.filter((k) => k.parameter.recalls), ...knobs.filter((k) => !k.parameter.recalls)];
  const changes = ordered.flatMap((k) => {
    if (k.choices) {
      const to = chosen[k.name] === undefined ? undefined : choiceValue(k, chosen[k.name]!);
      return to === undefined ? [] : [{ parameter: k.parameter, to }];
    }
    return shares[k.name] === undefined ? [] : [{ parameter: k.parameter, to: valueOf(k, shares[k.name]!) }];
  });
  return messagesFor(changes, Object.fromEntries(knobs.map((k) => [(k.parameter.address as { part: string }).part, channel])));
}

/** A sixteenth at a tempo, in ms: the least time between two messages of one knob as it sweeps (webmidi decision 014). */
export const sixteenthMs = (bpm: number): number => 60000 / bpm / 4;

/**
 * When a knob's next message may go, given when its last went (ms, or undefined for none) and the least time between:
 * now (0) or after a wait. A sweep faster than that sends its latest value when the wait is over.
 */
export const waitFor = (last: number | undefined, now: number, least: number): number => (last === undefined ? 0 : Math.max(0, last + least - now));
