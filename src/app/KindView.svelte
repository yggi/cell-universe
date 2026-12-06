<script lang="ts">
  // A kind's pages (decisions 017 and 035): the query `<kind>`, its table with the columns that kind's providers declare.
  import ViewHead from './ViewHead.svelte';
  import { runQuery, type LibraryPage, type Query } from '../core';
  import { KIND_PLURAL, lengthOf, seconds, type PageKind } from './kinds';
  import KindTag from './KindTag.svelte';
  import { ABOUT } from './route.svelte';
  import { session } from './session.svelte';
  import { columnsFor, FIELDS } from './contrib';
  import PageTable from './PageTable.svelte';
  import SuggestAll from './SuggestAll.svelte';
  import { measurable, suggester } from './suggest.svelte';

  let { kinds }: { kinds: readonly PageKind[] } = $props();

  const query = $derived<Query>({ kinds, where: [], order: [] });
  const pages = $derived(runQuery(session.library?.pages.values() ?? [], query, FIELDS));
  const columns = $derived(columnsFor(kinds));
  let ticked = $state<string[]>([]);
  let shown = $state<LibraryPage[]>([]);
  // the batch pass takes the ticked recordings, or every one the filter shows
  const toSuggest = $derived((ticked.length ? ticked.map((n) => session.library?.pages.get(n)).filter((p): p is LibraryPage => !!p) : shown).filter(measurable));
  const total = $derived(pages.reduce((s, p) => s + (lengthOf(p) ?? 0), 0));
</script>

<ViewHead title={kinds.length === 1 ? KIND_PLURAL[kinds[0]!] : 'Data & notes'} about={kinds.map((k) => ABOUT[k] ?? '').join(' ')}>
  {#each kinds as k (k)}<KindTag kind={k} />{/each}
  <span class="num">{pages.length}</span> page{pages.length === 1 ? '' : 's'}{#if total}<span class="sep">·</span><span class="num">{seconds(total)}</span>{/if}
</ViewHead>

{#if !pages.length}
  <p class="soft">Nothing here yet: import, or tell a page it is one.</p>
{:else}
  <PageTable {pages} {columns} bind:ticked bind:shown>
    {#if suggester.open && kinds.includes('recording') && toSuggest.length}
      <SuggestAll pages={toSuggest} onclose={() => (suggester.open = false)} />
    {/if}
  </PageTable>
{/if}

<style>
  .sep {
    color: var(--line-strong);
  }
</style>
