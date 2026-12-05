<script lang="ts">
  // The pages of some kinds as a tree of their folders, searched by title, name and tag.
  import type { LibraryPage } from '../core';
  import Waveicon from './Waveicon.svelte';

  let {
    pages,
    selected = null,
    onpick,
    draggable = false,
    empty = 'Nothing here yet.',
  }: { pages: readonly LibraryPage[]; selected?: string | null; onpick: (page: LibraryPage) => void; draggable?: boolean; empty?: string } = $props();

  let query = $state('');
  let tag = $state<string | null>(null);

  const tags = $derived.by(() => {
    const count = new Map<string, number>();
    for (const p of pages) for (const t of p.tags) count.set(t, (count.get(t) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).slice(0, 12);
  });
  const shown = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return pages.filter((p) => (!tag || p.tags.includes(tag)) && (!q || `${p.title} ${p.name} ${p.tags.join(' ')}`.toLowerCase().includes(q)));
  });
  const folders = $derived.by(() => {
    const by = new Map<string, LibraryPage[]>();
    for (const p of shown) {
      const dir = p.name.includes('/') ? p.name.slice(0, p.name.lastIndexOf('/')) : '/';
      by.set(dir, [...(by.get(dir) ?? []), p]);
    }
    return [...by].sort(([a], [b]) => a.localeCompare(b));
  });
</script>

<div class="list">
  <input type="search" placeholder="Search {pages.length} pages" bind:value={query} aria-label="Search" />
  {#if tags.length > 1}
    <div class="tags">
      {#each tags as [t, n] (t)}
        <button class="chip" aria-pressed={tag === t} onclick={() => (tag = tag === t ? null : t)}>{t} <span class="n">{n}</span></button>
      {/each}
    </div>
  {/if}
  {#if !shown.length}
    <p class="soft">{pages.length ? 'Nothing matches.' : empty}</p>
  {/if}
  {#each folders as [dir, list] (dir)}
    <details open>
      <summary>{dir} <span class="n">{list.length}</span></summary>
      <ul>
        {#each list as p (p.name)}
          <li>
            <button
              class="item"
              aria-current={selected === p.name}
              {draggable}
              ondragstart={(e) => e.dataTransfer?.setData('text/x-cell-universe-page', p.name)}
              onclick={() => onpick(p)}
            >
              <Waveicon page={p} /><span class="title">{p.title}</span>
              {#if p.kind === 'recording' && p.frames && p.rate}<span class="soft">
                  {(p.frames / p.rate).toFixed(2)} s
                </span>{:else if p.kind === 'score' && typeof p.meta.seconds === 'number'}<span class="soft">{p.meta.seconds.toFixed(1)} s</span>{/if}
            </button>
          </li>
        {/each}
      </ul>
    </details>
  {/each}
</div>

<style>
  .list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
  }
  input[type='search'] {
    min-height: 44px;
    font: inherit;
    padding: 0 0.75rem;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--bg);
    color: inherit;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .chip {
    min-height: 32px;
    border-radius: 2px;
    padding: 0 0.75rem;
  }
  .chip[aria-pressed='true'] {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-ink);
  }
  summary {
    min-height: 36px;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    color: var(--soft);
    cursor: pointer;
    font-family: ui-monospace, monospace;
    font-size: 0.9em;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .item {
    width: 100%;
    display: flex;
    gap: 0.5rem;
    justify-content: space-between;
    align-items: center;
    text-align: left;
    border: 0;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    background: none;
  }
  .item[aria-current='true'] {
    background: var(--accent-soft);
  }
  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .n,
  .soft {
    color: var(--soft);
    font-size: 0.85em;
  }
  @media (pointer: coarse) {
    .chip {
      min-height: 40px;
    }
    summary {
      min-height: 44px;
    }
  }
</style>
