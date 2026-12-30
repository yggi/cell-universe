<script lang="ts">
  // A wire of a net (decision 207): its colour and its weight what it carries; a dot where one parts or several meet;
  // dashed where how it runs isn't known, dim where a switch leaves it unheard. In its part's colour where it is one part's,
  // and lit, what it carries moving along it, while something passes.
  import { BaseEdge, type Edge, type EdgeProps } from '@xyflow/svelte';
  import type { NetWire } from '../../core/graph';
  import { Marks, wirePath, type Point } from '../../ui/graph';
  import type { NetView } from './view';

  type Data = NetWire & { readonly view: NetView; readonly points?: readonly Point[] | undefined };
  let { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<Edge<Data & Record<string, unknown>, 'net'>> = $props();
  const path = $derived(wirePath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition }, data?.points)[0]);
  const at = $derived(data?.points && data.points.length > 3 ? { parts: data.points[1]!, meets: data.points[data.points.length - 2]! } : undefined);
  const own = $derived(data?.view.wire?.(data));
  /** What moves along a lit wire: so many marks, each so long on its way, in seconds. */
  const MARKS = { count: 3, seconds: 1.1 };
</script>

{#if data}
  <g
    class="wire {data.kind}"
    class:unheard={!data.view.heard(data.when)}
    class:unsure={data.unsure}
    class:lit={own?.lit}
    style:--own={own?.colour}
    data-wire={id}
    data-lit={own?.lit ? '' : undefined}
  >
    {#if data.unsure}<title>Not known: {data.unsure}</title>{/if}
    <BaseEdge {path} interactionWidth={data.unsure ? 12 : 0} />
    {#if own?.lit}<Marks {path} {...MARKS} r={2.2} fill="var(--text)" />{/if}
    {#if at && data.parts}<circle cx={at.parts.x} cy={sourceY} r="3.5" />{/if}
    {#if at && data.meets}<circle cx={at.meets.x} cy={targetY} r="3.5" />{/if}
  </g>
{/if}

<style>
  .wire {
    --c: var(--text);
    --w: 1.6;
  }
  .notes,
  .channel {
    --c: var(--k-static);
  }
  .clock,
  .transport {
    --c: var(--look);
  }
  .midi,
  .controls,
  .data,
  .network {
    --c: var(--k-transform);
  }
  .usb {
    --c: var(--k-hold);
  }
  .audio {
    --w: 2.6;
  }
  .wire :global(.svelte-flow__edge-path) {
    stroke: var(--own, var(--c));
    stroke-width: var(--w);
    opacity: 0.9;
  }
  .wire > circle {
    fill: var(--own, var(--c));
  }
  .unsure :global(.svelte-flow__edge-path) {
    stroke-dasharray: 5 5;
  }
  .unheard {
    opacity: 0.25;
  }
</style>
