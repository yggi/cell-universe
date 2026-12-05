<script lang="ts">
  // The library as a tree (decision 017): its places, then every page by kind and folder, searched by title, name and tag,
  // filtered by kind and by tag. A kind's head opens its view; a page opens in the view; a page can be dragged into the
  // composer's slots.
  import type { LibraryPage } from '../core';
  import { devices } from './devices.svelte';
  import { folderOf, KIND_ORDER, KIND_PLURAL, lengthOf, seconds, type PageKind } from './kinds';
  import KindTag from './KindTag.svelte';
  import { route, viewOf } from './route.svelte';
  import { session } from './session.svelte';

  let { onpicked }: { onpicked?: () => void } = $props();

  let query = $state('');
  let kinds = $state<PageKind[]>([]);
  let tag = $state<string | null>(null);
  /** What the person opened or closed; anything else is open when it holds the open page. */
  let toggled = $state<Record<string, boolean>>({});
  let search = $state<HTMLInputElement>();

  const all = $derived([...(session.library?.pages.values() ?? [])]);
  const present = $derived(KIND_ORDER.filter((k) => all.some((p) => p.kind === k)));
  const tags = $derived.by(() => {
    const count = new Map<string, number>();
    for (const p of all) for (const t of p.tags) count.set(t, (count.get(t) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 14);
  });
  const q = $derived(query.trim().toLowerCase());
  const filtering = $derived(!!q || !!tag || kinds.length > 0);
  const shown = $derived(
    all.filter((p) => (!kinds.length || kinds.includes(p.kind)) && (!tag || p.tags.includes(tag)) && (!q || `${p.title} ${p.name} ${p.tags.join(' ')}`.toLowerCase().includes(q))),
  );
  const tree = $derived(
    KIND_ORDER.map((kind) => {
      const pages = shown.filter((p) => p.kind === kind).sort((a, b) => a.name.localeCompare(b.name));
      const by = new Map<string, LibraryPage[]>();
      for (const p of pages) by.set(folderOf(p.name), [...(by.get(folderOf(p.name)) ?? []), p]);
      return { kind, pages, folders: [...by].sort(([a], [b]) => a.localeCompare(b)) };
    }).filter((g) => g.pages.length),
  );
  const openPage = $derived(route.page ? session.library?.pages.get(route.page) : undefined);
  const isOpen = (key: string, holds: boolean) => (filtering ? true : (toggled[key] ?? holds));
  const flip = (key: string, holds: boolean) => (toggled = { ...toggled, [key]: !isOpen(key, holds) });
  const pick = (p: LibraryPage) => {
    route.go(viewOf(p.kind), p.name);
    onpicked?.();
  };
  const go = (view: Parameters<typeof route.go>[0]) => {
    route.go(view);
    onpicked?.();
  };
  const online = $derived(devices.found.length);
  const toggleKind = (k: PageKind) => (kinds = kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k]);

  function keys(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) {
      e.preventDefault();
      search?.focus();
    }
  }
</script>

<svelte:window onkeydown={keys} />

<div class="tree">
  <nav class="places" aria-label="Places">
    <button class="place" aria-current={route.view === 'overview' && !route.page ? 'page' : undefined} onclick={() => go('overview')}>
      <span class="glyph">⌂</span>Home
    </button>
    <button class="place" aria-current={route.view === 'devices' && !route.page ? 'page' : undefined} onclick={() => go('devices')}>
      <span class="glyph">⏚</span>Devices
      {#if online}<span class="live"><span class="dot"></span>{online}</span>{/if}
    </button>
    <button class="place" aria-current={route.view === 'compose' ? 'page' : undefined} onclick={() => go('compose')}><span class="glyph">▦</span>Compose</button>
    <button class="place" aria-current={route.view === 'import' ? 'page' : undefined} onclick={() => go('import')}><span class="glyph">⇣</span>Import</button>
  </nav>

  <div class="find">
    <div class="searchbox">
      <input type="search" placeholder="Search {all.length} pages" bind:this={search} bind:value={query} aria-label="Search the library" />
      <kbd>/</kbd>
    </div>
    {#if present.length > 1}
      <div class="filters" role="group" aria-label="Kinds">
        {#each present as k (k)}
          <button class="kf" aria-pressed={kinds.includes(k)} onclick={() => toggleKind(k)} title={KIND_PLURAL[k]}><KindTag kind={k} /></button>
        {/each}
      </div>
    {/if}
    {#if tags.length > 1}
      <div class="filters" role="group" aria-label="Tags">
        {#each tags as [t, n] (t)}
          <button class="chip" aria-pressed={tag === t} onclick={() => (tag = tag === t ? null : t)}>{t}<span class="n">{n}</span></button>
        {/each}
      </div>
    {/if}
    {#if filtering}
      <p class="matched">
        <span class="num">{shown.length}</span> of <span class="num">{all.length}</span>
        <button class="ghost clear" onclick={() => ((query = ''), (kinds = []), (tag = null))}>Clear</button>
      </p>
    {/if}
  </div>

  <div class="pages" role="tree" aria-label="The library">
    {#if !session.library}
      <p class="soft pad">{session.busy ? 'Opening…' : 'No library.'}</p>
    {:else if !tree.length}
      <p class="soft pad">{all.length ? 'Nothing matches.' : 'The library is empty: import something.'}</p>
    {/if}
    {#each tree as g (g.kind)}
      {@const holds = openPage?.kind === g.kind || (route.view === viewOf(g.kind) && !route.page)}
      {@const open = isOpen(g.kind, holds)}
      <div class="kind" role="treeitem" aria-expanded={open} aria-selected={false}>
        <div class="head" class:here={route.view === viewOf(g.kind) && !route.page && g.kind !== 'prose'}>
          <button class="caret ghost" aria-label={open ? 'Close' : 'Open'} onclick={() => flip(g.kind, holds)}>{open ? '▾' : '▸'}</button>
          <button class="ghost name" onclick={() => (g.kind === 'device' ? go('devices') : go(viewOf(g.kind)))}>
            <KindTag kind={g.kind} />
            <span>{KIND_PLURAL[g.kind]}</span>
            <span class="n num">{g.pages.length}</span>
          </button>
        </div>
        {#if open}
          {#each g.folders as [dir, pages] (dir)}
            {@const fkey = `${g.kind}:${dir}`}
            {@const fopen = g.folders.length === 1 || isOpen(fkey, pages.some((p) => p.name === route.page) || g.folders.length <= 3)}
            {#if g.folders.length > 1}
              <button class="folder ghost" onclick={() => flip(fkey, pages.some((p) => p.name === route.page) || g.folders.length <= 3)}>
                <span class="fc">{fopen ? '▾' : '▸'}</span><span class="path">{dir || '/'}</span><span class="n num">{pages.length}</span>
              </button>
            {/if}
            {#if fopen}
              <ul role="group">
                {#each pages as p (p.name)}
                  <li role="treeitem" aria-selected={route.page === p.name}>
                    <button
                      class="item"
                      class:nested={g.folders.length > 1}
                      aria-current={route.page === p.name ? 'page' : undefined}
                      draggable="true"
                      ondragstart={(e) => e.dataTransfer?.setData('text/x-cell-universe-page', p.name)}
                      onclick={() => pick(p)}
                    >
                      <span class="title">{p.title}</span>
                      {#if lengthOf(p) !== undefined}<span class="meta num">{seconds(lengthOf(p))}</span>{/if}
                    </button>
                  </li>
                {/each}
              </ul>
            {/if}
          {/each}
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .tree {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  .places {
    display: flex;
    flex-direction: column;
    padding: 0.5rem;
    gap: 1px;
    border-bottom: 1px solid var(--line);
  }
  .place {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    border: 0;
    background: transparent;
    min-height: 34px;
    padding: 0 0.6rem;
    font-weight: 600;
    text-align: left;
  }
  .place[aria-current='page'] {
    background: var(--raise);
    box-shadow: inset 2px 0 0 var(--accent);
  }
  .glyph {
    width: 1.1rem;
    text-align: center;
    color: var(--soft);
  }
  .live {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    color: var(--ok);
    font: 700 0.75rem var(--mono);
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--ok);
    box-shadow: 0 0 6px var(--ok);
  }
  .find {
    padding: 0.6rem 0.5rem 0.4rem;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    border-bottom: 1px solid var(--line);
  }
  .searchbox {
    position: relative;
  }
  .searchbox input {
    width: 100%;
    padding-right: 2rem;
    background: var(--bg);
  }
  kbd {
    position: absolute;
    right: 0.5rem;
    top: 50%;
    transform: translateY(-50%);
    font: 600 0.7rem var(--mono);
    color: var(--faint);
    border: 1px solid var(--line-strong);
    border-radius: 3px;
    padding: 0 0.3rem;
    pointer-events: none;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .kf {
    min-height: 0;
    padding: 2px;
    border: 1px solid transparent;
    background: transparent;
    opacity: 0.55;
  }
  .kf[aria-pressed='true'] {
    opacity: 1;
    border-color: var(--line-strong);
    background: var(--raise);
  }
  .kf:hover {
    opacity: 1;
  }
  .chip {
    min-height: 24px;
    padding: 0 0.5rem;
    border-radius: 2px;
    font: 500 0.75rem var(--sans);
    border-color: var(--line);
    background: transparent;
    color: var(--soft);
    display: inline-flex;
    gap: 0.35rem;
    align-items: center;
  }
  .chip[aria-pressed='true'] {
    color: var(--accent-ink);
    background: var(--accent);
    border-color: var(--accent);
  }
  .chip .n {
    opacity: 0.7;
    font-family: var(--mono);
  }
  .matched {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 0.3rem;
    color: var(--soft);
    font-size: 0.8rem;
  }
  .clear {
    margin-left: auto;
    min-height: 24px;
    font-size: 0.8rem;
    color: var(--accent);
  }
  .pages {
    flex: 1;
    overflow-y: auto;
    padding: 0.35rem 0 2rem;
    min-height: 0;
  }
  .pad {
    padding: 0 0.9rem;
  }
  .head {
    display: flex;
    align-items: center;
    padding: 0 0.35rem;
  }
  .head.here .name {
    color: var(--accent);
  }
  .caret {
    min-height: 32px;
    width: 1.6rem;
    padding: 0;
    color: var(--faint);
    font-size: 0.75rem;
  }
  .name {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-height: 32px;
    padding: 0 0.35rem;
    font-weight: 700;
    font-size: 0.85rem;
    text-align: left;
  }
  .n {
    margin-left: auto;
    color: var(--faint);
    font-size: 0.75rem;
    font-weight: 500;
  }
  .folder {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    width: 100%;
    min-height: 28px;
    padding: 0 0.9rem 0 1.9rem;
    font: 500 0.75rem var(--mono);
    color: var(--soft);
    text-align: left;
  }
  .fc {
    color: var(--faint);
    width: 0.8rem;
  }
  .path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 30px;
    padding: 0 0.9rem 0 2.35rem;
    border: 0;
    border-radius: 0;
    background: transparent;
    font: 400 0.875rem var(--sans);
    text-align: left;
    color: var(--text);
  }
  .item.nested {
    padding-left: 3.1rem;
  }
  .item:hover {
    background: var(--hover);
  }
  .item[aria-current='page'] {
    background: var(--accent-soft);
    box-shadow: inset 2px 0 0 var(--accent);
    font-weight: 600;
  }
  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    flex: 1;
  }
  .meta {
    color: var(--faint);
    font-size: 0.72rem;
  }
  @media (pointer: coarse) {
    .item,
    .place,
    .name,
    .caret,
    .folder {
      min-height: 44px;
    }
    .chip,
    .kf {
      min-height: 36px;
    }
  }
</style>
