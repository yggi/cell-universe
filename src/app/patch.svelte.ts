// The patch the app runs on (decision 095): where this computer passes what a device plays, kept in this browser as the
// current setup's (as its clock is), or taken from a setup's page by "Run the app on it". While it runs, each device it
// passes from is listened to, and each message it plays goes through webmidi's `forwardsOf` (channel voice only,
// re-channelled per crossing, never a system message) and out with `devices.play`, judged by the person's allowance; a
// device whose notes are played on a sibling port is passed to and heard on that one (decision 164).
import { forwardsOf } from '@yggi/webmidi/core';
import {
  bookOf,
  isHost,
  deviceMidiYaml,
  KEYS_ROW,
  PATCH_CONTEXT,
  patchRow,
  setupPatchOf,
  withKey,
  type DeviceMidi,
  type DevicePage,
  type PatchEnd,
  type PatchRoute,
  type SetupPage,
} from '../core';
import { chains, isCellsEnd } from './chains.svelte';
import { editPages } from './pages.svelte';
import { clocks } from './clock.svelte';
import { devices } from './devices.svelte';
import { keepJson, keptJson } from './kept';

/** A setup's devices as the patch's ends: those whose MIDI comes in, and those this computer sends MIDI to, each with its profile. */
export function patchEnds(
  setup: Pick<SetupPage, 'devices' | 'patch' | 'clock'>,
  pages: readonly DevicePage[] = devices.pages(),
): { readonly inputs: PatchEnd[]; readonly outputs: PatchEnd[] } {
  // (a page of cells, an instrument or a processor, is no device: the matrix draws it as a column of its own, decision 133)
  const named = [...new Set([...setup.devices, ...(setup.patch ?? []).flatMap((r) => [r.from, r.to])])].filter((n) => !isHost(n) && !isCellsEnd(n));
  const inputs: PatchEnd[] = [];
  const outputs: PatchEnd[] = [];
  for (const name of named) {
    const page = pages.find((p) => p.name === name);
    // the ports it plays and is played by (decision 164): its playing sibling's where its driver names one
    const found = page && devices.portsOf(page, 'played');
    const title = page?.title ?? name.split('/').pop() ?? name;
    if (found?.input || setup.patch?.some((r) => r.from === name)) inputs.push({ page: name, title, port: found?.input?.id });
    if (found?.output || setup.patch?.some((r) => r.to === name) || setup.clock?.followers.includes(name))
      outputs.push({ page: name, title, port: found?.output?.id, midi: page?.midi });
  }
  return { inputs, outputs };
}

/** The devices plugged in that a setup doesn't name, which its matrix offers to add (decision 106). */
export function patchOffered(setup: Pick<SetupPage, 'devices'>, pages: readonly DevicePage[] = devices.pages()): PatchEnd[] {
  return pages.flatMap((p) => {
    const port = setup.devices.includes(p.name) ? undefined : devices.portsOf(p, 'played')?.output?.id;
    return port ? [{ page: p.name, title: p.title, port, midi: p.midi }] : [];
  });
}

/** Devices' profiles changed from the matrix (decision 106), each on its page, with one Undo. */
export function keepMidi(changes: readonly { readonly page: DevicePage; readonly midi: DeviceMidi | undefined }[]) {
  if (!changes.length) return;
  const midi = new Map(changes.map((c) => [c.page.name, c.midi]));
  const names = changes.map((c) => c.page.title).join(', ');
  return editPages(
    'Keeping how MIDI is sent…',
    changes.map((c) => c.page),
    (t, p) => withKey(t, 'midi', deviceMidiYaml(midi.get(p.name))),
    `How MIDI is sent to ${names} kept.`,
  );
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
    const send = (data: ArrayLike<number>, row: string) => {
      for (const f of forwardsOf(book, PATCH_CONTEXT, row, data)) {
        const to = pages.find((p) => p.name === f.output);
        // clamped to a setup's limits on the way (decision 169)
        if (to && this.through(to, f.data).every((d) => devices.play(to, d, undefined, 'person', false, 'played'))) this.passed++;
      }
    };
    this.#keys = (data) => send(data, KEYS_ROW);
    const stops = inputs.flatMap((end) => {
      const page = pages.find((p) => p.name === end.page);
      if (!page || !end.port) return [];
      const row = patchRow(end);
      return [devices.listen(page, (data) => send(data, row), 'played')];
    });
    return () => {
      stops.forEach((s) => s());
      this.#keys = () => {};
    };
  }

  #keys: (data: readonly number[]) => void = () => {};

  /** What a message passed on to a device becomes on the way: itself, or the limits' clamp (decision 169), set by them. */
  through: (to: DevicePage, data: ArrayLike<number>) => number[][] = (_, data) => [Array.from(data)];

  /** A note played on this computer's keys (decision 106): passed on where the patch crosses its keys to a device. */
  keys(data: readonly number[]): void {
    this.#keys(data);
    chains.keys(data);
  }

  /** Whether the patch crosses this computer's keys to anything. */
  keysCrossed(): boolean {
    return this.chosen.some((r) => isHost(r.from));
  }
}

export const patchbay = new Patchbay();
