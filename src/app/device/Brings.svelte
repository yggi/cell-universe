<script lang="ts">
  // What an engine or a driver brings to a library (#272), as one Fold: its name, how many of its pages the library has,
  // and Add for those it lacks, all at once with one Undo; open, each page, opened where it is here or added alone.
  import type { BroughtPage } from '../../core';
  import { hrefOf, viewOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import { bring, bringAll } from '../templates.svelte';
  import Fold from '../../ui/Fold.svelte';

  let { title, sub, pages }: { title: string; sub?: string; pages: readonly BroughtPage[] } = $props();
  const here = $derived((void session.library, pages.filter((p) => session.library?.pages.has(p.name))));
  const lacks = $derived(pages.length - here.length);
</script>

<Fold {title} {sub} label={`What ${title} brings`}>
  {#snippet facts()}<span class="soft"><span class="num">{here.length}</span> of <span class="num">{pages.length}</span> pages in the library</span>{/snippet}
  {#snippet action()}
    <button type="button" disabled={!lacks || !!session.busy} onclick={() => bringAll(pages, title)}>{lacks ? `Add ${lacks}` : 'All here'}</button>
  {/snippet}
  <ul class="pages">
    {#each pages as p (p.name)}
      {@const kept = session.library?.pages.get(p.name)}
      <li>
        {#if kept}<a href={hrefOf(viewOf(kept.kind), p.name)}>{kept.title}</a>
        {:else}<span>{p.title}</span><button type="button" class="small" disabled={!!session.busy} onclick={() => bring(p)}>Add</button>{/if}
        <span class="soft about">{p.about}</span>
      </li>
    {/each}
  </ul>
</Fold>

<style>
  .pages {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.35rem;
  }
  li {
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    min-width: 0;
  }
  .about {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .soft {
    color: var(--soft);
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
