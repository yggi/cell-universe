<script lang="ts">
  // What a channel's node brings to its face in Flow beside its choice (decision 200): its processor's sequence, drawn on
  // and sent as the hand lets go, or its instrument's own knobs, whatever piece of cells it is.
  import type { DevicePage, GraphNode } from '../../../core';
  import type { FaceParam } from '../../../core/perform/face';
  import Face from '../../stage/Face.svelte';
  import SequenceFace from '../../stage/SequenceFace.svelte';
  import { channelCells } from './channels-cells.svelte';
  import { channelOfNode } from './stage-nodes';

  let { page, node }: { page: DevicePage; node: GraphNode } = $props();
  const channel = $derived(channelOfNode(page, node));
  const processor = $derived(channel === undefined || node.kind !== 'events' ? undefined : channelCells.processor(page, channel));
  const sequence = $derived(processor?.sequence);
  const playing = $derived(channel === undefined || node.kind !== 'instrument' ? undefined : channelCells.playing(page, channel));
  const share = (k: { readonly name: string; readonly value: number }): FaceParam => ({
    name: k.name,
    label: k.name,
    domain: { kind: 'range', lo: 0, hi: 1, step: 0.01 },
    value: k.value / 16383,
  });
</script>

{#if channel !== undefined}
  {#if sequence}
    <SequenceFace
      {sequence}
      at={channelCells.step(page, channel)}
      label="Channel {channel}"
      ondraw={(drawn) => channelCells.draw(page, channel, drawn)}
      onlift={() => void channelCells.lift(page, channel)}
      ontake={(got) => channelCells.take(page, channel, got)}
    />
  {:else if processor?.problem}<p class="soft small">Its steps aren’t shown: {processor.problem}.</p>
  {:else if node.kind === 'events'}<p class="soft small">Reading its sequence…</p>{/if}
  {#if playing?.knobs.length}
    <Face
      face={{ params: playing.knobs.map(share) }}
      label="Channel {channel}"
      onchange={(name, x) => {
        const k = playing.knobs.find((y) => y.name === name);
        if (k) channelCells.turn(page, channel, k, Number(x));
      }}
    />
  {/if}
{/if}
