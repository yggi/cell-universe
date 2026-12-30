<script lang="ts">
  // A wire of a net (decision 207): its colour and its weight what it carries; a dot where one parts or several meet;
  // dashed where how it runs isn't known, dim where a switch leaves it unheard. In its part's colour where it is one part's,
  // and lit, what it carries moving along it, while something passes.
  import { BaseEdge, EdgeLabel, type Edge, type EdgeProps } from '@xyflow/svelte';
  import type { NetWire } from '../../core/graph';
  import { LANE, Marks, wirePath, type Point } from '../../ui/graph';
  import type { NetView } from './view';

  type Data = NetWire & { readonly view: NetView; readonly points?: readonly Point[] | undefined };
  let { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<Edge<Data & Record<string, unknown>, 'net'>> = $props();
  const drawn = $derived(wirePath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition }, data?.points, 0.35));
  const path = $derived(drawn[0]);
  /** Where its "+" stands: on a lane between two columns set aside by the lane, as the next one is closer than a "+" is wide. */
  const plus = $derived({ x: drawn[1] + (drawn[2] === sourceY || drawn[2] === targetY ? 0 : ((Math.abs(Math.round(drawn[2] / LANE)) % 3) - 1) * 22), y: drawn[2] });
  const at = $derived(data?.points && data.points.length > 3 ? { parts: data.points[1]!, meets: data.points[data.points.length - 2]! } : undefined);
  const own = $derived(data?.view.wire?.(data));
  /** What moves along a lit wire: so many marks, each so long on its way, in seconds. */
  const MARKS = $derived(data?.kind === 'audio' ? { count: 3, seconds: 1.6, r: 3 } : { count: 3, seconds: 1.1, r: 2.2 });
</script>

{#if data}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <g
    class="wire {data.kind}"
    class:unheard={!data.view.heard(data.when)}
    class:unsure={data.unsure}
    class:lit={own?.lit}
    style:--own={own?.colour}
    data-wire={id}
    class:faded={own?.faded}
    data-lit={own?.lit ? '' : undefined}
    data-part={own?.part}
    onpointerenter={() => own?.part !== undefined && data.view.follow?.(own.part)}
    onpointerleave={() => data.view.follow?.(undefined)}
  >
    {#if data.unsure}<title>Not known: {data.unsure}</title>{/if}
    <BaseEdge {path} interactionWidth={data.unsure || own?.part !== undefined ? 12 : 0} />
    {#if own?.lit}<Marks {path} {...MARKS} fill="var(--text)" />{/if}
    {#if at && data.parts}<circle cx={at.parts.x} cy={sourceY} r="3.5" />{/if}
    {#if at && data.meets}<circle cx={at.meets.x} cy={targetY} r="3.5" />{/if}
  </g>
  {#if own?.add}
    <EdgeLabel x={plus.x} y={plus.y} class="wire-plus nodrag nopan">
      <button
        type="button"
        class="pick-button"
        data-at={own.at}
        aria-haspopup="dialog"
        aria-label="Put a processor on {own.part === undefined ? 'the main chain' : 'this part'} here"
        title="Put a processor here"
        onclick={own.add}
      >
        +
      </button>
    </EdgeLabel>
  {/if}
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
  .faded {
    opacity: 0.15;
  }
  .lit :global(.svelte-flow__edge-path) {
    opacity: 1;
    filter: drop-shadow(0 0 2px var(--own, var(--c)));
  }
  :global(.svelte-flow__edge-label.wire-plus) {
    background: none;
    pointer-events: all;
  }
  .pick-button {
    all: unset;
    box-sizing: border-box;
    width: 18px;
    height: 18px;
    border: 1px solid var(--line-strong);
    border-radius: 50%;
    background: var(--panel);
    color: var(--soft);
    font: 600 12px/16px var(--sans);
    text-align: center;
    cursor: pointer;
    opacity: 0.7;
  }
  .pick-button:is(:hover, :focus-visible) {
    opacity: 1;
    color: var(--text);
    border-color: var(--text);
  }
  .unheard {
    opacity: 0.25;
  }
</style>
