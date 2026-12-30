<script lang="ts">
  // A graph in either of its two views (decision 207), with the choice between them over it and what else its place puts there.
  import { Segmented } from '@yggi/cell-ui/ui';
  import type { Snippet } from 'svelte';
  import type { Net } from '../../core/graph';
  import { drawn, type Drawn } from './drawn.svelte';
  import Grid from './Grid.svelte';
  import NetGraph from './NetGraph.svelte';
  import type { NetView } from './view';

  let { net, view, label, before, after }: { net: Net; view: NetView; label: string; before?: Snippet; after?: Snippet } = $props();
  const DRAWN = [
    { value: 'net', label: 'Net', title: 'Its nodes and every wire between them' },
    { value: 'grid', label: 'Grid', title: 'A line a part, read across' },
  ] as const;
</script>

<div class="over">
  {@render before?.()}
  <Segmented small label="How it is drawn" options={DRAWN} value={drawn.as} onchange={(v: Drawn) => (drawn.as = v)} />
  {@render after?.()}
</div>
{#if drawn.as === 'grid'}<Grid {net} {view} {label} />{:else}<NetGraph {net} {view} {label} />{/if}

<style>
  .over {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1.5rem;
    margin-bottom: 0.5rem;
  }
</style>
