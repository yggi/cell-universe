<script lang="ts">
  // A graph in one of its views (decision 207), with the choice between them over it and what else its place puts there; as
  // a rack only where its place opens every face at once.
  import { Segmented } from '@yggi/cell-ui/ui';
  import type { Snippet } from 'svelte';
  import type { Net } from '../../core/graph';
  import { drawn, type Drawn } from './drawn.svelte';
  import Grid from './Grid.svelte';
  import NetGraph from './NetGraph.svelte';
  import RackGraph from './RackGraph.svelte';
  import type { NetView, RackView } from './view';

  let {
    net,
    view,
    rack,
    label,
    before,
    after,
    how = drawn.as,
    onhow = (v) => (drawn.as = v),
  }: {
    net: Net;
    view: NetView;
    rack?: RackView | undefined;
    label: string;
    before?: Snippet;
    after?: Snippet;
    /** How it is drawn and what a choice does, where that is not every graph's one choice. */
    how?: Drawn;
    onhow?: (v: Drawn) => void;
  } = $props();
  const DRAWN = [
    { value: 'net', label: 'Net', title: 'Its nodes and every wire between them' },
    { value: 'grid', label: 'Grid', title: 'A line a part, read across' },
  ] as const;
  const RACK = { value: 'rack', label: 'Rack', title: 'A column a part, read down, everything set where it stands' } as const;
  const as = $derived(how === 'rack' && !rack ? 'grid' : how);
</script>

<div class="over">
  {@render before?.()}
  <Segmented small label="How it is drawn" options={rack ? [...DRAWN, RACK] : DRAWN} value={as} onchange={onhow} />
  {@render after?.()}
</div>
{#if as === 'rack' && rack}<RackGraph {net} {view} {rack} {label} />{:else if as === 'grid'}<Grid {net} {view} {label} />{:else}<NetGraph {net} {view} {label} />{/if}

<style>
  .over {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1.5rem;
    margin-bottom: 0.5rem;
  }
</style>
