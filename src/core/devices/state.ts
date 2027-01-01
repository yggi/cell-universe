/**
 * A device's state (cell-universe#62): its driver's parameters, each with a value or none and where that value came
 * from. A fader, a filter, a jack's mode, a device's MIDI channel: each is a parameter. What it changes is its aspect (not its effect: an effect is audio's here, decision 073).
 * Some change the sound, some change where signals flow (USB 1/2 in place of an input, MIDI Thru), and some only change
 * how the device is reached (its channel). Following what a device sends, reading it, sending to it and the person's
 * word all write into one state. A preset is a partial assignment; a snapshot is a full one that was read. Applying
 * either is a diff against the state, whose way back is what was known. Pure: messages and times come in, a state goes
 * out.
 */
import type { Impact } from './impacts';
import type { Jack } from './jacks';
import type { ControlPart } from './remote-control';

/** What a parameter changes: the sound, where a signal flows, or only how the device is reached. */
export type ParameterAspect = 'sound' | 'flow' | 'reach';

/** The values a parameter takes, as its address carries them (a CC's 0–127; a menu's choices numbered from 0). */
export type ParameterDomain =
  | { readonly kind: 'range'; readonly lo: number; readonly hi: number }
  /** Off below `on`, on from it. */
  | { readonly kind: 'switch'; readonly on: number }
  /** Each choice from its value up to the next one's, or up to its own `to` where it says one: a value past that is none of them. */
  | { readonly kind: 'choice'; readonly choices: readonly { readonly from: number; readonly label: string; readonly to?: number }[] };

/**
 * Where a parameter is set and heard. A CC, an NRPN (CC 99 and 98 select it, Data Entry's coarse half, CC 6, carries its
 * 7-bit value) or a program change goes on a part's channel. A menu is set only on the device or in its maker's tool:
 * nothing here sends it or hears it, so only a read or the person's word knows its value.
 *
 * An NRPN some parameters share (the Circuit Tracks' LFO flags, decision 153) gives each a `band` of its values, from
 * `band[0]` to `band[1]`: the parameter's value `v` goes on the wire as `band[0] + v`, and a value heard there sets the
 * parameter whose band holds it, as `value - band[0]`.
 *
 * A `fine` NRPN carries 14 bits, 0–16383: Data Entry's coarse half (CC 6) the top seven, its fine half (CC 38) the low
 * seven, as the microcell control protocol takes them (a coarse half alone stands for `v << 7 | v`, the whole range).
 */
export type ParameterAddress =
  | { readonly kind: 'cc'; readonly part: string; readonly number: number }
  | { readonly kind: 'nrpn'; readonly part: string; readonly msb: number; readonly lsb: number; readonly band?: readonly [number, number]; readonly fine?: boolean }
  /** A program change, after a Bank Select (CC 0) where `bank` is given. */
  | { readonly kind: 'program'; readonly part: string; readonly bank?: number }
  | { readonly kind: 'menu'; readonly where: string };

/** A jack's mode a parameter's values select (`usb-1-2` lit puts the computer's USB 1/2 in INPUT 7's place): from `at[0]` to `at[1]`. */
export interface Selects {
  readonly jack: string;
  readonly mode: string;
  readonly at: readonly [number, number];
}

/** Which program each value of a parameter chooses, where its range counts through them. */
export interface ProgramValues {
  /** What each is called, from the first. */
  readonly names?: readonly string[];
  /** What some are called, by number from 0, where only those are named: a device's page's names (decision 212), before `names`. */
  readonly named?: Readonly<Record<number, string>>;
  /** The program its highest value is. */
  readonly last: number;
  /** The program that means none of its own. */
  readonly none?: number;
  /** What plays in its place then, by its row in the device's graph: the row is that one by another name. */
  readonly as?: string;
}

/** The program a parameter stands for (decision 212): the parameter that chooses it, at that value; while another plays, it is none of the device's. */
export interface WhenProgram {
  readonly parameter: string;
  readonly value: number;
}

/** A program's name, by number from 0: its own, or none. */
export const programName = (p: Pick<DeviceParameter, 'programs'>, program: number): string | undefined => p.programs?.named?.[program] ?? p.programs?.names?.[program];

/** Whether a parameter stands now: always, or while its program is known to play. */
export const standsNow = (p: Pick<DeviceParameter, 'when'>, value: (parameter: string) => number | undefined): boolean => !p.when || value(p.when.parameter) === p.when.value;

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
   * Setting it recalls the device's own stored set (a scene, a patch): every parameter a message reaches on its part is
   * set at once to what the set holds. What they were set to is not known until heard or read again.
   */
  readonly recalls?: boolean;
  /** The other parts a recall sets too (a Circuit Tracks project its synths and drums, decision 153), by id. */
  readonly reaches?: readonly string[];
  /** The menu settings its set holds too, by id, which no message reaches: known before, not after (a mixer's scene, its effects' knobs; decision 227). */
  readonly recallsMenus?: readonly string[];
  /**
   * What recalling loses, for a program change (decision 153): in a line, what goes that was not saved on the device,
   * and its impact where it is more than a parameter's (a project loaded over the one playing is destructive).
   */
  readonly loses?: { readonly says: string; readonly impact?: Impact };
  /** Its value as the device leaves the factory, where its source says one (decision 080): what is assumed until known. */
  readonly initial?: number;
  /** What a range's two ends read as on the device, where they aren't the numbers its address carries (a tempo of 40 to 240 bpm over 14 bits). */
  readonly reads?: { readonly lo: number; readonly hi: number; readonly unit?: string; readonly step?: number };
  /**
   * A knob the voice is played by (a Circuit Tracks synth's eight macros, decision 181): where any of a part's
   * parameters says so, its Play page shows those and its patch alone, the rest being the patch's editing.
   */
  readonly played?: boolean;
  /** Its word where it stands beside others of its part, in place of its name (`runs by`). */
  readonly word?: string;
  /** Its values count through programs, where it chooses one: a slot of the device's, an instrument. */
  readonly programs?: ProgramValues;
  /** The program it stands for, where its address is something else under another (decision 212). */
  readonly when?: WhenProgram;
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
  /** The NRPN last selected on each channel (1–16), by CC 99 and 98, which the next Data Entry sets. */
  readonly nrpn?: Readonly<Record<number, readonly [number, number]>>;
  /** The bank last selected on each channel (1–16), by CC 0, where the device's programs are told apart by one. */
  readonly bank?: Readonly<Record<number, number>>;
}

export const UNKNOWN_STATE: ParameterState = { values: {} };

/** A value as its domain has it: clamped into a range, a switch's off as 0 and on as its top (127, or 16383 of 14 bits, so it is still on when it is read again), a choice as the choice's own value. */
export function clampTo(domain: ParameterDomain, value: number): number {
  const v = Math.round(value);
  if (domain.kind === 'range') return Math.max(domain.lo, Math.min(domain.hi, v));
  if (domain.kind === 'switch') return v < domain.on ? 0 : domain.on > 127 ? 16383 : 127;
  const choice = [...domain.choices].reverse().find((c) => v >= c.from);
  // (between choices that say where they end, a value is what it is)
  if (domain.choices.some((c) => c.to !== undefined) && (!choice || (choice.to !== undefined && v > choice.to))) return v;
  return (choice ?? domain.choices[0]!).from;
}

/** A value in words: a switch's on or off, a choice's label, else the number. */
export function valueWords(p: DeviceParameter, value: number): string {
  if (p.domain.kind === 'switch') return value >= p.domain.on ? 'on' : 'off';
  if (p.domain.kind === 'choice') {
    const c = [...p.domain.choices].reverse().find((x) => value >= x.from);
    return c && (c.to === undefined || value <= c.to) ? c.label : String(value);
  }
  // (a program without a name beside named ones is counted as they are, from 1)
  if (p.programs?.named) return p.programs.named[value] ?? (p.address.kind === 'program' && !p.reads ? `program ${value + 1}` : String(value));
  if (p.reads && p.domain.kind === 'range') {
    const { lo, hi, unit, step } = p.reads;
    const at = lo + ((hi - lo) * (value - p.domain.lo)) / (p.domain.hi - p.domain.lo || 1);
    return `${step === 1 ? Math.round(at) : Number(at.toFixed(2))}${unit ? ` ${unit}` : ''}`;
  }
  return String(value);
}

/** The state with each value given known as `how` at `at`; ids not among the parameters are passed by, values clamped. */
export function assign(state: ParameterState, parameters: readonly DeviceParameter[], values: Readonly<Record<string, number>>, how: Provenance, at: string): ParameterState {
  const next: Record<string, Known> = { ...state.values };
  for (const p of parameters) {
    const v = values[p.id];
    if (v !== undefined && Number.isFinite(v)) next[p.id] = { value: clampTo(p.domain, v), how, at };
  }
  return { ...state, values: next };
}

/** The part a parameter is reached on; none for a menu. */
export const partOfParameter = (p: DeviceParameter): string | undefined => (p.address.kind === 'menu' ? undefined : p.address.part);

/** Whether recalling `by` sets `p`: reached by MIDI on the same part, or on a part it `reaches`; a menu only where it says so. */
export const recalledBy = (by: DeviceParameter, p: DeviceParameter): boolean =>
  p.address.kind === 'menu' ? !!by.recallsMenus?.includes(p.id) : partOfParameter(p) === partOfParameter(by) || (by.reaches ?? []).includes(partOfParameter(p) ?? '');

/** The state with everything a recall sets forgotten: what is known stays only where the recall doesn't reach. */
export function forgetRecalled(state: ParameterState, parameters: readonly DeviceParameter[], by: DeviceParameter): ParameterState {
  return { ...state, values: Object.fromEntries(Object.entries(state.values).filter(([id]) => !parameters.some((x) => x.id === id && recalledBy(by, x)))) };
}

/** Whether a value heard on an NRPN is a parameter's: any value where it has the NRPN alone, else one in its band. */
const inBand = (a: ParameterAddress, v: number): boolean => a.kind !== 'nrpn' || !a.band || (v >= a.band[0] && v <= a.band[1]);
/** Whether a parameter's NRPN carries 14 bits. */
const isFine = (a: ParameterAddress): boolean => a.kind === 'nrpn' && !!a.fine;
/** Where a parameter's values start on the wire: its band's first, else 0. */
const bandOf = (a: ParameterAddress): number => (a.kind === 'nrpn' && a.band ? a.band[0] : 0);

/**
 * The state after a message the device sent (`heard`), the app sent it (`sent`) or a read of it gave back as messages (`read`), on its parts' channels (1–16, by part
 * id). A control change of a parameter's CC sets it; CC 99 and 98 select an NRPN on their channel, and Data Entry (CC 6)
 * then sets it. A program change sets its parameter, and where that parameter recalls a set, it forgets every other
 * parameter MIDI reaches on its part. Anything else leaves the state as it was.
 */
export function follow(
  state: ParameterState,
  parameters: readonly DeviceParameter[],
  data: ArrayLike<number>,
  channels: Readonly<Record<string, number>>,
  how: 'heard' | 'sent' | 'read',
  at: string,
): ParameterState {
  const status = data[0] ?? 0;
  const kind = status & 0xf0;
  const channel = (status & 0x0f) + 1;
  const on = (part: string) => channels[part] === channel;
  const value = (id: string) => state.values[id]?.value;
  if (kind === 0xb0 && data.length >= 3) {
    const [n, v] = [data[1]!, data[2]!];
    // (a name for one program is the control's while that plays, before its name under any; for another's, it is not its)
    const here = parameters.filter((x) => x.address.kind === 'cc' && x.address.number === n && on(x.address.part) && standsNow(x, value));
    const p = here.find((x) => x.when) ?? here[0];
    if (p) return assign(state, [p], { [p.id]: v }, how, at);
    // the bank the next program is of, kept only where the device's programs say theirs
    if (n === 0 && parameters.some((x) => x.address.kind === 'program' && x.address.bank !== undefined && on(x.address.part)))
      return { ...state, bank: { ...state.bank, [channel]: v } };
    // an NRPN's selection, kept per channel only where some parameter on that channel is an NRPN
    if ((n === 99 || n === 98) && parameters.some((x) => x.address.kind === 'nrpn' && on(x.address.part))) {
      const was = state.nrpn?.[channel] ?? [-1, -1];
      return { ...state, nrpn: { ...state.nrpn, [channel]: n === 99 ? [v, was[1]] : [was[0], v] } };
    }
    if (n === 6 || n === 38) {
      const sel = state.nrpn?.[channel];
      const q =
        sel &&
        [...parameters]
          .sort((a, b) => Number(!!b.when) - Number(!!a.when))
          .find(
            (x) =>
              standsNow(x, value) &&
              x.address.kind === 'nrpn' &&
              x.address.msb === sel[0] &&
              x.address.lsb === sel[1] &&
              on(x.address.part) &&
              (isFine(x.address) || inBand(x.address, v)),
          );
      if (!q) return state;
      if (isFine(q.address)) {
        const coarse = n === 6 ? v : (state.values[q.id]?.value ?? 0) >> 7;
        return assign(state, [q], { [q.id]: n === 6 ? (v << 7) | v : (coarse << 7) | v }, how, at);
      }
      return n === 6 ? assign(state, [q], { [q.id]: v - bandOf(q.address) }, how, at) : state;
    }
    return state;
  }
  if (kind === 0xc0 && data.length >= 2) {
    const all = parameters.filter((x) => x.address.kind === 'program' && on(x.address.part));
    const bank = state.bank?.[channel];
    const inBank = (x: DeviceParameter) => (x.address.kind === 'program' ? x.address.bank : undefined) === bank;
    // (bank 0 is where a device is until another is selected)
    const p = bank === undefined ? all[0] : (all.find(inBank) ?? (bank === 0 ? all.find((x) => x.address.kind === 'program' && x.address.bank === undefined) : undefined));
    if (!all.length) return state;
    // a program of a bank nothing names: what the part plays is not known any more
    if (!p) return forgetRecalled(state, parameters, all[0]!);
    return assign(p.recalls ? forgetRecalled(state, parameters, p) : state, [p], { [p.id]: data[1]! }, how, at);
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

/**
 * The messages that send the changes MIDI reaches, on their parts' channels (1–16), in the order given but a recall first:
 * a program change sent after a value would set it back to what the program holds.
 */
export function messagesFor(changes: readonly Change[], channels: Readonly<Record<string, number>>): number[][] {
  const out: number[][] = [];
  for (const { parameter: p, to } of [...changes.filter((c) => c.parameter.recalls), ...changes.filter((c) => !c.parameter.recalls)]) {
    const a = p.address;
    if (a.kind === 'menu') continue;
    const channel = channels[a.part];
    if (!channel) continue;
    const status = channel - 1;
    if (a.kind === 'cc') out.push([0xb0 | status, a.number, to & 0x7f]);
    else if (a.kind === 'nrpn' && a.fine) out.push([0xb0 | status, 99, a.msb], [0xb0 | status, 98, a.lsb], [0xb0 | status, 6, (to >> 7) & 0x7f], [0xb0 | status, 38, to & 0x7f]);
    else if (a.kind === 'nrpn') out.push([0xb0 | status, 99, a.msb], [0xb0 | status, 98, a.lsb], [0xb0 | status, 6, (bandOf(a) + to) & 0x7f]);
    else {
      if (a.bank !== undefined) out.push([0xb0 | status, 0, a.bank & 0x7f]);
      out.push([0xc0 | status, to & 0x7f]);
    }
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

/** How a value is known, in words: "heard at 11:32", "said at 10:05", "as it leaves the factory". */
export function knownWords(k: Pick<Known, 'how'> & { readonly at?: string }): string {
  if (k.how === 'assumed') return 'as it leaves the factory';
  const time = k.at && /T\d\d:\d\d/.test(k.at) ? ` at ${k.at.slice(11, 16)}` : '';
  return `${k.how}${time}`;
}

/**
 * An assignment planned (decision 153, the agent's `device_assign`): the diff, the messages that send what MIDI reaches
 * (a recall first), and its way back. A recall's way back is every value known over MIDI on what it recalls, its own
 * value first, since recalling it again resets them: so an Undo loads the program it was on, then sets them over it.
 */
export function assignmentPlan(
  state: ParameterState,
  parameters: readonly DeviceParameter[],
  values: Readonly<Record<string, number>>,
  channels: Readonly<Record<string, number>>,
): ReturnType<typeof diff> & { readonly messages: number[][] } {
  const d = diff(state, parameters, values);
  const back: Record<string, number> = { ...d.back };
  for (const c of d.changes)
    if (c.parameter.recalls)
      for (const p of parameters)
        if (p.address.kind !== 'menu' && recalledBy(c.parameter, p) && state.values[p.id] && back[p.id] === undefined) back[p.id] = state.values[p.id]!.value;
  return { ...d, back, messages: messagesFor(d.changes, channels) };
}
