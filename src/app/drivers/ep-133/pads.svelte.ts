// What the EP-133's groups hold, as its Flow shows it (cell-universe#442): its pads as they were last read for where its
// drums land (decision 070), read once more this visit as Flow opens, once nothing else is being read. The device doesn't
// say when its project or a pad changes, so they are read again when asked. Nothing is written.
import { type DevicePage } from '../../../core';
import { devices } from '../../devices.svelte';
import { drums } from '../drums.svelte';

const VOICE = 'ep133:';

class GroupPads {
  #read = new Set<string>();
  problem = $state<Readonly<Record<string, string>>>({});

  async read(page: DevicePage): Promise<void> {
    this.#read.add(page.name);
    const why = await drums.read(page);
    this.problem = { ...this.problem, [page.name]: why ?? drums.problems[page.name]?.join('; ') ?? '' };
  }

  /** Read once a visit, when the device's link is free. */
  watch(page: DevicePage): () => void {
    return $effect.root(() => {
      $effect(() => {
        if (this.#read.has(page.name) || devices.reading || devices.pull || drums.reading || !drums.canRead(page)) return;
        void this.read(page);
      });
    });
  }

  /** A group's pads that hold a sound, as last read, in their keys' order. */
  of(page: Pick<DevicePage, 'name'>, part: string | undefined) {
    return (drums.heldOf(page.name).held[part ?? ''] ?? []).filter((p) => p.slot !== undefined);
  }

  knows(page: Pick<DevicePage, 'name'>) {
    const { held, from } = drums.heldOf(page.name);
    return {
      voices: Object.fromEntries(
        Object.keys(held)
          .filter((v) => v.startsWith(VOICE))
          .map((v) => {
            const n = this.of(page, v).length;
            return [v, { title: n ? `${n} ${n === 1 ? 'pad' : 'pads'} with a sound` : 'No sounds', ...(from ? { sub: from } : {}) }] as const;
          }),
      ),
    };
  }
}

export const groupPads = new GroupPads();
