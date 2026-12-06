<script lang="ts">
  // A remote repository's crate or bundle (decision 040): its pages as a table, read-only, as the adapter made it.
  import { slotted, type BundlePage, type CratePage, type LibraryPage } from '../../core';
  import { columnsFor } from '../contrib';
  import PageTable from '../PageTable.svelte';
  import { remotes } from '../remotes.svelte';

  let { page }: { page: CratePage | BundlePage } = $props();
  const pages = $derived((page.kind === 'crate' ? page.members : slotted(page.slots)).map((n) => remotes.get(n)).filter((p): p is LibraryPage => !!p));
  const kinds = $derived([...new Set(pages.map((p) => p.kind))]);
</script>

<p class="soft">
  <span class="num">{pages.length}</span> page{pages.length === 1 ? '' : 's'}, made by its repository's adapter from its folders: read-only, nothing here to write back to.
</p>
<PageTable {pages} columns={columnsFor(kinds)} tickable={false} />
