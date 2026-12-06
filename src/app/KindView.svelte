<script lang="ts">
  // A kind's pages as a table (decision 017): the columns that kind has (a recording's length and rate, an instrument's
  // engine and category, a bundle's slots), sorted by any, filtered; a recording heard from its row.
  import { categoryName, isItem, isSnapshot, isWav, type LibraryPage } from '../core';
  import { sourceOf } from '../web/renditions';
  import { play } from './audio';
  import { folderOf, KIND_PLURAL, lengthOf, seconds, type PageKind } from './kinds';
  import KindTag from './KindTag.svelte';
  import { ABOUT, route, viewOf } from './route.svelte';
  import { askNote, removeAll, tagAll } from './pages.svelte';
  import { askBundle, askCrate, askNewBundle } from './organize.svelte';
  import { dialogs } from './dialogs.svelte';
  import { makeCrate } from './edits.svelte';
  import { normalTag } from '../core';
  import { session } from './session.svelte';
  import Waveicon from './Waveicon.svelte';
  import { carry } from './dnd';
  import SuggestAll from './SuggestAll.svelte';
  import { measurable, suggester } from './suggest.svelte';

  let { kinds }: { kinds: readonly PageKind[] } = $props();

  interface Column {
    readonly id: string;
    readonly label: string;
    readonly value: (p: LibraryPage) => string | number | undefined;
    readonly show?: (p: LibraryPage) => string;
    readonly num?: boolean;
  }
  const length: Column = { id: 'length', label: 'Length', value: lengthOf, show: (p) => seconds(lengthOf(p)), num: true };
  const folder: Column = { id: 'folder', label: 'Folder', value: (p) => folderOf(p.name) };
  const tags: Column = { id: 'tags', label: 'Tags', value: (p) => p.tags.join(', ') };
  const added: Column = { id: 'added', label: 'Added', value: (p) => p.added?.slice(0, 10), num: true };
  const fmt: Column = { id: 'format', label: 'Format', value: (p) => ('format' in p ? p.format : undefined) };
  const engine: Column = { id: 'engine', label: 'Engine', value: (p) => (isItem(p) ? p.engine : undefined) };
  const COLUMNS: { readonly [K in PageKind]?: readonly Column[] } = {
    recording: [
      length,
      { id: 'rate', label: 'Rate', value: (p) => (isItem(p) ? p.rate : undefined), num: true },
      { id: 'ch', label: 'Ch', value: (p) => (isItem(p) ? p.channels : undefined), num: true },
      { id: 'bits', label: 'Bits', value: (p) => (isItem(p) ? p.bits : undefined), num: true },
      folder,
      tags,
    ],
    score: [length, fmt, folder, tags],
    instrument: [
      engine,
      { id: 'category', label: 'Category', value: (p) => (typeof p.meta.category === 'number' ? (categoryName(p.meta.category) ?? String(p.meta.category)) : undefined) },
      fmt,
      folder,
      tags,
    ],
    processor: [{ id: 'stream', label: 'Stream', value: (p) => (isItem(p) ? p.stream : undefined) }, engine, folder, tags],
    bundle: [
      { id: 'layout', label: 'Layout', value: (p) => (p.kind === 'bundle' ? (isSnapshot(p) ? 'snapshot' : p.layout) : undefined) },
      {
        id: 'held',
        label: 'Holds',
        value: (p) => (p.kind === 'bundle' ? (isSnapshot(p) ? p.placements.length : Object.values(p.slots).flat().filter(Boolean).length) : undefined),
        num: true,
      },
      { id: 'taken', label: 'Taken', value: (p) => (isSnapshot(p) ? p.taken.slice(0, 16).replace('T', ' ') : undefined), num: true },
      tags,
    ],
    crate: [{ id: 'members', label: 'Members', value: (p) => (p.kind === 'crate' ? p.members.length : undefined), num: true }, tags, added],
  };

  const pages = $derived([...(session.library?.pages.values() ?? [])].filter((p) => kinds.includes(p.kind)));
  const columns = $derived(
    kinds.length === 1 ? (COLUMNS[kinds[0]!] ?? [fmt, folder, tags]) : [{ id: 'kind', label: 'Kind', value: (p: LibraryPage) => p.kind }, fmt, folder, tags],
  );
  let sort = $state<{ id: string; down: boolean }>({ id: 'title', down: false });
  let filter = $state('');
  const rows = $derived.by(() => {
    const q = filter.trim().toLowerCase();
    const col = columns.find((c) => c.id === sort.id);
    const key = (p: LibraryPage) => (col ? col.value(p) : p.title.toLowerCase());
    return pages
      .filter((p) => !q || `${p.title} ${p.name} ${p.tags.join(' ')}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const x = key(a),
          y = key(b);
        const c = x === undefined ? 1 : y === undefined ? -1 : typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
        return sort.down ? -c : c;
      });
  });
  const by = (id: string) => (sort = { id, down: sort.id === id ? !sort.down : false });
  const arrow = (id: string) => (sort.id === id ? (sort.down ? ' ↓' : ' ↑') : '');
  const audible = (p: LibraryPage) => isItem(p) && p.kind === 'recording' && isWav(p);
  const audition = async (p: LibraryPage) => {
    if (isItem(p) && session.store) play(await sourceOf(session.store, p));
  };
  // ticked rows, for what is done to many at once
  let ticked = $state<string[]>([]);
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
  async function newCrate(): Promise<void> {
    const t = await dialogs.text({ title: 'A new crate', label: 'Title', placeholder: 'Favourites', confirm: 'Make' });
    if (t) await makeCrate(t, []);
  }
  // the batch pass takes the ticked recordings, or every one the filter shows
  const toSuggest = $derived((ticked.length ? tickedPages : rows).filter(measurable));
  const total = $derived(pages.reduce((s, p) => s + (lengthOf(p) ?? 0), 0));
</script>

<header class="viewhead">
  <p class="label">
    {#each kinds as k (k)}<KindTag kind={k} />{/each}
    <span class="num">{pages.length}</span> page{pages.length === 1 ? '' : 's'}{#if total}<span class="sep">·</span><span class="num">{seconds(total)}</span>{/if}
  </p>
  <h1>{kinds.length === 1 ? KIND_PLURAL[kinds[0]!] : 'Data & notes'}</h1>
  <p class="about">{kinds.map((k) => ABOUT[k] ?? '').join(' ')}</p>
</header>

<div class="bar">
  <input type="search" placeholder="Filter {pages.length}" bind:value={filter} aria-label="Filter" />
  {#if kinds.includes('recording') || kinds.includes('score')}<button onclick={() => route.go('import')}>⇣ Import</button>{/if}
  {#if kinds.includes('recording')}<button onclick={() => route.go('record')}>● Record</button>
    <button aria-pressed={suggester.open} onclick={() => (suggester.open = !suggester.open)} disabled={!toSuggest.length}>✦ Suggest tags</button>{/if}
  {#if kinds.includes('bundle')}<button onclick={() => askNewBundle()} disabled={session.busy}>+ Bundle</button>
    <button onclick={() => route.go('compose')}>▦ Compose a pack</button>{/if}
  {#if kinds.includes('crate')}<button onclick={newCrate} disabled={session.busy}>+ Crate</button>{/if}
  {#if kinds.includes('prose')}<button onclick={askNote} disabled={session.busy}> + Note </button>{/if}
</div>

{#if suggester.open && kinds.includes('recording') && toSuggest.length}
  <SuggestAll pages={toSuggest} onclose={() => (suggester.open = false)} />
{/if}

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

{#if !pages.length}
  <p class="soft">Nothing here yet: import, or tell a page it is one.</p>
{:else}
  <div class="table">
    <table>
      <thead>
        <tr>
          <th class="tick"><input type="checkbox" checked={allTicked} onchange={tickAll} aria-label="Tick every row shown" /></th>
          {#if kinds.includes('recording')}<th class="play"></th>{/if}
          <th><button class="ghost" onclick={() => by('title')}>Title{arrow('title')}</button></th>
          {#each columns as c (c.id)}<th class:r={c.num}><button class="ghost" onclick={() => by(c.id)}>{c.label}{arrow(c.id)}</button></th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as p, i (p.name)}
          <tr class:ticked={ticked.includes(p.name)} draggable="true" ondragstart={(e) => carry(e, { page: p.name })} onclick={() => route.go(viewOf(p.kind), p.name)}>
            <td class="tick"><input type="checkbox" checked={ticked.includes(p.name)} onclick={(e) => tick(p, i, e)} aria-label="Tick {p.title}" /></td>
            {#if kinds.includes('recording')}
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
              {#if c.id === 'tags'}
                <td class="dim">
                  {#each p.tags as t (t)}<a class="tag" href="#/tags/{encodeURIComponent(t)}" onclick={(e) => e.stopPropagation()}>{t}</a>{/each}
                </td>
              {:else}
                <td class:r={c.num} class:num={c.num} class:dim={c.id === 'folder'}>{c.show ? c.show(p) : (c.value(p) ?? '')}</td>
              {/if}
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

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
  .label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .sep {
    color: var(--line-strong);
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
