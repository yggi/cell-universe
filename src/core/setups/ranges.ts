/**
 * A setup's ranges (decision 168, #234): the values its devices are kept in while the app runs on it, each a parameter's
 * `min` and `max`, or every parameter two presets both set between their two values. A value outside its range is said
 * once, with the range and where it comes from, until it returns; limiting (sending it back) waits on its own decision
 * (decision 004). Pure: the presets' pages, the drivers' parameters and the devices' states come in.
 */

import type { LibraryPage, RangeAct, SetupRange } from '../format/library';
import { valueWords, type DeviceParameter, type ParameterState } from '../devices/state';
import { presetFor } from './loads';

/** A range resolved to one parameter: its bounds, what it does, and where it comes from in words. */
export interface ParameterRange {
  readonly device: string;
  readonly parameter: DeviceParameter;
  readonly min?: number;
  readonly max?: number;
  readonly act: RangeAct;
  /** The presets it lies between, by title, where it comes from two (`between`). */
  readonly between?: readonly [string, string];
}

/** A value outside its range: its range, the value, and the edge it is past. */
export interface OutOfRange {
  readonly range: ParameterRange;
  readonly value: number;
  readonly edge: number;
}

/** A range's key, one a parameter: the device and the parameter's id. */
export const rangeKey = (r: Pick<ParameterRange, 'device' | 'parameter'>): string => `${r.device}:${r.parameter.id}`;

/**
 * A setup's ranges, each a parameter: one named by its driver's id (one its driver lacks passed by), or each parameter
 * both presets of `between` set, between the lower and the higher of their values. A parameter given its own range
 * after a `between` takes its place.
 */
export function rangesOf(
  ranges: readonly SetupRange[],
  pageOf: (name: string) => LibraryPage | undefined,
  parametersOf: (device: string) => readonly DeviceParameter[],
): ParameterRange[] {
  const out = new Map<string, ParameterRange>();
  for (const r of ranges) {
    const parameters = parametersOf(r.device);
    if (r.between) {
      const [lo, hi] = r.between.map(pageOf);
      if (!lo || !hi) continue;
      const a = presetFor(lo, parameters, r.device);
      const b = presetFor(hi, parameters, r.device);
      for (const p of parameters) {
        if (a[p.id] === undefined || b[p.id] === undefined) continue;
        const range: ParameterRange = {
          device: r.device,
          parameter: p,
          min: Math.min(a[p.id]!, b[p.id]!),
          max: Math.max(a[p.id]!, b[p.id]!),
          act: r.act,
          between: [lo.title, hi.title],
        };
        out.set(rangeKey(range), range);
      }
      continue;
    }
    const parameter = parameters.find((p) => p.id === r.parameter);
    if (!parameter) continue;
    const range: ParameterRange = { device: r.device, parameter, act: r.act, ...(r.min !== undefined ? { min: r.min } : {}), ...(r.max !== undefined ? { max: r.max } : {}) };
    out.set(rangeKey(range), range);
  }
  return [...out.values()];
}

/** The values outside their ranges, as each device's state knows them; a value not known is in no range's way. */
export function outside(ranges: readonly ParameterRange[], stateOf: (device: string) => ParameterState): OutOfRange[] {
  const out: OutOfRange[] = [];
  for (const range of ranges) {
    const value = stateOf(range.device).values[range.parameter.id]?.value;
    if (value === undefined) continue;
    if (range.min !== undefined && value < range.min) out.push({ range, value, edge: range.min });
    else if (range.max !== undefined && value > range.max) out.push({ range, value, edge: range.max });
  }
  return out;
}

/** A range in words: `0 to 64`, `at most 0`, `at least 20`, each value as its parameter says it. */
export function rangeWords(r: Pick<ParameterRange, 'parameter' | 'min' | 'max'>): string {
  const w = (v: number) => valueWords(r.parameter, v);
  if (r.min !== undefined && r.max !== undefined) return r.min === r.max ? `held at ${w(r.min)}` : `${w(r.min)} to ${w(r.max)}`;
  return r.max !== undefined ? `at most ${w(r.max)}` : r.min !== undefined ? `at least ${w(r.min)}` : 'any';
}

/** A value outside its range in a sentence, with its device's title: what it is, its range, and where that comes from. */
export function outsideWords(o: OutOfRange, device: string): string {
  const where = o.range.between ? `, between ${o.range.between[0]} and ${o.range.between[1]}` : '';
  return `${device}’s ${o.range.parameter.name} is ${valueWords(o.range.parameter, o.value)}, outside ${rangeWords(o.range)}${where}.`;
}
