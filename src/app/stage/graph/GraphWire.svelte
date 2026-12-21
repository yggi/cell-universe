<script lang="ts">
  // A wire of the stage's graph (decision 189): a part's notes (thin) or its sound (thick), in the part's colour; what is
  // no one part's (the mix's out, the main chain) in the soft ink. Lit while its part is heard, what it carries moving
  // along it; pointed at, its part followed.
  import { BaseEdge, getBezierPath, type Edge, type EdgeProps } from '@xyflow/svelte';
  import type { GraphWire } from '../../../core';

  type Data = GraphWire & { lit?: boolean; faded?: boolean; onfollow?: (part: string | null) => void };
  let { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<Edge<Data & Record<string, unknown>, 'wire'>> = $props();
  /** What moves along a lit wire: so many marks, so long a way, the sound's slower. */
  const MARKS = [0, 1 / 3, 2 / 3];
  const path = $derived(getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, curvature: 0.35 })[0]);
</script>

{#if data}
  {@const seconds = data.signal === 'audio' ? 1.6 : 1.1}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <g
    class="wire {data.signal}"
    class:lit={data.lit}
    class:faded={data.faded}
    style:--c={data.colour}
    data-wire={id}
    data-part={data.part}
    data-lit={data.lit ? '' : undefined}
    onpointerenter={() => data.part && data.onfollow?.(data.part)}
    onpointerleave={() => data.onfollow?.(null)}
  >
    <BaseEdge {path} interactionWidth={data.part ? 12 : 0} />
    {#if data.lit}
      {#each MARKS as at (at)}
        <circle r={data.signal === 'audio' ? 3 : 2.2} class="mark">
          <animateMotion dur="{seconds}s" begin="-{at * seconds}s" repeatCount="indefinite" {path} />
        </circle>
      {/each}
    {/if}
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
  .wire:not(.lit) :global(.svelte-flow__edge-path) {
    opacity: 0.55;
  }
  .wire.lit :global(.svelte-flow__edge-path) {
    opacity: 1;
    filter: drop-shadow(0 0 2px var(--c));
  }
  .wire.faded {
    opacity: 0.15;
  }
  .mark {
    fill: var(--text);
    pointer-events: none;
  }
</style>
