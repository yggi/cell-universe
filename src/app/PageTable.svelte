<script lang="ts">
  // Pages as a table (decisions 017 and 035): rows a query gave, the columns providers declare, sorted by any, filtered,
  // ticked with shift for ranges, a recording heard from its row, a row carried by dragging. Every list of pages is one.
  import type { Snippet } from 'svelte';
  import { isItem, isWav, normalTag, runQuery, type LibraryPage } from '../core';
  import { sourceOf } from '../web/renditions';
  import { play } from './audio';
  import { FIELDS, type Column } from './contrib';
  import { route, viewOf } from './route.svelte';
  import { removeAll, tagAll } from './pages.svelte';
  import { askBundle, askCrate } from './organize.svelte';
  import { dialogs } from './dialogs.svelte';
  import { session } from './session.svelte';
  import Waveicon from './Waveicon.svelte';
  import KindTag from './KindTag.svelte';
  import { carry } from './dnd';

  let {
    pages,
    columns: declared,
    filterable = true,
    tickable = true,
    ticked = $bindable([]),
    shown = $bindable([]),
    children,
  }: {
    pages: readonly LibraryPage[];
    columns: readonly Column[];
    filterable?: boolean;
    tickable?: boolean;
    ticked?: string[];
    shown?: LibraryPage[];
    children?: Snippet;
  } = $props();

  // a column no page shown has a value for says nothing
  const full = (v: unknown) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length);
  const columns = $derived(declared.filter((c) => pages.some((p) => full(c.value(p)))));
  let sort = $state<{ id: string; down: boolean } | null>(null);
  let filter = $state('');
  const rows = $derived.by(() => {
    const q = filter.trim().toLowerCase();
    const kept = pages.filter((p) => !q || `${p.title} ${p.name} ${p.tags.join(' ')}`.toLowerCase().includes(q));
    return sort ? runQuery(kept, { kinds: [], where: [], order: [{ field: sort.id, desc: sort.down }] }, FIELDS) : kept;
  });
  $effect(() => {
    shown = rows;
  });
  const by = (id: string) => (sort = { id, down: sort?.id === id ? !sort.down : false });
  const arrow = (id: string) => (sort?.id === id ? (sort.down ? ' ↓' : ' ↑') : '');
  const hearable = $derived(pages.some((p) => p.kind === 'recording'));
  const audible = (p: LibraryPage) => isItem(p) && p.kind === 'recording' && isWav(p);
  const audition = async (p: LibraryPage) => {
    if (isItem(p) && session.store) play(await sourceOf(session.store, p));
  };
  const cell = (c: Column, p: LibraryPage) => {
    if (c.show) return c.show(p);
    const v = c.value(p);
    return Array.isArray(v) ? v.join(', ') : (v ?? '');
  };
  // ticked rows, for what is done to many at once
  let lastTick = -1;
  const tickedPages = $derived(ticked.map((n) => session.library?.pages.get(n)).filter((p): p is LibraryPage => !!p));
  function tick(p: LibraryPage, i: number, e: MouseEvent): void {
    e.stopPropagation();
    const on = !ticked.includes(p.name);
    const names = e.shiftKey && lastTick >= 0 ? rows.slice(Math.min(lastTick, i), Math.max(lastTick, i) + 1).map((r) => r.name) : [p.name];
    ticked = on ? [...new Set([...ticked, ...names])] : ticked.filter((n) => !names.includes(n));
    lastTick = i;
  }
  const allTicked = $derived(rows.length > 0 && rows.every((r) => ticked.includes(r.name)));
  const tickAll = () => (ticked = allTicked ? [] : rows.map((r) => r.name));
  async function tagTicked(): Promise<void> {
    const t = await dialogs.text({
      title: `Tag ${ticked.length} page${ticked.length === 1 ? '' : 's'}`,
      label: 'Tag',
      check: (x) => (normalTag(x) ? null : 'A tag needs a letter or a digit.'),
      shows: normalTag,
      confirm: 'Tag',
    });
    if (t) await tagAll(tickedPages, normalTag(t), true);
  }
</script>

{#if filterable}
  <div class="bar">
    <input type="search" placeholder="Filter {pages.length}" bind:value={filter} aria-label="Filter" />
  </div>
{/if}

{@render children?.()}

{#if ticked.length}
  <div class="bulk" role="toolbar" aria-label="Ticked">
    <span><span class="num">{ticked.length}</span> ticked</span>
    <button onclick={() => askCrate(ticked)} disabled={session.busy}>Put in a crate…</button>
    <button onclick={() => askBundle(ticked)} disabled={session.busy}>Put in a bundle…</button>
    <button onclick={tagTicked} disabled={session.busy}>Tag…</button>
    <button class="danger" onclick={() => removeAll(tickedPages).then((ok) => ok && (ticked = []))} disabled={session.busy}>Delete…</button>
    <button class="ghost" onclick={() => (ticked = [])}>Clear</button>
  </div>
{/if}

<div class="table">
  <table>
    <thead>
      <tr>
        {#if tickable}<th class="tick"><input type="checkbox" checked={allTicked} onchange={tickAll} aria-label="Tick every row shown" /></th>{/if}
        {#if hearable}<th class="play"></th>{/if}
        <th><button class="ghost" onclick={() => by('title')}>Title{arrow('title')}</button></th>
        {#each columns as c (c.id)}<th class:r={c.num}><button class="ghost" onclick={() => by(c.id)}>{c.label}{arrow(c.id)}</button></th>{/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as p, i (p.name)}
        <tr class:ticked={ticked.includes(p.name)} draggable="true" ondragstart={(e) => carry(e, { page: p.name })} onclick={() => route.go(viewOf(p.kind), p.name)}>
          {#if tickable}<td class="tick"><input type="checkbox" checked={ticked.includes(p.name)} onclick={(e) => tick(p, i, e)} aria-label="Tick {p.title}" /></td>{/if}
          {#if hearable}
            <td class="play">
              {#if audible(p)}<button
                  class="ghost"
                  aria-label="Play {p.title}"
                  onclick={(e) => {
                    e.stopPropagation();
                    audition(p);
                  }}
                >
                  ▶
                </button>{/if}
            </td>
          {/if}
          <td class="title"><span class="tcell"><Waveicon page={p} /><a href="#/{viewOf(p.kind)}/{p.name}" onclick={(e) => e.stopPropagation()}>{p.title}</a></span></td>
          {#each columns as c (c.id)}
            {#if c.as === 'kind'}
              <td><KindTag page={p} /></td>
            {:else if c.as === 'tags'}
              <td class="dim">
                {#each [c.value(p) ?? []].flat() as t (t)}<a class="tag" href="#/tags/{encodeURIComponent(String(t))}" onclick={(e) => e.stopPropagation()}>{t}</a>{/each}
              </td>
            {:else}
              <td class:r={c.num} class:num={c.num} class:dim={c.id === 'folder'}>{cell(c, p)}</td>
            {/if}
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .bulk {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex-wrap: wrap;
    padding: 0.4rem 0.6rem;
    margin: 0 0 0.6rem;
    background: var(--accent-soft);
    border: 1px solid var(--accent);
    font-size: 0.85rem;
  }
  .bulk > span {
    margin-right: 0.5rem;
  }
  .danger:hover:not(:disabled) {
    color: var(--warn);
    border-color: var(--warn);
  }
  th.tick,
  td.tick {
    width: 2rem;
    padding: 0 0 0 0.75rem;
  }
  tr.ticked td {
    background: var(--accent-soft);
  }
  .tcell {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .tag {
    display: inline-block;
    margin-right: 0.25rem;
    padding: 0 0.35rem;
    border: 1px solid var(--line);
    border-radius: 2px;
    font-size: 0.72rem;
    color: var(--soft);
    text-decoration: none;
  }
  .tag:hover {
    color: var(--accent);
    border-color: var(--accent);
  }
  .bar {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    margin: 1.25rem 0 0.75rem;
  }
  .bar input {
    flex: 0 1 18rem;
  }
  .table {
    overflow-x: auto;
    border: 1px solid var(--line);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.875rem;
  }
  th {
    position: sticky;
    top: 0;
    background: var(--panel);
    text-align: left;
    border-bottom: 1px solid var(--line-strong);
    padding: 0;
    white-space: nowrap;
  }
  th button {
    width: 100%;
    justify-content: flex-start;
    text-align: inherit;
    font: 700 0.68rem var(--sans);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--faint);
    min-height: 34px;
    padding: 0 0.75rem;
  }
  th.r button {
    text-align: right;
  }
  td {
    padding: 0 0.75rem;
    height: 36px;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
    max-width: 22rem;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  tbody tr {
    cursor: pointer;
  }
  tbody tr:hover {
    background: var(--hover);
  }
  .r {
    text-align: right;
  }
  .dim {
    color: var(--soft);
  }
  .title a {
    color: var(--text);
    text-decoration: none;
    font-weight: 600;
  }
  .title a:hover {
    color: var(--accent);
  }
  .play {
    width: 2.5rem;
    padding: 0 0 0 0.25rem;
  }
  .play button {
    min-height: 30px;
    padding: 0 0.6rem;
    color: var(--accent);
  }
  @media (pointer: coarse) {
    td {
      height: 44px;
    }
    .play button {
      min-height: 44px;
    }
  }
</style>
