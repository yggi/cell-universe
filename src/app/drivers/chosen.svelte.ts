// What a device's face shows (decision 047): the choice made on its face, by its buttons or the device saying so (the
// Circuit Tracks' track notice), kept per device for this visit. The face, a driver's cards and its editors read it.
import type { DevicePage } from '../../core';

class Chosen {
  #by = $state<Record<string, string>>({});

  /** The choice made on a device's face, or `fallback` (the face's own first) until one is made. */
  of(page: Pick<DevicePage, 'name'>, fallback: string): string {
    return this.#by[page.name] ?? fallback;
  }

  /** Whether a choice was made on a device's face this visit. */
  made(page: Pick<DevicePage, 'name'>): string | undefined {
    return this.#by[page.name];
  }

  set(page: Pick<DevicePage, 'name'>, id: string): void {
    if (this.#by[page.name] !== id) this.#by = { ...this.#by, [page.name]: id };
  }
}

export const chosen = new Chosen();
