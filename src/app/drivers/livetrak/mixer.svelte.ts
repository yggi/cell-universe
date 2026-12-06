// The L6max's mixer as heard (decision 055): each device's state followed from its control port while its page is
// open, kept for the visit so a page opened again shows what was heard before.
import { SvelteMap } from 'svelte/reactivity';
import { UNHEARD, followMixer, type DevicePage, type MixerState } from '../../../core';
import { devices } from '../../devices.svelte';

class Mixers {
  #states = new SvelteMap<string, MixerState>();

  of(page: DevicePage): MixerState {
    return this.#states.get(page.name) ?? UNHEARD;
  }

  /** Listens to the device's control port on its channel, folding what it sends into its state; returns the stop. */
  follow(page: DevicePage, channel: number): () => void {
    return devices.listen(page, (data) => {
      const was = this.of(page);
      const now = followMixer(was, data, channel);
      if (now !== was) this.#states.set(page.name, now);
    });
  }

  forget(page: DevicePage): void {
    this.#states.delete(page.name);
  }
}

export const mixers = new Mixers();
