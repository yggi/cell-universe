<script lang="ts">
  // Where a row of a setup came from, where it is a base's and not the page's own (decision 168): the base's title, a
  // link to it, quiet beside the row's own words. A change to the row lands on this page as its own, over the base's.
  import type { FoldedKey, SetupPage } from '../../core';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';

  let { page, of, row }: { page: SetupPage; of: FoldedKey; row: string } = $props();
  const at = $derived(page.layers?.length ? setups.folded(page).from[of]?.get(row) : undefined);
  const base = $derived(at && at !== page.name ? session.library?.pages.get(at) : undefined);
</script>

{#if base}<a class="from" href={pageHref(base)} title="From {setups.from(page, of, row)}, a layer under this setup: a change here is this page's own">
    from {setups.from(page, of, row)}
  </a>{/if}

<style>
  .from {
    margin-left: 0.4rem;
    font-size: 0.75rem;
    color: var(--soft);
    white-space: nowrap;
  }
</style>
