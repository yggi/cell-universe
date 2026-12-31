// What a device of cells holds, as Edit › Voices lists it (decision 219): its programs, those in its slots before its
// firmware's own, each with the channels that play it now.
import { aliasesOf, driverFor, programNow, type DevicePage, type PieceSlot } from '../../../core';
import { states } from '../../states.svelte';
import { manifestOf } from './program.svelte';
import { slots, takesOf } from './slots.svelte';

export interface HeldProgram {
  readonly program: number;
  readonly name: string;
  /** The slot it is in; none for one of its firmware's own. */
  readonly slot?: PieceSlot;
}

export function programsHeld(page: DevicePage): HeldProgram[] {
  const own = manifestOf(page)?.engines.find((e) => e.bank === takesOf(page)?.bank)?.factory ?? [];
  return [...(slots.of(page).slots ?? []).map((s) => ({ program: s.slot, name: s.name, slot: s })), ...own.map((name, program) => ({ program, name }))];
}

/** The channels each program is played on now, by program: those with an instrument of their own, and the first. */
export function playedOn(page: DevicePage): ReadonlyMap<number, readonly number[]> {
  const driver = driverFor(page);
  const out = new Map<number, number[]>();
  if (!driver) return out;
  const { values } = states.of(page);
  const first = slots.first(page);
  const value = (id: string) => (first?.parameter === id ? first.value : values[id]?.how === 'assumed' ? undefined : values[id]?.value);
  const alias = aliasesOf(driver, { value });
  for (const p of manifestOf(page)?.stage?.parts ?? []) {
    if (p.id in alias) continue;
    const parameter = driver.parameters?.find((x) => x.id === p.program);
    const now = parameter && programNow(parameter, { value })?.program;
    if (now !== undefined) out.set(now, [...(out.get(now) ?? []), p.channel]);
  }
  return out;
}

export const kb = (n: number): string => (n < 1000 ? `${n} B` : `${(n / 1000).toFixed(1)} kB`);
