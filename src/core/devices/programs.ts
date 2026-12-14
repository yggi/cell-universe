/**
 * A program change, one mechanism for every driver (decision 153): a program is a parameter whose address is a program
 * change on a part (decision 074) and which `recalls` what the device stored in that slot. MIDI 1.0's layer gives any
 * device one on its channel (`MIDI_PROGRAM`); a driver's own layers say its programs instead, each with what loading
 * one loses (`loses`: a patch's edits, a project's sequences). The app draws every driver's the same way, warns before
 * one that loses something (a warning the person may turn off), and offers to keep what plays first. Pure.
 */
import { IMPACT_WORDS, type Impact, type ImpactClass } from './impacts';
import type { Driver } from './driver';
import { recalledBy, valueWords, type DeviceParameter } from './state';

/** A program a device's part offers, on the channels set: what it is called, its channel and the values it takes, each in words. */
export interface ProgramSelect {
  /** Its parameter's id. */
  readonly id: string;
  readonly label: string;
  readonly part: string;
  /** 1–16. */
  readonly channel: number;
  /** The values it takes, as sent (0–127), each with its words as the device names it. */
  readonly values: readonly { readonly value: number; readonly label: string }[];
  /** Its impact: a parameter's unless loading it loses more. */
  readonly impact: Impact;
  /** What loading one loses, in a line. */
  readonly says: string;
  readonly seen: string;
  readonly parameter: DeviceParameter;
}

/** What a program change loses where its driver says nothing more: what the part played, unless the device saved it. */
export const PROGRAM_LOSES = 'Loading a program replaces what the part plays: changes not saved on the device are lost.';

/** Any device's program change on its channel (MIDI 1.0, decision 153): programs 1–128, what each recalls the device's own. */
export const MIDI_PROGRAM: DeviceParameter = {
  id: 'program',
  name: 'Program',
  aspect: 'sound',
  domain: { kind: 'range', lo: 0, hi: 127 },
  address: { kind: 'program', part: 'midi' },
  recalls: true,
  loses: { says: PROGRAM_LOSES },
  seen: 'MIDI 1.0 Detailed Specification: Program Change, 0–127 on a channel; what a program holds is the device’s own',
};

/** A program parameter's values, each with its words: a choice's own, else the range's numbers. */
function valuesOf(p: DeviceParameter): ProgramSelect['values'] {
  const d = p.domain;
  if (d.kind === 'choice') return d.choices.map((c) => ({ value: c.from, label: c.label }));
  if (d.kind === 'range') return Array.from({ length: d.hi - d.lo + 1 }, (_, i) => ({ value: d.lo + i, label: valueWords(p, d.lo + i) }));
  return [
    { value: 0, label: 'off' },
    { value: d.on, label: 'on' },
  ];
}

/** The programs its parameters offer, each on its part's channel (1–16); a part with no channel set offers none. */
export function programsOf(parameters: readonly DeviceParameter[], channels: Readonly<Record<string, number>>): ProgramSelect[] {
  return parameters.flatMap((p): ProgramSelect[] => {
    if (p.address.kind !== 'program') return [];
    const channel = channels[p.address.part];
    if (!channel) return [];
    return [
      {
        id: p.id,
        label: p.name,
        part: p.address.part,
        channel,
        values: valuesOf(p),
        impact: p.loses?.impact ?? 'parameter',
        says: p.loses?.says ?? PROGRAM_LOSES,
        seen: p.seen,
        parameter: p,
      },
    ];
  });
}

/** What a program change of each program parameter does (decision 073), on its channel: the impact its loss says. */
export function programImpacts(parameters: readonly DeviceParameter[], channels: Readonly<Record<string, number>>): ImpactClass[] {
  return programsOf(parameters, channels).map((s) => ({
    id: `program:${s.id}`,
    impact: s.impact,
    says: s.says,
    matches: (d) => d.length === 2 && d[0] === (0xc0 | (s.channel - 1)),
  }));
}

/** The message that loads a program's value (0–127) on its channel. */
export const programMessage = (s: Pick<ProgramSelect, 'channel'>, value: number): number[] => [0xc0 | ((s.channel - 1) & 0x0f), value & 0x7f];

/**
 * The messages that load a program's value: its bank's Bank Select (CC 0) first where its address names one, as
 * `messagesFor` sends a recall, then the program change. A device that keeps a bank a channel recalls the slot of the
 * bank it was last told otherwise (a microcell unit's snapshots, bank 0, where an engine's preset was meant).
 */
export function programMessages(s: Pick<ProgramSelect, 'channel' | 'parameter'>, value: number): number[][] {
  const a = s.parameter.address;
  const bank = a.kind === 'program' ? a.bank : undefined;
  return [...(bank !== undefined ? [[0xb0 | ((s.channel - 1) & 0x0f), 0, bank & 0x7f]] : []), programMessage(s, value)];
}

/** A program's value in words, as the device names it. */
export const programWords = (s: ProgramSelect, value: number): string => s.values.find((v) => v.value === value)?.label ?? String(value);

/**
 * The parameters a program's recall resets: every other one MIDI reaches on its part, which `follow` forgets as it loads
 * (decision 074), and which a preset of what plays would keep first.
 */
export const recalledWith = (s: ProgramSelect, parameters: readonly DeviceParameter[]): DeviceParameter[] => parameters.filter((p) => p.id !== s.id && recalledBy(s.parameter, p));

/** Every class that says what a driver's messages do (decision 073): its remote control's, then its programs'. */
export const impactClassesOf = (driver: Pick<Driver, 'remoteControl' | 'parameters'>, channels: Readonly<Record<string, number>>): ImpactClass[] => [
  ...(driver.remoteControl?.impacts?.(channels) ?? []),
  ...programImpacts(driver.parameters ?? [], channels),
];

/** The warning before a program loads, in a line: what it is, then what it loses. */
export const programWarning = (s: ProgramSelect, value: number, device: string): string =>
  `${device}’s ${s.label} to ${programWords(s, value)}: ${s.says}${s.impact !== 'parameter' ? ` It is ${IMPACT_WORDS[s.impact].label.toLowerCase()}.` : ''}`;
