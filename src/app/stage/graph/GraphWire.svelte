<script lang="ts">
  // A wire of the stage's graph (decision 189): a part's notes (thin) or its sound (thick), in the part's colour; what is
  // no one part's (the mix's out, the main chain) in the soft ink. Lit while its part is heard, what it carries moving
  // along it; pointed at, its part followed. Its path in right angles, routed as the setup's are (the kit's `routeWires`).
  import { BaseEdge, EdgeLabel, type Edge, type EdgeProps } from '@xyflow/svelte';
  import type { GraphWire } from '../../../core';
  import type { Point } from '../../../ui/graph';
  import { Marks, wirePath } from '../../../ui/graph';
  import { PickButton } from '../../../ui/pick';
  import { listPick } from '../../pick.svelte';

  type Data = GraphWire & {
    lit?: boolean;
    faded?: boolean;
    onfollow?: (part: string | null) => void;
    /** What a stage put on it may be; none, no "+". */
    offers?: readonly { readonly value: string; readonly title: string }[];
    oninsert?: (name: string) => void;
    /** Its path's corners; none, a curve. */
    points?: readonly Point[] | undefined;
  };
  let { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<Edge<Data & Record<string, unknown>, 'wire'>> = $props();
  /** What moves along a lit wire: so many marks, the sound's slower. */
  const MARKS = 3;
  const drawn = $derived(wirePath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition }, data?.points, 0.35));
  const path = $derived(drawn[0]);
  // what may go on the wire, picked in the window (decision 191 step 4)
  const offerPick = $derived(
    listPick(
      'wire',
      data?.part ? 'This part, here' : 'The main chain, here',
      (data?.offers ?? []).map((o) => ({ value: o.value, title: o.title, kind: data?.at?.chain === 'audio' || data?.at?.chain === 'main' ? 'audio' : 'events' })),
    ),
  );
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
      <Marks {path} count={MARKS} {seconds} r={data.signal === 'audio' ? 3 : 2.2} fill="var(--text)" />
    {/if}
  </g>
  {#if data.offers?.length}
    <!-- a stage put on the wire, at its place in its chain: the table's "+ processor" where it goes -->
    <EdgeLabel x={drawn[1]} y={drawn[2]} class="wire-plus nodrag nopan">
      <span class="plus" data-at="{data.at?.chain}:{data.at?.part ?? ''}:{data.at?.index}">
        <PickButton
          chosen="+"
          label="Put a processor on {data.part ? 'this part' : 'the main chain'} here"
          title="Put a processor here"
          class="ghost small"
          scope={offerPick.scope}
          search={offerPick.search}
          onpick={(r) => data.oninsert?.(offerPick.valueOf(r))}
        />
      </span>
    </EdgeLabel>
  {/if}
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
  :global(.wire-plus) {
    pointer-events: all;
  }
  .plus :global(.pick-button) {
    appearance: none;
    width: 18px;
    height: 18px;
    min-height: 0;
    padding: 0;
    border-radius: 50%;
    border: 1px solid var(--line-strong);
    background: var(--panel);
    color: var(--soft);
    font: 600 12px/16px var(--sans);
    text-align: center;
    min-width: 0;
    cursor: pointer;
    opacity: 0.7;
  }
  .plus :global(.pick-button:hover),
  .plus :global(.pick-button:focus-visible) {
    opacity: 1;
    color: var(--text);
    border-color: var(--text);
  }
</style>
