<script lang="ts">
  // A sampler's Edit › Voices › Samples (decisions 147 and 215): what it holds as last read, its slots and where its samples come from,
  // folded in here from On it; with nothing read yet, how to read it or fill it.
  import type { DevicePage } from '../../core';
  import Blocks from '../Blocks.svelte';
  import { blocksHere } from '../contrib';
  import { hrefOf, tierHref } from '../route.svelte';
  import { SAMPLE_BLOCKS } from './tiers';

  let { page }: { page: DevicePage } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const any = $derived(blocksHere(subject).some((b) => SAMPLE_BLOCKS.includes(b.id)));
</script>

<div class="samples">
  {#if any}
    <Blocks {subject} ids={SAMPLE_BLOCKS} panels />
  {:else}
    <p class="soft">
      Nothing read from it yet: <a href={tierHref(page, 'manage')}>Read it</a>, or <a href={hrefOf('compose')}>compose a pack</a> for it.
    </p>
  {/if}
</div>

<style>
  .samples {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
  .soft {
    color: var(--soft);
  }
</style>
