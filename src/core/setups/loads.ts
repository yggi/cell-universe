/**
 * What a setup's devices load (decision 074, cell-universe#62 step 4): for each, its own stored set by number (a scene,
 * recalled by its driver's parameter that recalls), then a preset page's values; planned against each device's state as
 * one diff, so the app asks once for all of them and keeps one way back. Pure: pages, drivers and states come in, plans
 * go out.
 */
import type { Driver } from '../devices/driver';
import {
  UNKNOWN_STATE,
  diff,
  forgetRecalled,
  messagesFor,
  partOfParameter,
  recalledBy,
  valueWords,
  type Change,
  type DeviceParameter,
  type ParameterState,
} from '../devices/state';
import type { DevicePage, LibraryPage, Load, SetupPage } from '../format/library';

/** One device's part of a setup's load: what it recalls and sets, the messages, the way back and what can't be done. */
export interface LoadPlan {
  readonly device: string;
  readonly load: Load;
  /** Its stored set recalled first, by the parameter that recalls, in words. */
  readonly slot?: { readonly parameter: DeviceParameter; readonly value: number; readonly words: string };
  /** The preset's values set after it, as a diff against what the state knows once the slot is recalled. */
  readonly changes: readonly Change[];
  /** Values already as the preset has them: nothing sent for them. */
  readonly same: readonly string[];
  /** What is sent, in order: the slot's program change, then the preset's control changes. */
  readonly messages: readonly (readonly number[])[];
  /** The values known before, which an Undo sends back; a recalled slot's way back is every value known over MIDI before it. */
  readonly back: Readonly<Record<string, number>>;
  /** Parameters set with nothing known of them before: no way back. */
  readonly unknown: readonly string[];
  /** Parameters only the device's menu sets, for the person to set on it. */
  readonly unsendable: readonly string[];
  /** What stops this device's part, in words; an empty list when it can be loaded. */
  readonly problems: readonly string[];
}

/** A preset page's values for a driver's parameters: its `parameters` map, each a number for a parameter the driver declares. */
export function presetFor(page: Pick<LibraryPage, 'meta'>, parameters: readonly DeviceParameter[]): Record<string, number> {
  const given = page.meta.parameters;
  if (!given || typeof given !== 'object' || Array.isArray(given)) return {};
  const out: Record<string, number> = {};
  for (const p of parameters) {
    const v = (given as Record<string, unknown>)[p.id];
    if (typeof v === 'number' && Number.isFinite(v)) out[p.id] = v;
  }
  return out;
}

/** One load planned against its device's state, on its parts' channels. */
export function planLoad(
  load: Load,
  device: DevicePage | undefined,
  driver: Driver | undefined,
  state: ParameterState,
  channels: Readonly<Record<string, number>>,
  pageOf: (name: string) => LibraryPage | undefined,
): LoadPlan {
  const problems: string[] = [];
  const parameters = driver?.parameters ?? [];
  const title = device?.title ?? load.device;
  if (!device) problems.push(`${load.device} isn’t a device page`);
  else if (!parameters.length) problems.push(`${title}’s driver declares no parameters to load`);
  let slot: LoadPlan['slot'];
  let after = state;
  let back: Record<string, number> = {};
  const messages: number[][] = [];
  if (load.slot !== undefined && parameters.length) {
    const recallers = parameters.filter((p) => p.recalls);
    const recaller = load.part === undefined ? (recallers.length === 1 ? recallers[0] : undefined) : recallers.find((p) => partOfParameter(p) === load.part);
    if (!recallers.length) problems.push(`${title}’s driver declares no stored sets to recall`);
    else if (!recaller)
      problems.push(
        load.part === undefined
          ? `${title} recalls a set on each of its parts: say which (${recallers.map(partOfParameter).join(', ')})`
          : `${title} recalls no set on ${load.part} (its parts that do: ${recallers.map(partOfParameter).join(', ')})`,
      );
    else {
      slot = { parameter: recaller, value: load.slot, words: `${recaller.name} ${valueWords(recaller, load.slot)}` };
      messages.push(...messagesFor([{ parameter: recaller, to: load.slot }], channels));
      // recalling sets everything MIDI reaches on its part: what was known of it is the way back, and nothing of it is known after
      back = Object.fromEntries(
        Object.entries(state.values)
          .filter(([id]) => parameters.some((p) => p.id === id && recalledBy(recaller, p) && !p.recalls))
          .map(([id, k]) => [id, k.value]),
      );
      after = forgetRecalled(state, parameters, recaller);
    }
  }
  let values: Record<string, number> = {};
  if (load.preset !== undefined && parameters.length) {
    const preset = pageOf(load.preset);
    if (!preset) problems.push(`${load.preset} isn’t in the library`);
    else {
      values = presetFor(preset, parameters);
      if (!Object.keys(values).length) problems.push(`${preset.title} sets none of ${title}’s parameters`);
    }
  }
  const d = diff(after, parameters, values);
  messages.push(...messagesFor(d.changes, channels));
  return {
    device: load.device,
    load,
    ...(slot ? { slot } : {}),
    changes: d.changes,
    same: d.same,
    messages,
    back: { ...back, ...d.back },
    // after a recall nothing is known, but the way back for those is the recall's own
    unknown: d.unknown.filter((id) => back[id] === undefined),
    unsendable: d.unsendable,
    problems,
  };
}

/** A setup's loads planned, in its order, each against its device's state (unknown where none is given). */
export function planLoads(
  setup: Pick<SetupPage, 'loads'>,
  pageOf: (name: string) => LibraryPage | undefined,
  driverOf: (id: string) => Driver | undefined,
  stateOf: (device: string) => ParameterState | undefined,
  channelsOf: (device: DevicePage) => Readonly<Record<string, number>>,
): LoadPlan[] {
  return (setup.loads ?? []).map((load) => {
    const page = pageOf(load.device);
    const device = page?.kind === 'device' ? (page as DevicePage) : undefined;
    const driver = device ? driverOf(device.driver) : undefined;
    return planLoad(load, device, driver, stateOf(load.device) ?? UNKNOWN_STATE, device ? channelsOf(device) : {}, pageOf);
  });
}

/** A plan in words, for the one question asked before a setup is loaded. */
export function loadWords(plan: LoadPlan, title: string): string {
  if (plan.problems.length) return `${title}: ${plan.problems.join('; ')}.`;
  const parts = [
    ...(plan.slot ? [`recalls ${plan.slot.words}`] : []),
    ...(plan.changes.length ? [`sets ${plan.changes.length} parameter${plan.changes.length === 1 ? '' : 's'}`] : []),
    ...(plan.same.length && !plan.changes.length && !plan.slot ? ['is already as it says'] : []),
  ];
  const notes = [
    ...(plan.unknown.length ? [`${plan.unknown.length} never known here, so Undo can’t set ${plan.unknown.length === 1 ? 'it' : 'them'} back`] : []),
    ...(plan.unsendable.length ? [`${plan.unsendable.length} only its menu sets, to set on it by hand`] : []),
  ];
  return `${title} ${parts.join(', then ') || 'has nothing to load'}${notes.length ? ` (${notes.join('; ')})` : ''}.`;
}
