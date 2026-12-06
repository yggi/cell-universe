<script lang="ts">
  // A remote repository's crate or bundle (decision 040): its pages as a table, read-only, as the adapter made it or the
  // repository keeps it.
  import { slotted, type BundlePage, type CratePage, type LibraryPage } from '../../core';
  import { columnsFor } from '../contrib';
  import PageTable from '../PageTable.svelte';
  import { remotes } from '../remotes.svelte';

  let { page }: { page: CratePage | BundlePage } = $props();
  // a link in a space names its page from the space's root (decision 058); one the adapter made names it in full
  const root = $derived(remotes.rootOf(page.name));
  const pages = $derived(
    (page.kind === 'crate' ? page.members : slotted(page.slots))
      .map((n) => remotes.get(n) ?? (root ? remotes.get(`${root}/${n}`) : undefined))
      .filter((p): p is LibraryPage => !!p),
  );
  const made = $derived(remotes.made(page.name));
  const kinds = $derived([...new Set(pages.map((p) => p.kind))]);
</script>

<p class="soft">
  <span class="num">{pages.length}</span> page{pages.length === 1 ? '' : 's'}{#if made}, made by its repository's adapter from its folders: read-only, nothing here to write back
    to.{:else}, kept in its repository and read-only here.{/if}
</p>
<PageTable {pages} columns={columnsFor(kinds)} tickable={false} />
