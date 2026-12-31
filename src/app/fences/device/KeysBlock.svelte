<script lang="ts">
  // A ```keys block (decision 221): the keys or pads of the part of a device that is played, chosen with the graph beside
  // it, and what stands in the way until they play (decision 130).
  import { playableOf } from '../../contrib/index';
  import type { DeviceFenceProps } from '../../contrib/types';
  import PlayPanel from '../../PlayPanel.svelte';

  let { page }: DeviceFenceProps = $props();
</script>

{#if playableOf(page)}<PlayPanel {page} />{:else}<p class="soft">{page.title} plays no notes.</p>{/if}

<style>
  p {
    margin: 0;
  }
</style>
