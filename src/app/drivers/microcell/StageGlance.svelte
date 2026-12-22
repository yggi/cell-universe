<script lang="ts">
  // A channel's processor at a glance on its card in Flow (decision 200): its steps, and the one heard now.
  import type { DevicePage, GraphNode } from '../../../core';
  import StepGlance from '../../stage/StepGlance.svelte';
  import { channelCells } from './channels-cells.svelte';
  import { channelOfNode } from './stage-nodes';

  let { page, node }: { page: DevicePage; node: GraphNode } = $props();
  const channel = $derived(channelOfNode(page, node));
  const sequence = $derived(channel === undefined ? undefined : channelCells.processor(page, channel)?.sequence);
</script>

{#if node.kind === 'events' && sequence}<div class="glance"><StepGlance steps={sequence.steps} at={channelCells.step(page, channel!)} /></div>{/if}

<style>
  .glance {
    margin-top: 6px;
  }
</style>
