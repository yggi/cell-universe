<script lang="ts">
  // Where a device's parts are (decisions 091 and 130): its own page and each of its parts, as tabs that are links, the one open marked; under
  // its head on each, so the parts are a tap away where the tree is a drawer away.
  import type { LibraryPage } from '../../core';
  import { PART_LABELS, partsHere } from '../contrib';
  import { pageHref, partHref, route } from '../route.svelte';

  let { page }: { page: LibraryPage } = $props();
  const sides = $derived(partsHere({ type: 'page', page }));
  const at = $derived(route.part?.split('/')[0] ?? null);
</script>

{#if sides.length}
  <nav class="sides" aria-label="Its parts">
    <a href={pageHref(page)} aria-current={at === null ? 'page' : undefined}>Overview</a>
    {#each sides as s (s)}<a href={partHref(page, s)} aria-current={at === s ? 'page' : undefined}>{PART_LABELS[s]}</a>{/each}
  </nav>
{/if}

<style>
  /* its parts as tabs (decision 130), links each, as TabList draws a tab */
  .sides {
    display: flex;
    gap: 0.2rem;
    flex-wrap: wrap;
    border-bottom: 1px solid var(--line);
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 34px;
    padding: 0 0.75rem;
    color: var(--soft);
    text-decoration: none;
    font-size: 0.88rem;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
  }
  a:hover {
    color: var(--text);
  }
  a[aria-current='page'] {
    color: var(--text);
    border-bottom-color: var(--accent);
  }
</style>
