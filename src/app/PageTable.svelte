<script lang="ts">
  import Icon from './Icon.svelte';
  // Pages as a table (decisions 017 and 035): rows a query gave, the columns providers declare, sorted by any, filtered,
  // ticked with shift for ranges, a recording heard from its row, a row carried by dragging. Every list of pages is one.
  // Grouped by a field, each group a heading that folds; a long table draws only the rows near the screen (decision 043).
  import type { Snippet } from 'svelte';
  import { groupsOf, isItem, isWav, runQuery, type LibraryPage, matchesText } from '../core';
  import { sourceOf } from '../web/renditions';
  import { play } from './audio';
  import { FIELDS, type Column } from './contrib';
  import { route, viewOf, hrefOf, pageHref } from './route.svelte';
  import { selection } from './selection.svelte';
  import SelectionBar from './SelectionBar.svelte';
  import { session } from './session.svelte';
  import Waveicon from './Waveicon.svelte';
  import KindTag from './KindTag.svelte';
  import { carry } from './dnd';

  let {
    pages,
    columns: declared,
    filterable = true,
    tickable = true,
    shown = $bindable([]),
    group,
    children,
  }: {
    pages: readonly LibraryPage[];
    columns: readonly Column[];
    filterable?: boolean;
    tickable?: boolean;
    shown?: LibraryPage[];
    /** The field its rows are grouped by. */
    group?: string;
    children?: Snippet;
  } = $props();

  /** Past this many rows a grouped table opens with its groups folded. */
  const FOLD_OVER = 200;
  /** Past this many rows only those near the screen are drawn, and this many beyond it each way. */
  const WINDOW_OVER = 100;
  const OVERSCAN = 20;

  // a column no page shown has a value for says nothing
  const full = (v: unknown) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length);
  // and the field the rows are grouped by says what each group's heading says
  const columns = $derived(declared.filter((c) => c.id !== group && pages.some((p) => full(c.value(p)))));
  let sort = $state<{ id: string; down: boolean } | null>(null);
  let filter = $state('');
  const rows = $derived.by(() => {
    const kept = pages.filter((p) => matchesText(p, filter));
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
    if (isItem(p) && session.store) play(await sourceOf(session.store, p), 0, { key: p.name, title: p.title, page: p.name });
  };
  const cell = (c: Column, p: LibraryPage) => {
    if (c.show) return c.show(p);
    const v = c.value(p);
    return Array.isArray(v) ? v.join(', ') : (v ?? '');
  };
  // ticked rows, the app's one selection (decision 036)
  let lastTick = -1;
  function tick(p: LibraryPage, i: number, e: MouseEvent): void {
    e.stopPropagation();
    const names = e.shiftKey && lastTick >= 0 ? rows.slice(Math.min(lastTick, i), Math.max(lastTick, i) + 1).map((r) => r.name) : [p.name];
    if (selection.has(p.name)) selection.drop(names);
    else selection.add(names);
    lastTick = i;
  }
  // the groups, when there is more than one; a group folded or open as the person left it, else folded in a long table
  const groups = $derived.by(() => {
    if (!group) return null;
    const g = groupsOf(rows, group, FIELDS);
    return g.length > 1 ? g : null;
  });
  let toggled = $state<Record<string, boolean>>({});
  const isOpen = (key: string) => !!filter.trim() || (toggled[key] ?? rows.length <= FOLD_OVER);
  type Item = { readonly t: 'head'; readonly key: string; readonly count: number } | { readonly t: 'row'; readonly p: LibraryPage; readonly i: number };
  const items = $derived.by((): Item[] => {
    if (!groups) return rows.map((p, i) => ({ t: 'row', p, i }));
    const index = new Map(rows.map((p, i) => [p, i]));
    return groups.flatMap((g): Item[] => [
      { t: 'head', key: g.key, count: g.pages.length },
      ...(isOpen(g.key) ? g.pages.map((p): Item => ({ t: 'row', p, i: index.get(p)! })) : []),
    ]);
  });

  // a long table draws the rows near the screen, the rest stood in for by two spacers of their height
  let body = $state<HTMLElement>();
  let rowHeight = $state(37);
  let span = $state<[number, number]>([0, 2 * OVERSCAN]);
  const windowed = $derived(items.length > WINDOW_OVER);
  const drawn = $derived(windowed ? items.slice(span[0], span[1]) : items);
  function place(): void {
    if (!body || !windowed) return;
    const first = body.querySelector('tr.item') as HTMLElement | null;
    if (first?.offsetHeight) rowHeight = first.offsetHeight;
    const top = body.getBoundingClientRect().top;
    const from = Math.max(0, Math.floor(-top / rowHeight) - OVERSCAN);
    const to = Math.min(items.length, Math.ceil((innerHeight - top) / rowHeight) + OVERSCAN);
    if (from !== span[0] || to !== span[1]) span = [from, Math.max(from, to)];
  }
  let frame = 0;
  const soon = () => {
    if (!frame) frame = requestAnimationFrame(() => ((frame = 0), place()));
  };
  // placed on the next frame, when the browser lays the page out anyway, never in the task that drew it
  $effect(() => {
    void items;
    void body;
    soon();
  });
  $effect(() => {
    addEventListener('scroll', soon, { capture: true, passive: true });
    addEventListener('resize', soon, { passive: true });
    return () => {
      removeEventListener('scroll', soon, { capture: true });
      removeEventListener('resize', soon);
      cancelAnimationFrame(frame);
    };
  });
  const width = $derived((tickable ? 1 : 0) + (hearable ? 1 : 0) + 1 + columns.length);

  const allTicked = $derived(rows.length > 0 && rows.every((r) => selection.has(r.name)));
  const tickAll = () => (allTicked ? selection.drop(rows.map((r) => r.name)) : selection.add(rows.map((r) => r.name)));
</script>

{#if filterable}
  <div class="bar cell-ui-row">
    <input type="search" placeholder="Filter {pages.length}" bind:value={filter} aria-label="Filter" />
  </div>
{/if}

{@render children?.()}

{#if tickable}<SelectionBar />{/if}

<div class="table">
  <table>
    <thead>
      <tr>
        {#if tickable}<th class="tick"><input type="checkbox" checked={allTicked} onchange={tickAll} aria-label="Tick every row shown" /></th>{/if}
        {#if hearable}<th class="play"></th>{/if}
        <th aria-sort={sort?.id === 'title' ? (sort.down ? 'descending' : 'ascending') : undefined}>
          <button class="ghost" onclick={() => by('title')}>Title<span class="arrow">{arrow('title')}</span></button>
        </th>
        {#each columns as c (c.id)}<th
            class:r={c.num}
            class:y2={c.yields === 2}
            class:y3={c.yields === 3}
            aria-sort={sort?.id === c.id ? (sort.down ? 'descending' : 'ascending') : undefined}
          >
            <button class="ghost" onclick={() => by(c.id)}>{c.label}<span class="arrow">{arrow(c.id)}</span></button>
          </th>{/each}
      </tr>
    </thead>
    <tbody bind:this={body}>
      {#if windowed && span[0]}<tr class="spacer" aria-hidden="true" style:height="{span[0] * rowHeight}px"><td colspan={width}></td></tr>{/if}
      {#each drawn as item (item.t === 'head' ? `group:${item.key}` : item.p.name)}
        {#if item.t === 'head'}
          <tr class="group item">
            <td colspan={width}>
              <button class="ghost" aria-expanded={isOpen(item.key)} onclick={() => (toggled = { ...toggled, [item.key]: !isOpen(item.key) })}>
                <Icon name={isOpen(item.key) ? 'down' : 'chevron'} />
                <span>{item.key || '—'}</span>
                <span class="num">{item.count}</span>
              </button>
              {#if group === 'folder' && item.key}<a class="open" href={hrefOf('folders', item.key)} title="{item.key}/: its own page">open</a>{/if}
            </td>
          </tr>
        {:else}
          {@const p = item.p}
          {@const i = item.i}
          <tr
            class="item"
            class:ticked={selection.has(p.name)}
            draggable="true"
            ondragstart={(e) => carry(e, { page: selection.has(p.name) ? selection.names.join('\n') : p.name })}
            onclick={() => route.go(viewOf(p.kind), p.name)}
          >
            {#if tickable}<td class="tick"><input type="checkbox" checked={selection.has(p.name)} onclick={(e) => tick(p, i, e)} aria-label="Tick {p.title}" /></td>{/if}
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
                    <Icon name="play" />
                  </button>{/if}
              </td>
            {/if}
            <td class="title"><span class="tcell"><Waveicon page={p} /><a href={pageHref(p)} onclick={(e) => e.stopPropagation()}>{p.title}</a></span></td>
            {#each columns as c (c.id)}
              {#if c.as === 'kind'}
                <td class:y2={c.yields === 2} class:y3={c.yields === 3}><KindTag page={p} /></td>
              {:else if c.as === 'tags'}
                <td class="dim" class:y2={c.yields === 2} class:y3={c.yields === 3}>
                  {#each [c.value(p) ?? []].flat() as t, i (i)}<a class="tag" href={hrefOf('tags', String(t))} onclick={(e) => e.stopPropagation()}>{t}</a>{/each}
                </td>
              {:else}
                <td class:r={c.num} class:num={c.num} class:dim={c.id === 'folder'} class:y2={c.yields === 2} class:y3={c.yields === 3}>{cell(c, p)}</td>
              {/if}
            {/each}
          </tr>
        {/if}
      {/each}
      {#if windowed && span[1] < items.length}<tr class="spacer" aria-hidden="true" style:height="{(items.length - span[1]) * rowHeight}px"><td colspan={width}></td></tr>{/if}
    </tbody>
  </table>
</div>

<style>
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
    margin: 1.25rem 0 0.75rem;
  }
  .bar input {
    flex: 0 1 18rem;
  }
  .table {
    overflow-x: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    container-type: inline-size;
  }
  /* a column that yields is left out where the table is narrow: the least telling first */
  @container (max-width: 60rem) {
    .y3 {
      display: none;
    }
  }
  @container (max-width: 44rem) {
    .y2 {
      display: none;
    }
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
    gap: 0.25rem;
    font: 650 var(--fs-xs) var(--sans);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--faint);
    min-height: 34px;
    padding: 0 0.75rem;
  }
  th.r button {
    justify-content: flex-end;
  }
  th button:hover:not(:disabled) {
    color: var(--text);
  }
  th[aria-sort] button {
    color: var(--text);
  }
  .arrow {
    color: var(--accent);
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
  tr.spacer td {
    height: auto;
    padding: 0;
    border: 0;
  }
  tr.group td {
    padding: 0;
    background: var(--raise);
  }
  tr.group a.open {
    margin-left: 0.5rem;
    font-size: var(--fs-xs);
    color: var(--faint);
  }
  tr.group a.open:hover {
    color: var(--text);
  }
  tr.group button {
    width: 100%;
    justify-content: flex-start;
    gap: 0.5rem;
    min-height: 36px;
    padding: 0 0.75rem;
    font-weight: 650;
    color: var(--soft);
  }
  tr.group .num {
    color: var(--faint);
    font-weight: 400;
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
