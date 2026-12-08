<script lang="ts">
  // A kind's pages (decisions 017, 035, 043 and 044): the query its page `views/<view>.md` holds, by default
  // `<kind>s where listed group by folder`, its table with the columns that kind's providers declare; the pages a
  // repository holds for reference shown when asked, the query run with every page taken as listed.
  import ViewHead from './ViewHead.svelte';
  import { answers, runQuery, type LibraryPage } from '../core';
  import { KIND, lengthOf, seconds, type PageKind } from './kinds';
  import { everyPage, listed } from './remotes.svelte';
  import KindTag from './KindTag.svelte';
  import { VIEWS } from './route.svelte';
  import { editView, queryOf } from './views.svelte';
  import { session } from './session.svelte';
  import { columnsFor, FIELDS } from './contrib';
  import PageTable from './PageTable.svelte';
  import SuggestAll from './SuggestAll.svelte';
  import { measurable, suggester } from './suggest.svelte';
  import { selection } from './selection.svelte';
  import AtlasLens from './AtlasLens.svelte';
  import { keepText, keptText } from './kept';

  let { kinds, view }: { kinds: readonly PageKind[]; view: string } = $props();

  /** Whether the pages for reference are shown too: the view's query with every page taken as listed. */
  let every = $state(false);
  const EVERY = { ...FIELDS, listed: () => true };
  const ran = $derived((void session.library, queryOf(view)));
  const query = $derived(ran.query);
  const known = $derived.by(() => {
    void session.library;
    return everyPage();
  });
  const pages = $derived(runQuery(known, query, every ? EVERY : FIELDS));
  // counted, not sorted: what the view would add with `every`, where its query asks `listed` at all
  const asksListed = $derived(/\blisted\b/.test(ran.text));
  const reference = $derived(every || !asksListed ? 0 : known.filter((p) => !listed(p) && answers(p, query, EVERY)).length);
  const columns = $derived(columnsFor(kinds));
  let shown = $state<LibraryPage[]>([]);
  // recordings are shown on their atlas first (decision 103), or as their table; the choice kept in this browser per view
  const atlasable = $derived(kinds.includes('recording'));
  let lens = $state<'atlas' | 'table'>('atlas');
  $effect(() => {
    lens = keptText(`lens.${view}`) === 'table' ? 'table' : 'atlas';
  });
  const setLens = (l: 'atlas' | 'table') => ((lens = l), keepText(`lens.${view}`, l));
  // the batch pass takes the ticked recordings, or every one the filter shows
  const toSuggest = $derived((selection.pages.length ? selection.pages : atlasable && lens === 'atlas' ? pages : shown).filter(measurable));
  const total = $derived(pages.reduce((s, p) => s + (lengthOf(p) ?? 0), 0));
</script>

<ViewHead title={VIEWS.find((v) => v.id === view)?.label ?? ''} about={kinds.map((k) => KIND[k].about ?? '').join(' ')}>
  {#each kinds as k (k)}<KindTag kind={k} />{/each}
  <span class="num">{pages.length}</span> page{pages.length === 1 ? '' : 's'}{#if total}<span class="sep">·</span><span class="num">{seconds(total)}</span>{/if}
</ViewHead>

<p class="query soft">
  <button class="ghost text" title={ran.own ? 'This view’s page: change its query there' : 'This view’s default: made a page of yours to change'} onclick={() => editView(view)}>
    <code>{ran.text}</code>
  </button>
  {#if atlasable}
    <span class="seg" role="group" aria-label="Shown as">
      <button aria-pressed={lens === 'atlas'} onclick={() => setLens('atlas')}>Atlas</button>
      <button aria-pressed={lens === 'table'} onclick={() => setLens('table')}>Table</button>
    </span>
  {/if}
  {#if reference || every}
    <button class="ghost" aria-pressed={every} onclick={() => (every = !every)}>
      {every ? 'Only what is listed' : `And ${reference} for reference`}
    </button>
  {/if}
</p>
{#if ran.problem}<p class="warn">{ran.problem}; showing the default.</p>{/if}
{#if !pages.length}
  <p class="soft">
    {reference
      ? 'Nothing of yours yet: what a repository holds is for reference until you make it yours or put it in a crate.'
      : 'Nothing here yet: import, or tell a page it is one.'}
  </p>
{:else if atlasable && lens === 'atlas'}
  {#if suggester.open && toSuggest.length}<SuggestAll pages={toSuggest} onclose={() => (suggester.open = false)} />{/if}
  <AtlasLens {pages} keep="kind.{view}" />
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
  .warn {
    color: var(--warn);
    font-size: var(--fs-xs);
  }
  .query button.text {
    padding: 0;
    min-height: 0;
    border: 0;
    background: none;
  }
  .query code {
    font-family: var(--mono);
    color: var(--faint);
  }
</style>
