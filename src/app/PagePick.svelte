<script lang="ts">
  // Pages picked from the library (decision 026), a dialog of the app's own kind drawn in the ui layer's `Dialogs`: the
  // pages that fit, searched and filtered by kind, ticked one by one or a range with Shift; already placed ones shown
  // ticked and not picked again.
  import { matchesText, type LibraryPage } from '../core';
  import type { Take } from '../ui/Dialogs.svelte';
  import type { PickOptions } from './dialogs.svelte';
  import { KIND_ORDER, pluralOf, lengthOf, seconds } from './kinds';
  import KindTag from './KindTag.svelte';
  import { session } from './session.svelte';
  import Waveicon from './Waveicon.svelte';

  let { o, take }: { o: PickOptions; take: Take } = $props();

  let picked = $state<string[]>([]);
  let query = $state('');
  let kinds = $state<string[]>([]);
  let last = -1;

  const pages = $derived(session.pages.filter((p) => (o.fits ? o.fits(p) : true)));
  const present = $derived(KIND_ORDER.filter((k) => pages.some((p) => p.kind === k)));
  const shown = $derived(
    pages
      .filter((p) => (!kinds.length || kinds.includes(p.kind)) && matchesText(p, query))
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))
      .slice(0, 300),
  );
  const already = $derived(new Set(o.already ?? []));
  $effect(() => take([...picked], picked.length > 0, o.multiple ? `${picked.length} picked` : ''));

  function tickRow(p: LibraryPage, i: number, e: MouseEvent | KeyboardEvent): void {
    if (already.has(p.name)) return;
    if (!o.multiple) {
      picked = [p.name];
      return;
    }
    const on = !picked.includes(p.name);
    const range = e.shiftKey && last >= 0 ? shown.slice(Math.min(last, i), Math.max(last, i) + 1).map((x) => x.name) : [p.name];
    const names = range.filter((n) => !already.has(n));
    picked = on ? [...new Set([...picked, ...names])] : picked.filter((n) => !names.includes(n));
    last = i;
  }
</script>

<div class="find">
  <input data-first type="search" placeholder="Search {pages.length} pages" bind:value={query} aria-label="Search" />
  {#if present.length > 1}
    <div class="kinds" role="group" aria-label="Kinds">
      {#each present as k (k)}
        <button type="button" class="kind" aria-pressed={kinds.includes(k)} onclick={() => (kinds = kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k])}>
          <KindTag kind={k} />
          {pluralOf(k)}
        </button>
      {/each}
    </div>
  {/if}
</div>
<ul class="pick" role="listbox" aria-multiselectable={o.multiple ?? false} aria-label="Pages">
  {#each shown as p, i (p.name)}
    {@const on = picked.includes(p.name) || already.has(p.name)}
    <li
      role="option"
      aria-selected={on}
      aria-disabled={already.has(p.name)}
      tabindex="0"
      onclick={(e) => tickRow(p, i, e)}
      onkeydown={(e) => {
        if (e.key === ' ') {
          e.preventDefault();
          tickRow(p, i, e);
        }
      }}
    >
      <span class="box">{on ? '■' : ''}</span>
      <KindTag page={p} /><Waveicon page={p} />
      <span class="t">{p.title}</span>
      {#if lengthOf(p) !== undefined}<span class="num soft">{seconds(lengthOf(p))}</span>{/if}
      <span class="path">{p.name}</span>
    </li>
  {:else}
    <li class="none">Nothing{pages.length ? ' matches' : ' fits'}.</li>
  {/each}
</ul>

<style>
  .find {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .find input {
    min-height: 36px;
  }
  .kinds {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .kind {
    min-height: 28px;
    font-size: 0.78rem;
    padding: 0 0.5rem;
    gap: 0.35rem;
  }
  .kind[aria-pressed='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .pick {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--line);
    overflow-y: auto;
    min-height: 8rem;
    flex: 1 1 auto;
  }
  .pick li {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-height: 34px;
    padding: 0 0.6rem;
    border-bottom: 1px solid var(--line);
    cursor: pointer;
    font-size: 0.875rem;
    user-select: none;
  }
  .pick li:hover {
    background: var(--hover);
  }
  .pick li:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .pick li[aria-selected='true'] {
    background: var(--accent-soft);
  }
  .pick li[aria-disabled='true'] {
    opacity: 0.55;
    cursor: default;
  }
  .box {
    width: 14px;
    height: 14px;
    border: 1px solid var(--line-strong);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    color: var(--accent);
    flex: none;
  }
  .t {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .path {
    margin-left: auto;
    font: 0.72rem var(--mono);
    color: var(--faint);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
    flex: 0 1 auto;
  }
  .none {
    color: var(--soft);
    cursor: default;
  }
  @media (pointer: coarse) {
    .pick li {
      min-height: 44px;
    }
  }
</style>
