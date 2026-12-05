<script lang="ts">
  // A kind's pages: the tree on one side, the page open on the other; on a phone, one then the other.
  import type { LibraryPage } from '../core';
  import Detail from './Detail.svelte';
  import PageList from './PageList.svelte';
  import { route } from './route.svelte';
  import { session } from './session.svelte';

  let { kinds, intro = '', empty = 'Nothing here yet.' }: { kinds: readonly LibraryPage['kind'][]; intro?: string; empty?: string } = $props();

  const pages = $derived(session.library ? [...session.library.pages.values()].filter((p) => kinds.includes(p.kind)) : []);
  const open = $derived(route.page ? (session.library?.pages.get(route.page) ?? null) : null);
</script>

<div class="browser" class:has-open={open}>
  <div class="side">
    {#if intro}<p class="soft">{intro}</p>{/if}
    <PageList {pages} {empty} selected={open?.name ?? null} onpick={(p) => route.go(route.view, p.name)} />
  </div>
  <div class="main">
    {#if open}
      <button class="back" onclick={() => route.go(route.view)}>← All</button>
      {#key open.name}<Detail page={open} />{/key}
    {:else}
      <p class="soft">Pick a page to see it.</p>
    {/if}
  </div>
</div>

<style>
  .browser {
    display: grid;
    grid-template-columns: minmax(16rem, 2fr) minmax(0, 3fr);
    gap: var(--gap);
    align-items: start;
  }
  .side {
    position: sticky;
    top: 0;
    max-height: calc(100vh - 8rem);
    overflow: auto;
  }
  .back {
    display: none;
  }
  .soft {
    color: var(--soft);
  }
  @media (max-width: 720px) {
    .browser {
      grid-template-columns: minmax(0, 1fr);
    }
    .side {
      position: static;
      max-height: none;
    }
    .has-open .side {
      display: none;
    }
    .browser:not(.has-open) .main {
      display: none;
    }
    .back {
      display: inline-block;
      margin-bottom: 0.5rem;
    }
  }
</style>
