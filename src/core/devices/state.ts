/**
 * A device's state (cell-universe#62): its driver's parameters, each with a value or none and where that value came
 * from. A fader, a filter, a jack's mode, a device's MIDI channel: each is a parameter. What it changes is its aspect (not its effect: an effect is audio's here, decision 073).
 * Some change the sound, some change where signals flow (USB 1/2 in place of an input, MIDI Thru), and some only change
 * how the device is reached (its channel). Following what a device sends, reading it, sending to it and the person's
 * word all write into one state. A preset is a partial assignment; a snapshot is a full one that was read. Applying
 * either is a diff against the state, whose way back is what was known. Pure: messages and times come in, a state goes
 * out.
 */
import type { Jack } from './jacks';
import type { ControlPart } from './remote-control';

/** What a parameter changes: the sound, where a signal flows, or only how the device is reached. */
export type ParameterAspect = 'sound' | 'flow' | 'reach';

/** The values a parameter takes, as its address carries them (a CC's 0–127; a menu's choices numbered from 0). */
export type ParameterDomain =
  | { readonly kind: 'range'; readonly lo: number; readonly hi: number }
  /** Off below `on`, on from it. */
  | { readonly kind: 'switch'; readonly on: number }
  /** Each choice from its value up to the next one's. */
  | { readonly kind: 'choice'; readonly choices: readonly { readonly from: number; readonly label: string }[] };

/**
 * Where a parameter is set and heard. A CC or a program change goes on a part's channel. A menu is set only on the
 * device or in its maker's tool: nothing here sends it or hears it, so only a read or the person's word knows its value.
 */
export type ParameterAddress =
  { readonly kind: 'cc'; readonly part: string; readonly number: number } | { readonly kind: 'program'; readonly part: string } | { readonly kind: 'menu'; readonly where: string };

/** A jack's mode a parameter's values select (`usb-1-2` lit puts the computer's USB 1/2 in INPUT 7's place): from `at[0]` to `at[1]`. */
export interface Selects {
  readonly jack: string;
  readonly mode: string;
  readonly at: readonly [number, number];
}

/** A parameter a driver declares (#62 step 1): what it is, what it changes, where it is reached, and where that was read. */
export interface DeviceParameter {
  readonly id: string;
  readonly name: string;
  readonly aspect: ParameterAspect;
  readonly domain: ParameterDomain;
  readonly address: ParameterAddress;
  /** The jack modes its values select: a `flow` parameter's view as a setup's `modes` (decision 055). */
  readonly selects?: readonly Selects[];
  /**
   * Setting it recalls the device's own stored set (a scene): every parameter a message reaches is set at once to what
   * the set holds. What they were set to is not known until heard or read again.
   */
  readonly recalls?: boolean;
  /** Its value as the device leaves the factory, where its source says one (decision 080): what is assumed until known. */
  readonly initial?: number;
  readonly seen: string;
}

/** How a value is known: read from the device, heard as it sent it, sent from here, said by the person, or assumed (a default). */
export type Provenance = 'read' | 'heard' | 'sent' | 'said' | 'assumed';

/** A parameter's value as known: the value, how, and when (an ISO time). */
export interface Known {
  readonly value: number;
  readonly how: Provenance;
  readonly at: string;
}

/** A device's state: each parameter known by its id; one absent is unknown. */
export interface ParameterState {
  readonly values: Readonly<Record<string, Known>>;
}

export const UNKNOWN_STATE: ParameterState = { values: {} };

/** A value as its domain has it: clamped into a range, a switch's off as 0 and on as 127, a choice as the choice's own value. */
export function clampTo(domain: ParameterDomain, value: number): number {
  const v = Math.round(value);
  if (domain.kind === 'range') return Math.max(domain.lo, Math.min(domain.hi, v));
  if (domain.kind === 'switch') return v >= domain.on ? 127 : 0;
  const choice = [...domain.choices].reverse().find((c) => v >= c.from) ?? domain.choices[0]!;
  return choice.from;
}

/** A value in words: a switch's on or off, a choice's label, else the number. */
export function valueWords(p: DeviceParameter, value: number): string {
  if (p.domain.kind === 'switch') return value >= p.domain.on ? 'on' : 'off';
  if (p.domain.kind === 'choice') return [...p.domain.choices].reverse().find((c) => value >= c.from)?.label ?? String(value);
  return String(value);
}

/** The state with each value given known as `how` at `at`; ids not among the parameters are passed by, values clamped. */
export function assign(state: ParameterState, parameters: readonly DeviceParameter[], values: Readonly<Record<string, number>>, how: Provenance, at: string): ParameterState {
  const next: Record<string, Known> = { ...state.values };
  for (const p of parameters) {
    const v = values[p.id];
    if (v !== undefined && Number.isFinite(v)) next[p.id] = { value: clampTo(p.domain, v), how, at };
  }
  return { values: next };
}

/** Whether a parameter is reached by MIDI, so a recalled set may have changed it. */
const overMidi = (p: DeviceParameter) => p.address.kind !== 'menu';

/**
 * The state after a message the device sent (`heard`) or the app sent it (`sent`), on its parts' channels (1–16, by part
 * id). A control change of a parameter's CC sets it. A program change sets its parameter, and where that parameter
 * recalls a set, it forgets every other parameter MIDI reaches. Anything else leaves the state as it was.
 */
export function follow(
  state: ParameterState,
  parameters: readonly DeviceParameter[],
  data: ArrayLike<number>,
  channels: Readonly<Record<string, number>>,
  how: 'heard' | 'sent',
  at: string,
): ParameterState {
  const status = data[0] ?? 0;
  const kind = status & 0xf0;
  const channel = (status & 0x0f) + 1;
  const on = (part: string) => channels[part] === channel;
  if (kind === 0xb0 && data.length >= 3) {
    const p = parameters.find((x) => x.address.kind === 'cc' && x.address.number === data[1] && on(x.address.part));
    return p ? assign(state, [p], { [p.id]: data[2]! }, how, at) : state;
  }
  if (kind === 0xc0 && data.length >= 2) {
    const p = parameters.find((x) => x.address.kind === 'program' && on(x.address.part));
    if (!p) return state;
    const kept = p.recalls ? Object.fromEntries(Object.entries(state.values).filter(([id]) => !parameters.some((x) => x.id === id && overMidi(x)))) : state.values;
    return assign({ values: kept }, [p], { [p.id]: data[1]! }, how, at);
  }
  return state;
}

/** What setting a parameter would do: its value now (none when unknown) and the one given. */
export interface Change {
  readonly parameter: DeviceParameter;
  readonly from?: Known;
  readonly to: number;
}

/**
 * Applying an assignment as a diff against the state (#62 step 4's rule, which decisions 045 and 056 each follow): what
 * changes, what would stay as it is, and the way back. The way back holds the values known before; `unknown` is what
 * has none, to be asked first (decision 022). A menu parameter can't be sent: it is `unsendable`, for the person to set
 * on the device.
 */
export function diff(
  state: ParameterState,
  parameters: readonly DeviceParameter[],
  values: Readonly<Record<string, number>>,
): {
  readonly changes: readonly Change[];
  readonly same: readonly string[];
  readonly back: Readonly<Record<string, number>>;
  readonly unknown: readonly string[];
  readonly unsendable: readonly string[];
} {
  const changes: Change[] = [];
  const same: string[] = [];
  const back: Record<string, number> = {};
  const unknown: string[] = [];
  const unsendable: string[] = [];
  for (const p of parameters) {
    const given = values[p.id];
    if (given === undefined) continue;
    const to = clampTo(p.domain, given);
    const from = state.values[p.id];
    if (from && from.value === to) {
      same.push(p.id);
      continue;
    }
    if (p.address.kind === 'menu') unsendable.push(p.id);
    changes.push({ parameter: p, ...(from ? { from } : {}), to });
    if (from) back[p.id] = from.value;
    else unknown.push(p.id);
  }
  return { changes, same, back, unknown, unsendable };
}

/** The messages that send the changes MIDI reaches, on their parts' channels (1–16), in the order given. */
export function messagesFor(changes: readonly Change[], channels: Readonly<Record<string, number>>): number[][] {
  const out: number[][] = [];
  for (const { parameter: p, to } of changes) {
    const a = p.address;
    if (a.kind === 'menu') continue;
    const channel = channels[a.part];
    if (!channel) continue;
    if (a.kind === 'cc') out.push([0xb0 | (channel - 1), a.number, to & 0x7f]);
    else out.push([0xc0 | (channel - 1), to & 0x7f]);
  }
  return out;
}

/** A jack's mode as the state knows it: the mode, and the value that selects it, as known. */
export interface KnownMode {
  readonly jack: string;
  readonly mode: string;
  readonly parameter: DeviceParameter;
  readonly known: Known;
}

/** The jack modes the state's known values select (#62 step 3): a `flow` parameter's view as a setup's `modes`. */
export function knownModes(state: ParameterState, parameters: readonly DeviceParameter[]): KnownMode[] {
  const out: KnownMode[] = [];
  for (const p of parameters) {
    const known = state.values[p.id];
    if (!known) continue;
    for (const s of p.selects ?? []) if (known.value >= s.at[0] && known.value <= s.at[1]) out.push({ jack: s.jack, mode: s.mode, parameter: p, known });
  }
  return out;
}

/** Where a setup's mode for a jack (its first mode where it names none) is not the mode the state knows. */
export interface ModeMismatch {
  readonly jack: string;
  /** The mode the setup expects. */
  readonly expected: string;
  readonly known: KnownMode;
}

/** The jacks whose mode in a setup (by jack id, absent its first) disagrees with what the state knows; a jack the state knows nothing of agrees. */
export function modeMismatches(state: ParameterState, parameters: readonly DeviceParameter[], jacks: readonly Jack[], modes: Readonly<Record<string, string>>): ModeMismatch[] {
  const out: ModeMismatch[] = [];
  for (const k of knownModes(state, parameters)) {
    const jack = jacks.find((j) => j.id === k.jack);
    if (!jack) continue;
    const expected = modes[k.jack] ?? jack.modes[0]!.id;
    if (expected !== k.mode) out.push({ jack: k.jack, expected, known: k });
  }
  return out;
}

/** The parameters a device's parts don't place: an address naming a part its driver doesn't have, said for the driver's test. */
export function strayParts(parameters: readonly DeviceParameter[], parts: readonly ControlPart[]): string[] {
  return parameters.filter((p) => p.address.kind !== 'menu' && !parts.some((x) => x.id === (p.address as { part: string }).part)).map((p) => p.id);
}
