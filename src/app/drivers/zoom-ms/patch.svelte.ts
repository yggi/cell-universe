// The patch a MultiStomp plays now, as its Stage shows it (cell-universe#442): read from its edit buffer while its Stage is
// open, again when a patch is recalled, on the pedal or from here. What is turned on the pedal meanwhile isn't heard:
// it sends that in editor mode alone, which a read leaves (decision 126). Held for this visit; nothing is written.
import { SvelteMap } from 'svelte/reactivity';
import { MS_70CDR_PROGRAM, MS_70CDR_SLOTS, msEffectName, msSlotId, MS_EFFECTS, readMs70cdrPatch, type DevicePage, type MsPatch } from '../../../core';
import { devices } from '../../devices.svelte';
import { states } from '../../states.svelte';

/** How long after a patch is known to be recalled its edit buffer is asked for: past the read that told it. */
const SETTLE_MS = 200;

class MsPatches {
  #patches = new SvelteMap<string, MsPatch | { readonly problem: string }>();

  of(page: Pick<DevicePage, 'name'>): MsPatch | { readonly problem: string } | undefined {
    return this.#patches.get(page.name);
  }

  async read(page: DevicePage): Promise<void> {
    const got = await devices.withLink(page, readMs70cdrPatch);
    this.#patches.set(page.name, typeof got === 'string' ? { problem: got } : got);
  }

  /** Read while its stage is shown, and again as the patch it is on changes; stopped by what it returns. */
  watch(page: DevicePage): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = $effect.root(() => {
      const on = $derived(states.of(page).values[MS_70CDR_PROGRAM.id]?.value);
      $effect(() => {
        void on;
        clearTimeout(timer);
        timer = setTimeout(() => void this.read(page), SETTLE_MS);
      });
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }

  /** The slot a place of its stage is, where the patch it plays was read and has it. */
  slot(page: Pick<DevicePage, 'name'>, effect: string | undefined) {
    const patch = this.of(page);
    return patch && 'slots' in patch ? patch.slots[MS_70CDR_SLOTS.findIndex((n) => msSlotId(n) === effect)] : undefined;
  }

  /** Its effects by place, by name; none where the patch has fewer; nothing said before one was read. */
  knows(page: Pick<DevicePage, 'name'>) {
    const patch = this.of(page);
    if (!patch || 'problem' in patch) return {};
    return {
      effects: Object.fromEntries(
        MS_70CDR_SLOTS.map((n, i) => {
          const s = patch.slots[i];
          return [msSlotId(n), s ? { title: msEffectName(s), sub: s.on ? (MS_EFFECTS[s.id]?.group.toLowerCase() ?? 'on') : 'off' } : 'none'] as const;
        }),
      ),
    };
  }
}

export const msPatches = new MsPatches();
