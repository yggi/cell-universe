<script lang="ts">
  // The library by its tags (decision 023): every tag with how many pages carry it; one tag's pages, the tag renamed or
  // taken off them all. `#/tags` and `#/tags/<tag>`.
  import ViewHead from './ViewHead.svelte';
  import { runQuery, tagCounts } from '../core';
  import { columnsFor, FIELDS } from './contrib';
  import PageTable from './PageTable.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import { route, hrefOf } from './route.svelte';
  import { session } from './session.svelte';

  const all = $derived(session.pages);
  const counts = $derived(tagCounts(all));
  const tag = $derived(route.page);
  // one tag's pages are the query `page where tags = "<tag>"` (decision 035)
  const tagged = $derived(tag ? runQuery(all, { kinds: [], where: [[{ field: 'tags', op: '=', value: tag }]], order: [] }, FIELDS) : []);
  const untagged = $derived(all.filter((p) => !p.tags.length && p.kind !== 'device').length);
  const most = $derived(counts[0]?.[1] ?? 1);
  let filter = $state('');
  const shown = $derived(counts.filter(([t]) => t.includes(filter.trim().toLowerCase())));
  let sortBy = $state<'count' | 'name'>('count');
  const sorted = $derived(sortBy === 'name' ? [...shown].sort((a, b) => a[0].localeCompare(b[0])) : shown);
</script>

{#if tag}
  <ViewHead title="#{tag}">
    <span class="num">{tagged.length}</span> page{tagged.length === 1 ? '' : 's'}
  </ViewHead>
  {#if !tagged.length}
    <p class="soft">No page carries {tag}.</p>
  {:else}
    <PageTable pages={tagged} columns={columnsFor([])} />
  {/if}
{:else}
  <ViewHead title="Tags" about="Words you give pages, to find them across kinds and folders. Add them in a page's context; a tag here opens its pages.">
    <span class="num">{counts.length}</span> tag{counts.length === 1 ? '' : 's'} · <span class="num">{untagged}</span> pages untagged
  </ViewHead>
  <div class="bar cell-ui-row">
    <input type="search" placeholder="Filter {counts.length}" bind:value={filter} aria-label="Filter tags" />
    <Segmented
      label="Order"
      bind:value={sortBy}
      options={[
        { value: 'count', label: 'Most used' },
        { value: 'name', label: 'A–Z' },
      ]}
    />
  </div>
  {#if !counts.length}
    <p class="soft">No page has a tag yet.</p>
  {:else}
    <ul class="cell-ui-row">
      {#each sorted as [t, n] (t)}
        <li><a class="cell-ui-chip big" href={hrefOf('tags', t)} style:--w={0.25 + (0.75 * n) / most}>{t}<span class="num">{n}</span></a></li>
      {/each}
    </ul>
  {/if}
{/if}

<style>
  .bar {
    margin: 1.25rem 0 0.75rem;
  }
  .bar input {
    flex: 0 1 18rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .big {
    font-size: 0.875rem;
    padding: 0.3rem 0.6rem;
    text-decoration: none;
    background: color-mix(in srgb, var(--accent) calc(var(--w) * 22%), transparent);
    color: var(--text);
  }
  .big:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .big .num {
    color: var(--faint);
    font-size: 0.72rem;
  }
</style>
