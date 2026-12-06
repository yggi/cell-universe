<script lang="ts">
  import { hrefOf } from '../route.svelte';
  // A snapshot's body (decision 013): what its device held when it was read, the facts it said and its slots.
  import type { BundlePage } from '../../core';
  import { session } from '../session.svelte';
  import Placements from './Placements.svelte';
  import Readout from './Readout.svelte';

  let { page }: { page: BundlePage & { readonly device: string; readonly taken: string } } = $props();
  const facts = $derived(
    page.meta.facts && typeof page.meta.facts === 'object' ? Object.entries(page.meta.facts).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)] as const) : [],
  );
</script>

<p>
  What <a href={hrefOf('devices', page.device)}>{session.library?.pages.get(page.device)?.title ?? page.device}</a> held at
  <span class="num">{page.taken.slice(0, 16).replace('T', ' ')}</span>.
</p>
<Readout {facts} />
<Placements placements={page.placements} />

<style>
  p {
    margin: 0;
  }
</style>
