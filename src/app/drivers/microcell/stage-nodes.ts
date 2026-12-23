// What a device of cells brings to the nodes of its Flow (decision 200): the names of what it keeps in its slots, and
// each channel's processor by its own piece.
import type { DevicePage, GraphNode } from '../../../core';
import { channelCells } from './channels-cells.svelte';
import { manifestOf } from './program.svelte';
import { slots } from './slots.svelte';

/** The channel a node of the device's stage is of, where it is one part's. */
export const channelOfNode = (page: DevicePage, node: Pick<GraphNode, 'part'>): number | undefined => manifestOf(page)?.stage?.parts.find((p) => p.id === node.part)?.channel;

const channelsOf = (page: DevicePage, parts: readonly string[]) => (manifestOf(page)?.stage?.parts ?? []).filter((p) => parts.includes(p.id)).map((p) => p.channel);

export const watchChannels = (page: DevicePage, parts: () => readonly string[]) => channelCells.watch(page, () => channelsOf(page, parts()));

export function knownOfChannels(page: DevicePage) {
  const parts = manifestOf(page)?.stage?.parts ?? [];
  const names = Object.fromEntries((slots.of(page).slots ?? []).map((s) => [s.slot, s.name]));
  return {
    programs: Object.fromEntries(parts.map((p) => [p.program, names])),
    processors: Object.fromEntries(
      parts.flatMap((p) => {
        const x = channelCells.processor(page, p.channel);
        return x?.name ? [[p.id, { title: x.name, ...(x.sequence ? { sub: `cells · ${x.sequence.steps.length} steps`, inside: true } : {}) }]] : [];
      }),
    ),
  };
}
