<script lang="ts">
  // A wire of a setup's graph (decision 050), drawn between its nodes' edges in its lane: its colour its state, its
  // weight its signal, its arrow its way; a signal moving along it while it is verified or being checked.
  import { BaseEdge, useInternalNode, type Edge, type EdgeProps } from '@xyflow/svelte';
  import { wirePath, type Box } from '../../core';

  type Data = { state: string; signal: string; lane: number; label: string; flowing: boolean; selected: boolean; marker: string; still: boolean };
  let { id, source, target, data }: EdgeProps<Edge<Data, 'wire'>> = $props();

  const from = useInternalNode(() => ({ id: source }));
  const to = useInternalNode(() => ({ id: target }));
  const box = (n: typeof from.current): Box | undefined =>
    n && { x: n.internals.positionAbsolute.x, y: n.internals.positionAbsolute.y, width: n.measured.width ?? 160, height: n.measured.height ?? 44 };
  const drawn = $derived.by(() => {
    const a = box(from.current);
    const b = box(to.current);
    return a && b && data ? wirePath(a, b, data.lane) : undefined;
  });
</script>

{#if drawn && data}
  <g class="wire {data.state} {data.signal}" class:selected={data.selected} data-wire={id}>
    <BaseEdge path={drawn.path} markerEnd="url(#{data.marker}-{data.state})" interactionWidth={14} />
    {#if data.flowing && !data.still}
      <circle r={data.signal === 'audio' ? 3.5 : 2.5} class="pulse">
        <animateMotion dur={data.signal === 'audio' ? '1.4s' : '1s'} repeatCount="indefinite" path={drawn.path} />
      </circle>
    {/if}
    <text x={drawn.x} y={drawn.y - 4} text-anchor="middle">{data.label}</text>
  </g>
{/if}

<style>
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
  .wire.selected :global(.svelte-flow__edge-path) {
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
