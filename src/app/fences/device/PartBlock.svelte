<script lang="ts">
  // A ```block block (decision 221): one thing done with a device, by its id (`of: firmware`), as its own page draws it
  // where that is no text of blocks itself.
  import Blocks from '../../Blocks.svelte';
  import { blocksHere } from '../../contrib';
  import type { DeviceFenceProps } from '../../contrib/types';

  let { page, says, alone }: DeviceFenceProps = $props();
  const subject = $derived({ type: 'page' as const, page });
  const found = $derived(blocksHere(subject).find((b) => b.id === says.of && !b.laid));
</script>

{#if found}{#key found.id}<Blocks {subject} only={found.id} panels={alone} />{/key}
{:else}<p class="soft">{page.title} has no block {says.of ?? 'of no name'} now.</p>{/if}

<style>
  p {
    margin: 0;
  }
</style>
