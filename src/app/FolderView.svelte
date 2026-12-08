<script lang="ts">
  // A folder's page (decision 108): the Folders view at a folder's path, its head saying what it holds and its body
  // every block providers declare for a folder (the folders in it, its pages on an atlas or in a table, …), as a page's
  // body is its blocks (decision 037). The view with no path is the library's top.
  import ViewHead from './ViewHead.svelte';
  import Blocks from './Blocks.svelte';
  import KindTag from './KindTag.svelte';
  import { here } from './here.svelte';
  import { lengthOf, seconds } from './kinds';
  import { route } from './route.svelte';

  const folder = $derived(here.folder);
  const kinds = $derived([...new Set(folder?.below.map((p) => p.kind) ?? [])]);
  const total = $derived(folder?.below.reduce((s, p) => s + (lengthOf(p) ?? 0), 0) ?? 0);
</script>

{#if !folder}
  <ViewHead title={route.page ?? 'Folders'} />
  <p class="soft">No page is kept in {route.page}/.</p>
{:else}
  <ViewHead title={folder.path ? `${folder.name}/` : 'The library’s folders'} about={folder.path ? `${folder.path}/ in the library` : 'Where the library keeps its pages'}>
    {#each kinds as k (k)}<KindTag kind={k} />{/each}
    <span class="num">{folder.below.length}</span> page{folder.below.length === 1 ? '' : 's'}
    {#if folder.folders.length}<span class="sep">·</span><span class="num">{folder.folders.length}</span> folder{folder.folders.length === 1 ? '' : 's'}{/if}
    {#if total}<span class="sep">·</span><span class="num">{seconds(total)}</span>{/if}
  </ViewHead>
  <Blocks subject={{ type: 'folder', folder }} />
{/if}

<style>
  .sep {
    color: var(--line-strong);
  }
</style>
