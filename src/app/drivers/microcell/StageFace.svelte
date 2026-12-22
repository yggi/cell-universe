<script lang="ts">
  // What a channel's node brings to its face in Flow beside its choice (decision 200): its processor's sequence, drawn on
  // and sent as the hand lets go, or its instrument's own knobs, whatever piece of cells it is.
  import { STEPS_MOST } from '../../../core/cells/sequence';
  import type { DevicePage, GraphNode } from '../../../core';
  import type { FaceParam } from '../../../core/perform/face';
  import Face from '../../stage/Face.svelte';
  import StepLanes from '../../stage/StepLanes.svelte';
  import { channelCells } from './channels-cells.svelte';
  import { channelOfNode } from './stage-nodes';

  let { page, node }: { page: DevicePage; node: GraphNode } = $props();
  const channel = $derived(channelOfNode(page, node));
  const processor = $derived(channel === undefined || node.kind !== 'events' ? undefined : channelCells.processor(page, channel));
  const sequence = $derived(processor?.sequence);
  const playing = $derived(channel === undefined || node.kind !== 'instrument' ? undefined : channelCells.playing(page, channel));
  const LONG = 'steps';
  // (its length is taken once the hand lets go: turned shorter and back, the steps past it are still there)
  let long = $state<number>();
  const knobs = $derived<FaceParam[]>(
    sequence ? [...sequence.params, { name: LONG, label: 'steps', domain: { kind: 'range', lo: 1, hi: STEPS_MOST, step: 1 }, value: long ?? sequence.steps.length, rest: 16 }] : [],
  );
  // (turned by a key, or its double press, nothing lets go: sent once it rests)
  const REST_MS = 500;
  let held = false;
  let rests: ReturnType<typeof setTimeout> | undefined;
  function turn(name: string, x: FaceParam['value']) {
    if (channel === undefined) return;
    if (name === LONG) long = Number(x);
    else channelCells.draw(page, channel, { params: { [name]: Number(x) } });
    clearTimeout(rests);
    if (!held) rests = setTimeout(lift, REST_MS);
  }
  function lift() {
    clearTimeout(rests);
    held = false;
    if (channel === undefined) return;
    if (long !== undefined) channelCells.draw(page, channel, { long });
    long = undefined;
    void channelCells.lift(page, channel);
  }
  const share = (k: { readonly name: string; readonly value: number }): FaceParam => ({
    name: k.name,
    label: k.name,
    domain: { kind: 'range', lo: 0, hi: 1, step: 0.01 },
    value: k.value / 16383,
  });
</script>

{#if channel !== undefined}
  {#if sequence}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="sequence" onpointerdowncapture={() => (held = true)} onpointerupcapture={() => (held = false)} onpointercancelcapture={() => (held = false)}>
      <Face face={{ params: knobs }} label="Channel {channel}’s sequence" onchange={turn} onlift={lift} />
      <StepLanes
        steps={sequence.steps}
        at={channelCells.step(page, channel)}
        label="Channel {channel}’s steps"
        onchange={(steps) => channelCells.draw(page, channel, { steps })}
        onlift={lift}
      />
    </div>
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

<style>
  .sequence {
    display: grid;
    grid-template-columns: 9.5rem minmax(0, 1fr);
    gap: 1.5rem;
    align-items: start;
  }
  .sequence > :global(.lanes) {
    overflow-x: auto;
  }
  @media (max-width: 640px) {
    .sequence {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
