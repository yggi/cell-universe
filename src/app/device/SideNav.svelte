<script lang="ts">
  // Where a device's parts are (decision 090): its own page and each of its sides, as links, the one open marked; under
  // its head on each, so the parts are a tap away where the tree is a drawer away.
  import type { LibraryPage } from '../../core';
  import { sidesHere, type Side } from '../contrib';
  import { pageHref, partHref, route } from '../route.svelte';

  let { page }: { page: LibraryPage } = $props();
  const LABEL: Readonly<Record<Side, string>> = { on: 'On it', for: 'For it', do: 'Do' };
  const sides = $derived(sidesHere({ type: 'page', page }));
  const at = $derived(route.part?.split('/')[0] ?? null);
</script>

{#if sides.length}
  <nav class="sides" aria-label="Its parts">
    <a href={pageHref(page)} aria-current={at === null ? 'page' : undefined}>Overview</a>
    {#each sides as s (s)}<a href={partHref(page, s)} aria-current={at === s ? 'page' : undefined}>{LABEL[s]}</a>{/each}
  </nav>
{/if}

<style>
  .sides {
    display: flex;
    gap: 0.3rem;
    flex-wrap: wrap;
    border-bottom: 1px solid var(--line);
    padding-bottom: 0.4rem;
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    padding: 0 0.75rem;
    border: 1px solid var(--line-strong);
    border-radius: 4px;
    color: var(--text);
    text-decoration: none;
    font-size: 0.85rem;
  }
  a[aria-current='page'] {
    border-color: var(--accent);
    color: var(--accent);
  }
</style>
