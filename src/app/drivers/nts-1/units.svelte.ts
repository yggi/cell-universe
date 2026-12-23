// The user units an NTS-1's program plays, by name on its Flow (cell-universe#442): no CC says them, only its program's
// dump, asked for once as Flow opens. A type chosen since, on it or here, is said by its CC, so it takes the name's
// place. Held for this visit; nothing is written.
import { SvelteMap } from 'svelte/reactivity';
import { NTS_1_PART, readNtsProgram, userUnits, type DevicePage } from '../../../core';
import { devices } from '../../devices.svelte';
import { states } from '../../states.svelte';
import { channelsSet } from '../channels';

type Engine = 'osc' | 'mod' | 'delay' | 'reverb';

class NtsUnits {
  /** By page and engine: the unit, and the type's value as it was known when it was read. */
  #units = new SvelteMap<string, Partial<Record<Engine, { readonly name: string; readonly before: number | undefined }>>>();

  #type = (page: Pick<DevicePage, 'name'>, engine: Engine) => states.of(page).values[`${engine}.type`]?.value;

  async read(page: DevicePage): Promise<void> {
    const channel = channelsSet(page)[NTS_1_PART.id] ?? NTS_1_PART.channel;
    const got = await devices.withLink(page, (link) => readNtsProgram(link, channel));
    if (typeof got === 'string' || 'problem' in got) return;
    const units = Object.entries(userUnits(got)) as [Engine, string][];
    this.#units.set(page.name, Object.fromEntries(units.map(([engine, name]) => [engine, { name, before: this.#type(page, engine) }])));
  }

  watch(page: DevicePage): () => void {
    void this.read(page);
    return () => {};
  }

  knows(page: Pick<DevicePage, 'name'>) {
    const units = this.#units.get(page.name) ?? {};
    const now = (engine: Engine) => (units[engine] && this.#type(page, engine) === units[engine].before ? units[engine].name : undefined);
    const osc = now('osc');
    const titles = { mod: 'Mod FX', delay: 'Delay', reverb: 'Reverb' } as const;
    return {
      ...(osc ? { voices: { voice: { sub: `oscillator ${osc}` } } } : {}),
      effects: Object.fromEntries((['mod', 'delay', 'reverb'] as const).flatMap((e) => (now(e) ? [[e, { title: titles[e], sub: now(e)! }]] : []))),
    };
  }
}

export const ntsUnits = new NtsUnits();
