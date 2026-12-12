<script lang="ts" module>
  /** One thing to choose: its own name, what it belongs to (a heading), a line on it, and words to filter it by. */
  export interface ChooserItem {
    readonly id: string;
    readonly label: string;
    readonly group: string;
    /** A line under its name: what it is. */
    readonly detail?: string;
    /** Words it is filtered by, as chips (`bass`, `drums`); its group is one already. */
    readonly tags?: readonly string[];
  }
</script>

<script lang="ts">
  // One of many chosen (cell-universe's instrument picker, staged for cell-ui's ui layer, decision 061): a button that
  // says what is chosen and what it belongs to, opening a menu with a search, a chip for each group and each word the
  // items are tagged with, those suggested first, and the rest under their groups; the chosen one marked. The arrows
  // move through what is shown, Enter takes it, Escape leaves it as it was. Grown out of a drop-down that grew long.
  import { untrack } from 'svelte';
  import Popover from './Popover.svelte';

  let {
    items,
    value,
    onchoose,
    label,
    suggested = [],
    suggestedLabel = 'Suggested',
    empty = 'Choose…',
    search = 'Search',
    nothing = 'Nothing matches',
    compact = false,
    title,
  }: {
    items: readonly ChooserItem[];
    value?: string | undefined;
    onchoose: (id: string) => void;
    /** What is chosen: the button's name and the menu's. */
    label: string;
    /** Ids shown first, under `suggestedLabel`, where nothing is searched or filtered. */
    suggested?: readonly string[];
    suggestedLabel?: string;
    empty?: string;
    search?: string;
    nothing?: string;
    compact?: boolean;
    title?: string;
  } = $props();

  let open = $state(false);
  let query = $state('');
  let filter = $state<string | null>(null);
  let active = $state(0);
  let list = $state<HTMLUListElement>();
  let field = $state<HTMLInputElement>();

  const chosen = $derived(items.find((i) => i.id === value));
  const groups = $derived([...new Set(items.map((i) => i.group))]);
  const words = $derived([...new Set(items.flatMap((i) => i.tags ?? []))].filter((w) => !groups.includes(w)).sort());
  const fits = (i: ChooserItem) => {
    const q = query.trim().toLowerCase();
    const said = !q || [i.label, i.group, i.detail ?? '', ...(i.tags ?? [])].some((x) => x.toLowerCase().includes(q));
    return said && (!filter || i.group === filter || (i.tags ?? []).includes(filter));
  };
  /** What the menu shows: the suggested first where nothing narrows it, then by group. */
  const shown = $derived.by(() => {
    const plain = !query.trim() && !filter;
    const first = plain ? suggested.map((id) => items.find((i) => i.id === id)).filter((i): i is ChooserItem => !!i) : [];
    const out: { readonly head: string; readonly items: readonly ChooserItem[] }[] = first.length ? [{ head: suggestedLabel, items: first }] : [];
    for (const g of groups) {
      const of = items.filter((i) => i.group === g && fits(i) && !first.includes(i));
      if (of.length) out.push({ head: g, items: of });
    }
    return out;
  });
  const flat = $derived(shown.flatMap((s) => s.items));

  // opened: nothing narrowed, the chosen one active where it is shown, typing searching at once
  $effect(() => {
    if (!open) return;
    untrack(() => {
      query = '';
      filter = null;
      active = Math.max(
        0,
        flat.findIndex((i) => i.id === value),
      );
    });
    const t = setTimeout(() => field?.focus(), 30);
    return () => clearTimeout(t);
  });
  $effect(() => {
    if (!open) return;
    list?.querySelector<HTMLElement>(`[data-at="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  });

  function take(i: ChooserItem) {
    open = false;
    if (i.id !== value) onchoose(i.id);
  }
  function keys(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = Math.max(0, Math.min(flat.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1)));
    } else if (e.key === 'Enter' && flat[active]) {
      e.preventDefault();
      take(flat[active]!);
    }
  }
</script>

<Popover {label} bind:open width="22rem" class="chooser-trigger{compact ? ' compact' : ''}" title={title ?? (chosen ? `${chosen.label} · ${chosen.group}` : label)}>
  {#snippet button()}
    <span class="face">
      <span class="name">{chosen?.label ?? empty}</span>
      {#if chosen && !compact}<span class="of">{chosen.group}</span>{/if}
    </span>
    <svg class="chev" viewBox="0 0 24 24" aria-hidden="true" width="0.9em" height="0.9em"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" /></svg>
  {/snippet}
  <input type="search" bind:this={field} placeholder={search} aria-label={search} bind:value={query} oninput={() => (active = 0)} onkeydown={keys} />
  {#if groups.length + words.length > 1}
    <div class="filters" role="group" aria-label="Filter">
      <button type="button" class="cell-ui-chip" aria-pressed={!filter} onclick={() => ((filter = null), (active = 0))}>All</button>
      {#each [...groups, ...words] as w (w)}
        <button type="button" class="cell-ui-chip" aria-pressed={filter === w} onclick={() => ((filter = filter === w ? null : w), (active = 0))}>{w}</button>
      {/each}
    </div>
  {/if}
  <ul class="list chooser-list" role="listbox" aria-label={label} bind:this={list}>
    {#each shown as s (s.head)}
      <li class="head" role="presentation">{s.head}</li>
      {#each s.items as i (s.head + i.id)}
        {@const at = flat.indexOf(i)}
        <li
          role="option"
          aria-selected={i.id === value}
          class:active={at === active}
          data-at={at}
          onpointerenter={() => (active = at)}
          onclick={() => take(i)}
          onkeydown={(e) => e.key === 'Enter' && take(i)}
          tabindex="-1"
        >
          <span class="row">
            <span class="name">{i.label}</span>
            {#if i.id === value}<svg viewBox="0 0 24 24" aria-hidden="true" width="1em" height="1em">
                <path d="M5 12l5 5 9-10" fill="none" stroke="currentColor" stroke-width="2" />
              </svg>{/if}
          </span>
          {#if i.detail || i.tags?.length}<span class="detail">{[...(i.tags ?? []), i.detail].filter(Boolean).join(' · ')}</span>{/if}
        </li>
      {/each}
    {:else}
      <li class="none" role="presentation">{nothing}</li>
    {/each}
  </ul>
</Popover>

<style>
  .face {
    display: inline-flex;
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
    line-height: 1.15;
    text-align: left;
  }
  .face .name {
    max-width: 14rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .of {
    font-size: 0.72em;
    color: var(--cell-ui-soft);
    max-width: 14rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chev {
    flex: none;
    color: var(--cell-ui-soft);
  }
  :global(.chooser-trigger) {
    justify-content: space-between;
    min-height: var(--cell-ui-ctl);
    padding-inline: var(--cell-ui-space-3) var(--cell-ui-space-2);
    border: 1px solid var(--cell-ui-line);
    background: var(--cell-ui-raise);
  }
  :global(.chooser-trigger.compact) {
    min-height: var(--cell-ui-ctl-s);
  }
  input {
    width: 100%;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-1);
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: min(22rem, 50vh);
    overflow-y: auto;
    /* (an option scrolled to stays clear of its group's sticky heading) */
    scroll-padding-top: 2rem;
  }
  .head {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: var(--cell-ui-space-2) var(--cell-ui-space-2) var(--cell-ui-space-1);
    font-size: 0.7rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--cell-ui-soft);
    background: var(--cell-ui-panel);
  }
  [role='option'] {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    padding: var(--cell-ui-space-1) var(--cell-ui-space-2);
    border-radius: var(--cell-ui-radius);
    cursor: pointer;
  }
  [role='option'].active {
    background: var(--cell-ui-hover);
  }
  [role='option'][aria-selected='true'] {
    background: var(--cell-ui-accent-soft);
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--cell-ui-space-2);
  }
  .detail {
    font-size: 0.75rem;
    color: var(--cell-ui-soft);
  }
  .none {
    padding: var(--cell-ui-space-2);
    color: var(--cell-ui-soft);
  }
</style>
