// Where each device voice's knobs were left this visit (decisions 117 and 181), by its target's id and the knob's name:
// a slider's share, or a choice's label (a patch). Read back as its page comes back, and kept with an audition (#350 step 8).
import { driverFor, voicesOf, type DevicePage, type DeviceParameter } from '../../core';
import { knobKey } from '../../core/perform/device-knobs';
import { choiceOf, type Choice } from '../../core/perform/performance';
import { channelsSet } from '../drivers/channels';

export const turned = $state<Record<string, Record<string, number | string>>>({});

/** A voice's knobs as turned and its choices as picked, as a voicing holds them; none where nothing was. */
export function turnedOf(target: string): { readonly knobs?: Record<string, number>; readonly chosen?: Record<string, Choice> } {
  const all = Object.entries(turned[target] ?? {});
  const knobs = Object.fromEntries(all.filter((e): e is [string, number] => typeof e[1] === 'number'));
  const chosen = Object.fromEntries(all.filter((e): e is [string, string] => typeof e[1] === 'string').map(([k, v]) => [k, choiceOf(v)]));
  return { ...(Object.keys(knobs).length ? { knobs } : {}), ...(Object.keys(chosen).length ? { chosen } : {}) };
}

/** A parameter set on a device's Play page, as the knob it is of the voice on its part: kept with an audition as one turned beside its keys. */
export function turnedAt(page: DevicePage, p: DeviceParameter, to: number): void {
  const part = p.address.kind === 'menu' ? undefined : p.address.part;
  const voice = voicesOf(driverFor(page)?.remoteControl, channelsSet(page)).find((v) => v.part === part);
  const d = p.domain;
  const at = d.kind === 'choice' ? [...d.choices].reverse().find((c) => c.from <= to)?.label : d.kind === 'range' && d.hi > d.lo ? (to - d.lo) / (d.hi - d.lo) : undefined;
  if (!voice || p.aspect !== 'sound' || at === undefined) return;
  const target = `${page.name}#${voice.id}`;
  turned[target] = { ...turned[target], [knobKey(p.id)]: at };
}
