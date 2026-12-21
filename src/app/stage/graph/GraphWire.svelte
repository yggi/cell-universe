<script lang="ts">
  // A wire of the stage's graph (decision 189): a part's notes (thin) or its sound (thick), in the part's colour; what is
  // no one part's (the mix's out, the main chain) in the soft ink.
  import { BaseEdge, getBezierPath, type Edge, type EdgeProps } from '@xyflow/svelte';
  import type { GraphWire } from '../../../core';

  let { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<Edge<GraphWire & Record<string, unknown>, 'wire'>> = $props();
  const path = $derived(getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, curvature: 0.35 })[0]);
</script>

{#if data}
  <g class="wire {data.signal}" style:--c={data.colour} data-wire={id} data-part={data.part}>
    <BaseEdge {path} interactionWidth={0} />
  </g>
{/if}

<style>
  .wire :global(.svelte-flow__edge-path) {
    stroke: var(--c);
    stroke-width: 1.6;
    opacity: 0.85;
  }
  .wire.audio :global(.svelte-flow__edge-path) {
    stroke-width: 3.2;
  }
</style>
