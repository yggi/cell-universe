// A sequence rehearsed against its devices' models, a dry run that sends nothing (decisions 063 and 112): each planned
// message given in its order to a model of its device, what each would then hold, what it would answer, when it would
// sound and on which jacks, and which of the sequence's takes would hear it. A device with no model, and a slot played on
// a speaker, are said and not rehearsed. Pure: the plan and the models come in, the rehearsal goes out.
import type { DeviceModel } from '../devices/model';
import { spokenPort } from '../devices/model';
import { valueWords, type DeviceParameter, type ParameterState } from '../devices/state';
import type { SequencePlan } from './sequence';

/** What a rehearsal is given of a device: its model, on the channels set for it, its parameters and what the app knows of them now. */
export interface RehearsalDevice {
  readonly title: string;
  readonly model: DeviceModel;
  readonly parameters: readonly DeviceParameter[];
  readonly known?: ParameterState;
}

/** A while a device would sound: from and to, in ms from the start, on its jacks, its keys held. */
export interface Sounded {
  readonly from: number;
  readonly to: number;
  readonly jacks: readonly string[];
  readonly keys: readonly number[];
}

export interface RehearsedDevice {
  readonly device: string;
  readonly title: string;
  /** The messages it would be sent, and how many it would send back. */
  readonly sent: number;
  readonly answers: number;
  /** Each parameter it would hold set by the sequence: its value, in words, and what the app knows of it now. */
  readonly holds: readonly { readonly id: string; readonly name: string; readonly value: number; readonly words: string; readonly was?: number }[];
  readonly sounded: readonly Sounded[];
  /** What its model leaves out, so the rehearsal does too. */
  readonly unmodelled: readonly string[];
}

export interface Rehearsal {
  readonly devices: readonly RehearsedDevice[];
  /** What was not rehearsed, in words: a device with no model, a slot played on its speaker. */
  readonly unrehearsed: readonly string[];
  /** Each take: when, how long, and the devices that would sound during it. */
  readonly takes: readonly { readonly at: number; readonly length: number; readonly hears: readonly string[] }[];
}

const iso = (ms: number) => new Date(Math.max(0, Math.round(ms))).toISOString();

/** A plan given to its devices' models in time order; `deviceOf` gives each device's model fresh, or why there is none. */
export function rehearse(plan: SequencePlan, deviceOf: (device: string) => RehearsalDevice | string): Rehearsal {
  const events = [...plan.events].sort((a, b) => a.at - b.at);
  const got = new Map<string, RehearsalDevice | string>();
  const of = (device: string) => {
    if (!got.has(device)) got.set(device, deviceOf(device));
    return got.get(device)!;
  };
  const counts = new Map<string, { sent: number; answers: number; touched: Set<string> }>();
  const sounded = new Map<string, Sounded[]>();
  const open = new Map<string, { from: number; jacks: Set<string>; keys: Set<number> }>();
  const unrehearsed = new Set<string>();

  const watch = (device: string, model: DeviceModel, at: number) => {
    const jacks = model.sounding();
    const now = open.get(device);
    if (jacks.length) {
      const o = now ?? { from: at, jacks: new Set<string>(), keys: new Set<number>() };
      jacks.forEach((j) => o.jacks.add(j));
      model.pitches().forEach((k) => o.keys.add(k));
      open.set(device, o);
    } else if (now) {
      sounded.set(device, [...(sounded.get(device) ?? []), { from: now.from, to: at, jacks: [...now.jacks], keys: [...now.keys] }]);
      open.delete(device);
    }
  };

  for (const e of events) {
    if (e.kind === 'record') continue;
    const d = of(e.device);
    if (typeof d === 'string') {
      unrehearsed.add(`${e.device}: ${d}`);
      continue;
    }
    if (e.kind === 'slot') {
      unrehearsed.add(`${d.title}: slot ${e.slot} played on its speaker, which no model sounds`);
      continue;
    }
    const c = counts.get(e.device) ?? { sent: 0, answers: 0, touched: new Set<string>() };
    const before = d.model.state.values;
    c.sent++;
    c.answers += d.model.receive(e.data, spokenPort(d.model)?.id ?? '', iso(e.at)).length;
    for (const [id, k] of Object.entries(d.model.state.values)) if (before[id] !== k) c.touched.add(id);
    counts.set(e.device, c);
    watch(e.device, d.model, e.at);
  }
  for (const [device, o] of open) sounded.set(device, [...(sounded.get(device) ?? []), { from: o.from, to: plan.length, jacks: [...o.jacks], keys: [...o.keys] }]);

  const rehearsed: RehearsedDevice[] = [];
  for (const [device, c] of counts) {
    const d = of(device) as RehearsalDevice;
    const holds = d.parameters
      .filter((p) => c.touched.has(p.id) && d.model.state.values[p.id])
      .map((p) => {
        const value = d.model.state.values[p.id]!.value;
        const was = d.known?.values[p.id]?.value;
        return { id: p.id, name: p.name, value, words: valueWords(p, value), ...(was !== undefined ? { was } : {}) };
      });
    rehearsed.push({ device, title: d.title, sent: c.sent, answers: c.answers, holds, sounded: sounded.get(device) ?? [], unmodelled: d.model.unmodelled });
  }
  const takes = events.flatMap((e) =>
    e.kind === 'record' ? [{ at: e.at, length: e.length, hears: rehearsed.filter((r) => r.sounded.some((s) => s.from < e.at + e.length && s.to > e.at)).map((r) => r.title) }] : [],
  );
  return { devices: rehearsed, unrehearsed: [...unrehearsed], takes };
}
