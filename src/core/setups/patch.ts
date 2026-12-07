/**
 * A setup's patch as webmidi's matrix reads it (decision 095): a book of one setup, made from the page and read back
 * from it, so `PatchMatrix` draws and edits it as it is. Its outputs are the devices this computer sends MIDI to, keyed
 * by page; its input rows are the devices whose MIDI comes in, keyed by title (webmidi keys an input by its port's name);
 * its clock row is the setup's clock followers. The page keeps devices by page, never ports.
 */
import { activeSetup, DEFAULT_PROFILE, inputRow, type Routes, type SetupBook } from '@yggi/webmidi/core';
import type { PatchRoute } from '../format/library';

/** The routes' context in the book: this app's one. */
export const PATCH_CONTEXT = 'universe';

/** A device at one end of the patch: its page, its title, and its port's id where it is plugged in. */
export interface PatchEnd {
  readonly page: string;
  readonly title: string;
  readonly port?: string | undefined;
}

const rowOf = (e: PatchEnd) => inputRow({ id: e.port ?? e.page, name: e.title });

/** The book `PatchMatrix` draws: one setup, its outputs `to`, its routes the patch's, its clock row `clock`. */
export function bookOf(patch: readonly PatchRoute[], clock: readonly string[], outputs: readonly PatchEnd[], inputs: readonly PatchEnd[]): SetupBook {
  const routes: Record<string, Record<string, number | readonly number[]>> = {};
  for (const r of patch) {
    const from = inputs.find((i) => i.page === r.from);
    if (!from || !outputs.some((o) => o.page === r.to)) continue;
    (routes[rowOf(from)] ??= {})[r.to] = r.channel;
  }
  const setup = {
    id: 'patch',
    name: 'Patch',
    outputs: outputs.map((o) => ({ key: o.page, id: o.port ?? `page:${o.page}`, name: o.title })),
    plays: {},
    routes: { [PATCH_CONTEXT]: routes as Routes },
    clock: clock.filter((c) => outputs.some((o) => o.page === c)),
  };
  return { version: 1, devices: {}, defaults: DEFAULT_PROFILE, setups: [setup], active: setup.id };
}

/** A book `PatchMatrix` handed back, read as the page's patch and clock row; rows and outputs it doesn't know passed by. */
export function patchFromBook(book: SetupBook, outputs: readonly PatchEnd[], inputs: readonly PatchEnd[]): { readonly patch: PatchRoute[]; readonly clock: string[] } {
  const setup = activeSetup(book);
  const routes = setup.routes[PATCH_CONTEXT] ?? {};
  const patch: PatchRoute[] = [];
  for (const [row, crossings] of Object.entries(routes)) {
    const from = inputs.find((i) => rowOf(i) === row);
    if (!from) continue;
    for (const [key, channel] of Object.entries(crossings)) if (outputs.some((o) => o.page === key)) patch.push({ from: from.page, to: key, channel });
  }
  return { patch, clock: setup.clock.filter((c) => outputs.some((o) => o.page === c)) };
}

/** The row a device's input is in the book: what `forwardsOf` takes for a message it plays. */
export const patchRow = (e: PatchEnd): string => rowOf(e);
