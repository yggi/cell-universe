/**
 * What a setup's devices load (decision 074, cell-universe#62 step 4): for each, its own stored set by number (a scene,
 * recalled by its driver's parameter that recalls), then a preset page's values; planned against each device's state as
 * one diff, so the app asks once for all of them and keeps one way back. Pure: pages, drivers and states come in, plans
 * go out.
 */
import { midiPartsOf, type Driver } from '../devices/driver';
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
import { givenBy } from '../format/layer';
import type { DevicePage, LibraryPage, Load, SetupChange, SetupPage } from '../format/library';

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
  /**
   * The preset loaded whole into a part, beyond what messages reach (cell-universe#93): its page, the part and its label,
   * and what doing it means, as the driver says. The app sends it after the messages, keeping what the part held first.
   */
  readonly whole?: { readonly preset: string; readonly title: string; readonly part: string; readonly label: string; readonly says: string };
  /** What stops this device's part, in words; an empty list when it can be loaded. */
  readonly problems: readonly string[];
}

/** A preset page's values for a driver's parameters, as its page gives them (`givenBy`): on `device`, where a layer names it; each a number for a parameter the driver declares. */
export function presetFor(page: Pick<LibraryPage, 'meta'>, parameters: readonly DeviceParameter[], device?: string): Record<string, number> {
  const given = givenBy(page.meta, device);
  const out: Record<string, number> = {};
  for (const p of parameters) {
    const v = given[p.id];
    if (typeof v === 'number' && Number.isFinite(v)) out[p.id] = v;
  }
  return out;
}

/** One load planned against its device's state, on its parts' channels. */
export function planLoad(
  load: Load & { readonly set?: Readonly<Record<string, number>> },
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
  let whole: LoadPlan['whole'];
  const wholes = driver?.wholePresets;
  const label = (part: string) => midiPartsOf(driver!).find((x) => x.id === part)?.label ?? part;
  if (load.preset !== undefined && parameters.length) {
    const preset = pageOf(load.preset);
    if (!preset) problems.push(`${load.preset} isn’t in the library`);
    else if (wholes?.fits(preset)) {
      const part = load.part ?? (wholes.parts.length === 1 ? wholes.parts[0] : undefined);
      if (part === undefined || !wholes.parts.includes(part))
        problems.push(`${preset.title} loads whole into one of ${title}’s ${wholes.parts.map(label).join(' or ')}: say which`);
      else whole = { preset: preset.name, title: preset.title, part, label: label(part), says: wholes.says };
    } else {
      values = presetFor(preset, parameters, load.device);
      if (!Object.keys(values).length) problems.push(`${preset.title} sets none of ${title}’s parameters`);
    }
  }
  // (what a layer sets on it by address, by its driver's parameters, as a preset's)
  if (load.set && parameters.length) {
    values = presetFor({ meta: { parameters: load.set } }, parameters);
    if (!Object.keys(values).length) problems.push(`what is set on ${title} is none of its parameters`);
  }
  const d = diff(after, parameters, values);
  messages.push(...messagesFor(d.changes, channels));
  return {
    device: load.device,
    load,
    ...(slot ? { slot } : {}),
    ...(whole ? { whole } : {}),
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

/**
 * What a setup loads (decision 210): its loads in their order, then for each device its layers set values on, those values,
 * the last word: `deviceSets` the device and its values by parameter.
 */
export function deviceSets(
  changes: readonly SetupChange[],
  pageOf: (name: string) => LibraryPage | undefined,
): { readonly device: string; readonly set: Readonly<Record<string, number>> }[] {
  const by = new Map<string, Record<string, number>>();
  for (const c of changes) if (typeof c.value === 'number' && pageOf(c.page)?.kind === 'device') by.set(c.page, { ...by.get(c.page), [c.path]: c.value });
  return [...by].map(([device, set]) => ({ device, set }));
}

/** A setup's loads planned, in its order, then what its layers set on devices, each against its device's state (unknown where none is given). */
export function planLoads(
  setup: Pick<SetupPage, 'loads' | 'changes'>,
  pageOf: (name: string) => LibraryPage | undefined,
  driverFor: (page: DevicePage) => Driver | undefined,
  stateOf: (device: string) => ParameterState | undefined,
  channelsOf: (device: DevicePage) => Readonly<Record<string, number>>,
): LoadPlan[] {
  const plans: LoadPlan[] = [];
  for (const load of [...(setup.loads ?? []), ...deviceSets(setup.changes ?? [], pageOf)]) {
    const page = pageOf(load.device);
    const device = page?.kind === 'device' ? (page as DevicePage) : undefined;
    const driver = device ? driverFor(device) : undefined;
    let state = stateOf(load.device) ?? UNKNOWN_STATE;
    // (what a layer sets goes out over what was loaded before it: a value a recall or a preset moved is sent though it was so)
    if ('set' in load)
      for (const p of plans.filter((x) => x.device === load.device)) {
        const moved = new Set(p.changes.map((c) => c.parameter.id));
        if (p.slot) state = forgetRecalled(state, driver?.parameters ?? [], p.slot.parameter);
        state = { ...state, values: Object.fromEntries(Object.entries(state.values).filter(([id]) => !moved.has(id))) };
      }
    plans.push(planLoad(load, device, driver, state, device ? channelsOf(device) : {}, pageOf));
  }
  return plans;
}

/** A plan in words, for the one question asked before a setup is loaded. */
export function loadWords(plan: LoadPlan, title: string): string {
  if (plan.problems.length) return `${title}: ${plan.problems.join('; ')}.`;
  const parts = [
    ...(plan.slot ? [`recalls ${plan.slot.words}`] : []),
    ...(plan.changes.length ? [`sets ${plan.changes.length} parameter${plan.changes.length === 1 ? '' : 's'}`] : []),
    ...(plan.whole ? [`loads ${plan.whole.title} whole into ${plan.whole.label}`] : []),
    ...(plan.same.length && !plan.changes.length && !plan.slot && !plan.whole ? ['is already as it says'] : []),
  ];
  const notes = [
    ...(plan.unknown.length ? [`${plan.unknown.length} never known here, so Undo can’t set ${plan.unknown.length === 1 ? 'it' : 'them'} back`] : []),
    ...(plan.unsendable.length ? [`${plan.unsendable.length} only its menu sets, to set on it by hand`] : []),
    ...(plan.whole ? [plan.whole.says] : []),
  ];
  return `${title} ${parts.join(', then ') || 'has nothing to load'}${notes.length ? ` (${notes.join('; ')})` : ''}.`;
}
