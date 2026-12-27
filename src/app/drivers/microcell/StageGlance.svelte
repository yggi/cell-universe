<script lang="ts">
  // A channel's processor at a glance on its card on its Stage (decision 200): its steps, and the one heard now.
  import type { DevicePage, NodeAt } from '../../../core';
  import StepGlance from '../../stage/StepGlance.svelte';
  import { channelCells } from './channels-cells.svelte';
  import { channelAt } from './stage-nodes';

  let { page, at, column }: { page: DevicePage; at: NodeAt; column: string } = $props();
  const channel = $derived(channelAt(page, at));
  const sequence = $derived(channel === undefined ? undefined : channelCells.processor(page, channel)?.sequence);
</script>

{#if at.node === 'processors' && column === 'steps' && sequence}<StepGlance steps={sequence.steps} at={channelCells.step(page, channel!)} />{/if}
