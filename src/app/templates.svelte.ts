// A device's configurable controls' templates as its driver tells them (`core/devices/templates.ts`), from this visit's
// read or the page its last snapshot kept of them, fetched once and kept here: what Edit › MIDI › Templates shows and
// the MIDI log names what they send by.
import { driverOf, isItem, type ControlTemplate, type DevicePage, type ItemPage } from '../core';
import { channelsSet } from './drivers/channels';
import { devices } from './devices.svelte';
import { fileOf } from './page-file';
import { session } from './session.svelte';

export interface TemplatesRead {
  readonly templates: readonly ControlTemplate[];
  readonly problems: readonly string[];
  /** Read this visit, rather than from what the last snapshot kept. */
  readonly live: boolean;
  /** When the device was read holding them. */
  readonly at?: string;
}

class Templates {
  /** The kept pages' bytes, by the page's hash; null while fetched, or where it can't be. */
  #bytes = $state.raw<Readonly<Record<string, Uint8Array | null>>>({});
  #asked = new Set<string>();

  /** The page the last snapshot kept of its templates. */
  keptPage(page: DevicePage): ItemPage | undefined {
    const store = driverOf(page.driver)?.templates;
    const placed = store && devices.holdingOf(page)?.placements.find((p) => p.slot === store.slot);
    return placed?.item ? session.pages.find((p): p is ItemPage => isItem(p) && p.hash === placed.item) : undefined;
  }

  /** Its templates, told; none where its driver keeps none or nothing was read yet (a kept page's file asked for once). */
  of(page: DevicePage): TemplatesRead | null {
    const store = driverOf(page.driver)?.templates;
    if (!store) return null;
    const live = devices.live[page.name];
    const held = live?.state.held.find((h) => h.slot === store.slot)?.bytes;
    if (held) return { ...store.decode(held), live: true, at: live.at };
    const kept = this.keptPage(page);
    if (!kept?.hash) return null;
    const bytes = this.#bytes[kept.hash];
    if (bytes === undefined && !this.#asked.has(kept.hash)) {
      const hash = kept.hash;
      this.#asked.add(hash);
      queueMicrotask(() => {
        this.#bytes = { ...this.#bytes, [hash]: null };
        fileOf(kept).then(
          (b) => (this.#bytes = { ...this.#bytes, [hash]: b }),
          () => {},
        );
      });
    }
    return bytes ? { ...store.decode(bytes), live: false, ...(devices.holdingOf(page)?.at ? { at: devices.holdingOf(page)!.at } : {}) } : null;
  }

  /** The channels a control sending on the track's channel may send on: its driver's track parts', as set on the device. */
  trackChannels(page: DevicePage): number[] {
    const set = channelsSet(page);
    return (driverOf(page.driver)?.templates?.trackParts ?? []).flatMap((id) => (set[id] ? [set[id]] : []));
  }
}

export const templates = new Templates();
