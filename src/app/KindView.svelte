<script lang="ts">
  // A kind's pages (decisions 017, 035 and 043): the query `<kind>s where listed group by folder`, its table with the
  // columns that kind's providers declare; the pages a repository holds for reference shown when asked.
  import ViewHead from './ViewHead.svelte';
  import { parseQuery, runQuery, type LibraryPage, type Query } from '../core';
  import { KIND_PLURAL, kindQuery, lengthOf, seconds, type PageKind } from './kinds';
  import { everyPage, listed } from './remotes.svelte';
  import KindTag from './KindTag.svelte';
  import { ABOUT } from './route.svelte';
  import { session } from './session.svelte';
  import { columnsFor, FIELDS } from './contrib';
  import PageTable from './PageTable.svelte';
  import SuggestAll from './SuggestAll.svelte';
  import { measurable, suggester } from './suggest.svelte';
  import { selection } from './selection.svelte';

  let { kinds }: { kinds: readonly PageKind[] } = $props();

  /** Whether the pages for reference are shown too. */
  let every = $state(false);
  const text = $derived(kindQuery(kinds, every));
  const query = $derived(parseQuery(text) as Query);
  const known = $derived.by(() => {
    void session.library;
    return everyPage();
  });
  const pages = $derived(runQuery(known, query, FIELDS));
  // counted, not sorted: what the view would add with `every`
  const reference = $derived(every ? 0 : known.filter((p) => kinds.includes(p.kind as PageKind) && !listed(p)).length);
  const columns = $derived(columnsFor(kinds));
  let shown = $state<LibraryPage[]>([]);
  // the batch pass takes the ticked recordings, or every one the filter shows
  const toSuggest = $derived((selection.pages.length ? selection.pages : shown).filter(measurable));
  const total = $derived(pages.reduce((s, p) => s + (lengthOf(p) ?? 0), 0));
</script>

<ViewHead title={kinds.length === 1 ? KIND_PLURAL[kinds[0]!] : 'Data & notes'} about={kinds.map((k) => ABOUT[k] ?? '').join(' ')}>
  {#each kinds as k (k)}<KindTag kind={k} />{/each}
  <span class="num">{pages.length}</span> page{pages.length === 1 ? '' : 's'}{#if total}<span class="sep">·</span><span class="num">{seconds(total)}</span>{/if}
</ViewHead>

{#if reference || every}
  <p class="query soft">
    <code>{text}</code>
    <button class="ghost" aria-pressed={every} onclick={() => (every = !every)}>
      {every ? 'Only what is listed' : `And ${reference} for reference`}
    </button>
  </p>
{/if}
{#if !pages.length}
  <p class="soft">
    {reference
      ? 'Nothing of yours yet: what a repository holds is for reference until you make it yours or put it in a crate.'
      : 'Nothing here yet: import, or tell a page it is one.'}
  </p>
{:else}
  <PageTable {pages} {columns} group={query.group} bind:shown>
    {#if suggester.open && kinds.includes('recording') && toSuggest.length}
      <SuggestAll pages={toSuggest} onclose={() => (suggester.open = false)} />
    {/if}
  </PageTable>
{/if}

<style>
  .sep {
    color: var(--line-strong);
  }
  .query {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    margin: 0.75rem 0 0;
    font-size: var(--fs-xs);
  }
  .query code {
    font-family: var(--mono);
    color: var(--faint);
  }
</style>
