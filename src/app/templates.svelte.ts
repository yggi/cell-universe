// A device's configurable controls' templates as its driver tells them (`core/devices/templates.ts`), from this visit's
// read or the page its last snapshot kept of them, fetched once and kept here: what Edit › MIDI › Templates shows and
// the MIDI log names what they send by.
import {
  driverOf,
  freeTitle,
  isItem,
  templateFolder,
  templateFor,
  templateFrom,
  templatePageFiles,
  templatePlays,
  type BroughtPage,
  type ControlTemplate,
  type DevicePage,
  type ItemPage,
} from '../core';
import { sha256 } from '../web/codec';
import { keep } from './changes.svelte';
import { dialogs } from './dialogs.svelte';
import { controlsOf } from './midilog.svelte';
import { route } from './route.svelte';
import { channelsSet } from './drivers/channels';
import { devices } from './devices.svelte';
import { fileOf } from './page-file';
import { now, session } from './session.svelte';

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

/** The template pages set up for a device (`for:` it), by any controller, and those that play its kind (`plays:` its driver) naming no device. */
export const templatesFor = (device: DevicePage): ItemPage[] =>
  session.pages.filter(
    (p): p is ItemPage => isItem(p) && p.format === 'midi-template' && (templateFor(p.meta) === device.name || (!templateFor(p.meta) && templatePlays(p.meta) === device.driver)),
  );

/** The devices in the library whose drivers keep templates: the controllers a template can be set up on. */
export const controllers = (): DevicePage[] => session.pages.filter((p): p is DevicePage => p.kind === 'device' && !!driverOf((p as DevicePage).driver)?.templates);

/**
 * A new template on a controller set up for a device from the controls it is known by (`templateFrom`): which of the
 * controller's templates it is asked first, then kept as a page and opened, to be edited there. Nothing is sent.
 */
export async function newTemplateFor(controller: DevicePage, target: DevicePage): Promise<void> {
  const store = driverOf(controller.driver)?.templates;
  if (!store) return;
  const which = await dialogs.choose({
    title: `A ${store.label.replace(/s$/, '')} of ${controller.title} for ${target.title}`,
    body: `Its ${store.controls.length} controls each given one of ${target.title}'s named controls, in order, on its channel; edit them on its page. Which of ${controller.title}'s ${store.count} is it?`,
    choices: Array.from({ length: store.count }, (_, n) => ({ id: String(n), label: `${n + 1}` })),
    value: '0',
    confirm: 'Set it up',
  });
  if (which === null) return;
  const index = Number(which);
  await session.task(`Setting up a template for ${target.title}…`, async () => {
    const pages = [...(session.library?.pages.values() ?? [])];
    const title = freeTitle(target.title, templateFolder(controller.driver), pages);
    const t = templateFrom(store, index, title.slice(0, store.nameLength ?? title.length), controlsOf(target).all);
    const made = await templatePageFiles(store.encode ? { ...t, bytes: store.encode(t) } : t, {
      title,
      driver: controller.driver,
      device: controller.name,
      for: target.name,
      taken: now(),
      sha256,
      tags: [controller.driver],
      says: `Set up on [[${controller.name}]] for [[${target.name}]] from its known controls, at ${now()}.`,
    });
    await keep({ say: `Set up a ${store.label.replace(/s$/, '')} of ${controller.title} for ${target.title}.`, creates: [`${made.name}.md`], write: made.files });
    route.go('data', made.name);
  });
}

/** A page a driver brings, added to the library with an Undo (as the seed is, on the person's click), then opened. */
export async function bring(page: BroughtPage): Promise<void> {
  if (session.library?.pages.has(page.name)) return route.go('data', page.name);
  await session.task(`Adding ${page.title}…`, async () => {
    const files = await page.files({ sha256, taken: now() });
    await keep({ say: `Added ${page.title} to the library.`, creates: [`${page.name}.md`], write: [...files] });
    route.go('data', page.name);
  });
}

/**
 * The pages an engine or a driver brings that the library lacks, added at once with one Undo (#272): never over a page
 * of the same name, which stays as the person has it.
 */
export async function bringAll(pages: readonly BroughtPage[], what: string): Promise<void> {
  const missing = pages.filter((p) => !session.library?.pages.has(p.name));
  if (!missing.length) return;
  await session.task(`Adding ${what}…`, async () => {
    const files = (await Promise.all(missing.map((p) => p.files({ sha256, taken: now() })))).flat();
    await keep({ say: `Added ${missing.length} ${missing.length === 1 ? 'page' : 'pages'} of ${what}.`, creates: missing.map((p) => `${p.name}.md`), write: files });
  });
}
