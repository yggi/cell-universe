<script lang="ts">
  // A wire of a setup's graph (decisions 051 and 053), from an output on one node's right to an input on another's left:
  // its colour its state, its weight its signal, its arrow its way; a signal moving along it while it is verified or
  // being checked. The wires of one USB cable are a bundle: named once, and chosen together. A wire that carries the
  // setup's clock is drawn with a second, accent line (decision 077).
  import { BaseEdge, getBezierPath, type Edge, type EdgeProps } from '@xyflow/svelte';

  type Data = { state: string; signal: string; label: string; flowing: boolean; clock?: boolean; selected: boolean; kin: boolean; bundle: boolean; marker: string; still: boolean };
  let { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<Edge<Data, 'wire'>> = $props();

  // a wire back to the left of where it starts (the computer playing to a device beside it) loops out wide
  const drawn = $derived(getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, curvature: targetX < sourceX ? 0.6 : 0.3 }));
</script>

{#if data}
  <g class="wire {data.state} {data.signal}" class:selected={data.selected} class:kin={data.kin} class:bundle={data.bundle} class:clock={data.clock} data-wire={id}>
    <BaseEdge path={drawn[0]} markerEnd="url(#{data.marker}-{data.state})" interactionWidth={14} />
    {#if data.flowing && !data.still}
      <circle r={data.signal === 'audio' ? 3.5 : 2.5} class="pulse">
        <animateMotion dur={data.signal === 'audio' ? '1.4s' : '1s'} repeatCount="indefinite" path={drawn[0]} />
      </circle>
    {/if}
    {#if data.label}<text x={drawn[1]} y={drawn[2] - 5} text-anchor="middle">{data.label}</text>{/if}
  </g>
{/if}

<style>
  .clock :global(.svelte-flow__edge-path) {
    filter: drop-shadow(0 0 2px var(--accent));
  }
  .wire :global(.svelte-flow__edge-path) {
    stroke: var(--soft);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
  }
  .wire.audio :global(.svelte-flow__edge-path) {
    stroke-width: 2.5;
  }
  .wire.verified :global(.svelte-flow__edge-path) {
    stroke: var(--ok);
    stroke-dasharray: none;
  }
  .wire.failed :global(.svelte-flow__edge-path) {
    stroke: var(--warn);
    stroke-dasharray: none;
  }
  .wire.absent :global(.svelte-flow__edge-path) {
    stroke: var(--faint);
    stroke-dasharray: 1 5;
    opacity: 0.7;
  }
  .wire.selected :global(.svelte-flow__edge-path),
  .wire.kin :global(.svelte-flow__edge-path) {
    filter: drop-shadow(0 0 3px var(--accent));
  }
  .pulse {
    fill: var(--accent);
  }
  .wire.verified .pulse {
    fill: var(--ok);
  }
  text {
    font-family: var(--mono);
    font-size: 9px;
    fill: var(--soft);
    paint-order: stroke;
    stroke: var(--bg);
    stroke-width: 3px;
    pointer-events: none;
  }
  .wire.failed text {
    fill: var(--warn);
  }
</style>
