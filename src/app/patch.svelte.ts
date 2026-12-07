// The patch the app runs on (decision 095): where this computer passes what a device plays, kept in this browser as the
// current setup's (as its clock is), or taken from a setup's page by "Run the app on it". While it runs, each device it
// passes from is listened to, and each message it plays goes through webmidi's `forwardsOf` (channel voice only,
// re-channelled per crossing, never a system message) and out with `devices.play`, judged by the person's allowance.
import { forwardsOf } from '@yggi/webmidi/core';
import { bookOf, COMPUTER, PATCH_CONTEXT, patchRow, setupPatchOf, type DevicePage, type PatchEnd, type PatchRoute, type SetupPage } from '../core';
import { clocks } from './clock.svelte';
import { devices } from './devices.svelte';
import { keepJson, keptJson } from './kept';

/** A setup's devices as the patch's ends: those whose MIDI comes in, and those this computer sends MIDI to. */
export function patchEnds(
  setup: Pick<SetupPage, 'devices' | 'patch' | 'clock'>,
  pages: readonly DevicePage[] = devices.pages(),
): { readonly inputs: PatchEnd[]; readonly outputs: PatchEnd[] } {
  const named = [...new Set([...setup.devices, ...(setup.patch ?? []).flatMap((r) => [r.from, r.to])])].filter((n) => n !== COMPUTER);
  const inputs: PatchEnd[] = [];
  const outputs: PatchEnd[] = [];
  for (const name of named) {
    const page = pages.find((p) => p.name === name);
    const found = page && devices.foundFor(page);
    const title = page?.title ?? name.split('/').pop() ?? name;
    if (found?.input || setup.patch?.some((r) => r.from === name)) inputs.push({ page: name, title, port: found?.input?.id });
    if (found?.output || setup.patch?.some((r) => r.to === name) || setup.clock?.followers.includes(name)) outputs.push({ page: name, title, port: found?.output?.id });
  }
  return { inputs, outputs };
}

class Patchbay {
  /** The patch the app runs on: the current setup's, kept in this browser. */
  chosen = $state.raw<readonly PatchRoute[]>([]);
  /** How many messages it passed on since it started running, for the MIDI tab to say. */
  passed = $state(0);

  constructor() {
    const kept = setupPatchOf(keptJson('patch'), (t) => t || undefined);
    if (kept.length) this.chosen = kept;
  }

  choose(patch: readonly PatchRoute[]): void {
    this.chosen = patch;
    keepJson('patch', patch.length ? patch.map((r) => ({ from: r.from, to: r.to, channel: typeof r.channel === 'number' ? r.channel : [...r.channel] })) : undefined);
  }

  /**
   * The chosen patch run (the shell's effect, again as MIDI connects, the devices change or the patch does): each device
   * it passes from listened to while plugged in. A function that stops listening.
   */
  run(): () => void {
    const patch = this.chosen;
    if (!patch.length || !devices.midi) return () => {};
    const pages = devices.pages();
    const setup = { devices: [], patch, ...(clocks.chosen ? { clock: clocks.chosen } : {}) };
    const { inputs, outputs } = patchEnds(setup, pages);
    const book = bookOf(patch, [], outputs, inputs);
    const stops = inputs.flatMap((end) => {
      const page = pages.find((p) => p.name === end.page);
      if (!page || !end.port) return [];
      const row = patchRow(end);
      return [
        devices.listen(page, (data) => {
          for (const f of forwardsOf(book, PATCH_CONTEXT, row, data)) {
            const to = pages.find((p) => p.name === f.output);
            if (to && devices.play(to, f.data)) this.passed++;
          }
        }),
      ];
    });
    return () => stops.forEach((s) => s());
  }
}

export const patchbay = new Patchbay();
