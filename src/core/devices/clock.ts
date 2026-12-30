/**
 * How a device takes and sends a clock (decision 080): MIDI clock on its MIDI jacks, switched by a parameter of its state
 * (decision 074, a menu on both devices so far), passed on or not when it follows, and clock pulses on its pulse jacks at
 * a rate a parameter chooses. Each with its source. Pure: the declarations and the values known come in, words go out.
 */
import type { DeviceParameter, ParameterState } from './state';

/** A parameter's values for which something is on: from `on[0]` to `on[1]`, both included. */
export interface ClockSwitch {
  readonly parameter: string;
  readonly on: readonly [number, number];
}

/** A pulse jack's rate: fixed, or a parameter's value read as pulses a quarter note. */
export type PulseRate = { readonly ppqn: number } | { readonly parameter: string; readonly ppqn: Readonly<Record<number, number>> };

export interface DeviceClock {
  /** MIDI clock it follows: on which jacks it is heard, when, and the tempi it follows. */
  readonly takes?: { readonly jacks: readonly string[]; readonly when?: ClockSwitch; readonly range?: readonly [number, number]; readonly seen: string };
  /** MIDI clock it sends: on which jacks, when, and whether it sends the clock it follows (else only its own). */
  readonly sends?: { readonly jacks: readonly string[]; readonly when?: ClockSwitch; readonly passes: boolean; readonly seen: string };
  /** Its pulse jacks, each in or out, at a rate. */
  readonly pulses?: readonly { readonly jack: string; readonly rate: PulseRate; readonly seen: string }[];
  /** Whether it follows Start and Stop, where its source says. */
  readonly runs?: { readonly follows: boolean; readonly seen: string };
  /** A run of its own it leads, started, stopped and continued from its page (decision 167): this computer's (decision 095). */
  readonly leads?: { readonly seen: string };
}

/** A value of a device's parameter: as known in its state, else as it leaves the factory (assumed), else unknown. */
export function valueOf(parameters: readonly DeviceParameter[], state: ParameterState | undefined, id: string): { readonly value: number; readonly how: string } | undefined {
  const known = state?.values[id];
  if (known) return { value: known.value, how: known.how };
  const initial = parameters.find((p) => p.id === id)?.initial;
  return initial === undefined ? undefined : { value: initial, how: 'assumed' };
}

/** Whether a switch is on: yes, no, or unknown (its parameter's value unknown); no switch is always on. */
export function switchOn(sw: ClockSwitch | undefined, parameters: readonly DeviceParameter[], state: ParameterState | undefined): boolean | undefined {
  if (!sw) return true;
  const v = valueOf(parameters, state, sw.parameter);
  return v === undefined ? undefined : v.value >= sw.on[0] && v.value <= sw.on[1];
}

/** A pulse jack's rate in pulses a quarter note, or undefined where its parameter's value is unknown. */
export function pulseRate(rate: PulseRate, parameters: readonly DeviceParameter[], state: ParameterState | undefined): number | undefined {
  if ('ppqn' in rate && typeof rate.ppqn === 'number') return rate.ppqn;
  const r = rate as { parameter: string; ppqn: Readonly<Record<number, number>> };
  const v = valueOf(parameters, state, r.parameter);
  return v === undefined ? undefined : r.ppqn[v.value];
}

/** A clock of a device's own as it is run from here: a parameter each. */
export interface DeviceTransport {
  /** A switch: on, it runs. */
  readonly play: string;
  /** What lets go everything held, pressed as it is stopped. */
  readonly silence?: string;
  /** Where it comes from: its first choice the device's own, any other one it follows. */
  readonly source?: string;
  /** What else it is set by, each by a word. */
  readonly controls: readonly { readonly parameter: string; readonly label: string }[];
}
