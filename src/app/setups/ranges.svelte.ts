// The ranges of the setup the app runs on watched (decision 168, #234): a value of a device that leaves its range is said
// once, with its range and where that comes from, and again only after it has come back. Only said: sending it back
// waits on its own decision (decision 004). The setup is the loaded one (decision 096), its bases folded under it.
import { driverOf, outside, outsideWords, rangesOf, type DeviceParameter } from '../../core';
import { devices } from '../devices.svelte';
import { notify } from '../notify.svelte';
import { session } from '../session.svelte';
import { setups } from '../setups.svelte';
import { states } from '../states.svelte';

class RangeWatch {
  /** The values outside now, by device and parameter, each said once. */
  #said = new Set<string>();

  constructor() {
    $effect.root(() => {
      $effect(() => {
        const page = setups.loadedPage();
        const ranges = page ? setups.folded(page).setup.ranges : undefined;
        if (!page || !ranges?.length) return void this.#said.clear();
        const parametersOf = (device: string): readonly DeviceParameter[] => {
          const d = devices.pages().find((p) => p.name === device);
          return (d && driverOf(d.driver)?.parameters) ?? [];
        };
        const off = outside(
          rangesOf(ranges, (n) => session.library?.pages.get(n), parametersOf),
          (d) => states.of({ name: d }),
        );
        const now = new Set(off.map((o) => `${o.range.device}:${o.range.parameter.id}`));
        for (const o of off) {
          const key = `${o.range.device}:${o.range.parameter.id}`;
          if (!this.#said.has(key)) notify(`${page.title}: ${outsideWords(o, setups.title(o.range.device))}`, 'warn');
        }
        // what came back may be said again when it leaves next
        this.#said = now;
      });
    });
  }
}

export const rangeWatch = new RangeWatch();
