// What a device of cells brings to the nodes of its Stage (decision 200): the names of what it keeps in its slots, and
// each channel's processor by its own piece.
import type { DevicePage, NodeAt } from '../../../core';
import { channelCells } from './channels-cells.svelte';
import { manifestOf } from './program.svelte';
import { slots } from './slots.svelte';

/** The channel a place in the device's graph is of, where it is one part's row. */
export const channelAt = (page: DevicePage, at: NodeAt): number | undefined => manifestOf(page)?.stage?.parts.find((p) => p.id === at.row)?.channel;

const channelsOf = (page: DevicePage, parts: readonly string[]) => (manifestOf(page)?.stage?.parts ?? []).filter((p) => parts.includes(p.id)).map((p) => p.channel);

export const watchChannels = (page: DevicePage, parts: () => readonly string[]) => channelCells.watch(page, () => channelsOf(page, parts()));

export function knownOfChannels(page: DevicePage) {
  const parts = manifestOf(page)?.stage?.parts ?? [];
  const names = Object.fromEntries((slots.of(page).slots ?? []).map((s) => [s.slot, s.name]));
  const first = slots.first(page);
  return {
    ...(first ? { told: { [first.parameter]: first.value } } : {}),
    programs: Object.fromEntries(parts.map((p) => [p.program, names])),
    processors: Object.fromEntries(
      parts.flatMap((p) => {
        const x = channelCells.processor(page, p.channel);
        return x?.name ? [[p.id, { title: x.name, ...(x.sequence ? { steps: true } : {}) }]] : [];
      }),
    ),
  };
}
