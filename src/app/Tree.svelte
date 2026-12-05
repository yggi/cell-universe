<script lang="ts">
  // The library as a tree (decision 017): its places, then every page by kind and folder, searched by title, name and tag,
  // filtered by kind and by tag. A kind's head opens its view; a page opens in the view; a page can be dragged into the
  // composer's slots.
  import type { LibraryPage } from '../core';
  import { devices } from './devices.svelte';
  import { midiLog } from './midilog.svelte';
  import { folderOf, KIND_ORDER, KIND_PLURAL, lengthOf, seconds, type PageKind } from './kinds';
  import KindTag from './KindTag.svelte';
  import { addToBundle, addToCrate, editableBundles } from './organize.svelte';
  import TreeView, { type TreeNode } from './TreeView.svelte';
  import Waveicon from './Waveicon.svelte';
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
  interface Row {
    readonly kind?: PageKind;
    readonly folder?: string;
    readonly page?: LibraryPage;
    readonly count?: number;
  }
  const tree = $derived(
    KIND_ORDER.flatMap((kind): TreeNode<Row>[] => {
      const pages = shown.filter((p) => p.kind === kind).sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
      if (!pages.length) return [];
      const by = new Map<string, LibraryPage[]>();
      for (const p of pages) by.set(folderOf(p.name), [...(by.get(folderOf(p.name)) ?? []), p]);
      const leaf = (p: LibraryPage): TreeNode<Row> => ({ id: `page:${p.name}`, label: p.title, data: { kind, page: p } });
      const children =
        by.size === 1
          ? pages.map(leaf)
          : [...by]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([dir, list]): TreeNode<Row> => ({ id: `folder:${kind}:${dir}`, label: dir || '/', data: { kind, folder: dir, count: list.length }, children: list.map(leaf) }));
      return [{ id: `kind:${kind}`, label: KIND_PLURAL[kind], data: { kind, count: pages.length }, children }];
    }),
  );
  const openPage = $derived(route.page ? session.library?.pages.get(route.page) : undefined);
  const isOpen = (key: string, holds: boolean) => (filtering ? true : (toggled[key] ?? holds));
  const flip = (key: string, holds: boolean) => (toggled = { ...toggled, [key]: !isOpen(key, holds) });
  /** Whether a branch holds what is open: the open page, or the open kind's view; a kind's few folders open by default. */
  const holds = (n: TreeNode<Row>): boolean => {
    if (n.data.folder !== undefined)
      return !!n.children?.some((c) => c.data.page?.name === route.page) || (tree.find((t) => t.data.kind === n.data.kind)?.children?.length ?? 0) <= 3;
    return openPage?.kind === n.data.kind || (route.view === viewOf(n.data.kind!) && !route.page);
  };
  const pick = (p: LibraryPage) => {
    route.go(viewOf(p.kind), p.name);
    onpicked?.();
  };
  function activate(n: TreeNode<Row>): void {
    if (n.data.page) pick(n.data.page);
    else if (n.data.folder !== undefined) flip(n.id, holds(n));
    else go(n.data.kind === 'device' ? 'devices' : viewOf(n.data.kind!));
  }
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
    <button class="place" aria-current={route.view === 'record' ? 'page' : undefined} onclick={() => go('record')}><span class="glyph">●</span>Record</button>
    <button class="place" aria-current={route.view === 'tags' ? 'page' : undefined} onclick={() => go('tags')}><span class="glyph">#</span>Tags</button>
    <button class="place" aria-current={route.view === 'midi' ? 'page' : undefined} onclick={() => go('midi')}>
      <span class="glyph">⇄</span>MIDI log
      {#if midiLog.recording}<span class="live rec"><span class="dot"></span>rec</span>{:else if midiLog.on}<span class="live"><span class="dot"></span></span>{/if}
    </button>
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

  <div class="pages">
    {#if !session.library}
      <p class="soft pad">{session.busy ? 'Opening…' : 'No library.'}</p>
    {:else if !tree.length}
      <p class="soft pad">{all.length ? 'Nothing matches.' : 'The library is empty: import something.'}</p>
    {:else}
      <TreeView
        nodes={tree}
        label="The library"
        selected={route.page && route.view !== 'tags' ? `page:${route.page}` : null}
        isOpen={(n) => isOpen(n.id, holds(n))}
        toggle={(n) => flip(n.id, holds(n))}
        onactivate={activate}
        dragData={(n) => (n.data.page ? n.data.page.name : undefined)}
        canDrop={(n) => !!n.data.page && (n.data.page.kind === 'crate' || editableBundles().some((b) => b.name === n.data.page!.name))}
        ondropData={(n, name) => {
          const target = n.data.page;
          if (!target || name === target.name) return;
          if (target.kind === 'crate') void addToCrate(target, [name]);
          else if (target.kind === 'bundle') void addToBundle(target, [name]);
        }}
      >
        {#snippet row(n)}
          {#if n.data.kind && !n.data.page && n.data.folder === undefined}
            <span class="kindrow" class:here={route.view === viewOf(n.data.kind) && !route.page}>
              <KindTag kind={n.data.kind} /><span class="t">{KIND_PLURAL[n.data.kind]}</span><span class="n num">{n.data.count}</span>
            </span>
          {:else if n.data.page}
            {@const p = n.data.page}
            <Waveicon page={p} />
            <span class="title">{p.title}</span>
            {#if lengthOf(p) !== undefined}<span class="meta num">{seconds(lengthOf(p))}</span>{/if}
          {:else}
            <span class="path">{n.data.folder || '/'}</span><span class="n num">{n.data.count}</span>
          {/if}
        {/snippet}
      </TreeView>
    {/if}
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
  .live.rec {
    color: var(--warn);
  }
  .live.rec .dot {
    background: var(--warn);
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
  .kindrow {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-width: 0;
    font-weight: 700;
    font-size: 0.85rem;
  }
  .kindrow.here .t {
    color: var(--accent);
  }
  .n {
    margin-left: auto;
    color: var(--faint);
    font-size: 0.75rem;
    font-weight: 500;
  }
  .path {
    font: 500 0.75rem var(--mono);
    color: var(--soft);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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
    .place {
      min-height: 44px;
    }
    .chip,
    .kf {
      min-height: 36px;
    }
  }
</style>
