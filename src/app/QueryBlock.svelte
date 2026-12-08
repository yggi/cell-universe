<script lang="ts">
  // A ```query block of a page's body, live (decision 035): the pages it reads as a table, as SilverBullet shows its own,
  // or its recordings on an atlas (decision 101).
  import { parseQuery, runQuery } from '../core';
  import { columnsFor, FIELDS } from './contrib';
  import PageTable from './PageTable.svelte';
  import AtlasLens from './AtlasLens.svelte';
  import { session } from './session.svelte';
  import { everyPage } from './remotes.svelte';

  let {
    text,
    onchange,
    lens = 'table',
    arrange = 'sound',
  }: { text: string; onchange?: () => void; lens?: 'table' | 'atlas'; /** The atlas's arrangement (`ARRANGEMENTS`' ids). */ arrange?: string } = $props();
  const q = $derived(parseQuery(text));
  // a query reads every page known, the library's and its repositories' (decisions 040 and 043)
  const pages = $derived('problem' in q ? [] : runQuery((void session.library, everyPage()), q, FIELDS));
</script>

<figure>
  <figcaption>
    <code>{text}</code>{#if !('problem' in q)}<span class="num">{pages.length}</span>{/if}
    {#if onchange}<button class="ghost" onclick={onchange}>Change…</button>{/if}
  </figcaption>
  {#if 'problem' in q}
    <p class="problem">{q.problem}</p>
  {:else if !pages.length}
    <p class="soft">No page answers it.</p>
  {:else if lens === 'atlas'}
    <AtlasLens {pages} label={text} tickable={false} {arrange} />
  {:else}
    <PageTable {pages} columns={columnsFor(q.kinds.length ? q.kinds : [...new Set(pages.map((p) => p.kind))], q.select)} filterable={false} tickable={false} group={q.group} />
  {/if}
</figure>

<style>
  figure {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  figcaption {
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    font-size: 0.75rem;
    color: var(--faint);
  }
  code {
    font: 0.75rem var(--mono);
    color: var(--soft);
    white-space: pre-wrap;
  }
  .problem {
    margin: 0;
    color: var(--warn);
    font-size: 0.85rem;
  }
  .soft {
    margin: 0;
  }
</style>
