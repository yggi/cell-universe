<script lang="ts">
  // What the library keeps for a device (decision 034's `for`): recordings saved for it, its patches, its packs; each a
  // pill, heard from where it is listed. The other side of what is on it (the slots block).
  import { documentOf, type LibraryPage } from '../../core';
  import ItemPill from '../item/ItemPill.svelte';
  import { groupsOf } from '../relations.svelte';

  let { page, but = () => false, title = 'For it' }: { page: LibraryPage; /** Those shown elsewhere beside it. */ but?: (p: LibraryPage) => boolean; title?: string } = $props();
  const pages = $derived(
    [...(groupsOf(page).find((g) => g.key === 'for' && g.dir === 'in')?.pages ?? [])]
      .filter((p) => !documentOf(p) && !but(p))
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true })),
  );
</script>

{#if pages.length}
  <section>
    <h2 class="label">{title} <span class="num">{pages.length}</span></h2>
    <ul>
      {#each pages as p (p.name)}<li><ItemPill page={p} /></li>{/each}
    </ul>
  </section>
{/if}

<style>
  h2 {
    margin: 0 0 0.4rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  li {
    display: flex;
    align-items: center;
    min-height: 40px;
    border-bottom: 1px solid var(--line);
    padding: 0 0.25rem;
  }
</style>
