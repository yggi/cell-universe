<script lang="ts">
  // One element for a page's changes (the owner's ask of 2026-12-23): a summary always in view, its open changes in its
  // details; Keep (here, or as a page of its own) and Revert whenever something was changed from what the page starts as;
  // Restart whenever it plays and a change waits for its transport to start again. Every editable page draws it the same.
  import type { Snippet } from 'svelte';
  import type { KeepWay, OpenChange } from './types';

  let {
    summary,
    changes = [],
    keep,
    onrevert,
    waiting = false,
    onrestart,
    notes,
    lead,
    actions,
    changed,
    inline = false,
    label = 'Changes',
  }: {
    /** What changed, in a sentence: "Changed from its defaults, not kept yet." */
    summary: string;
    changes?: readonly OpenChange[];
    keep?: KeepWay | undefined;
    onrevert?: (() => void) | undefined;
    /** A change waits for the transport to start again (it plays, and the change can't be heard in place). */
    waiting?: boolean;
    onrestart?: (() => void) | undefined;
    /** More said in its details: how it plays, what a change does as it plays. */
    notes?: Snippet | undefined;
    /** What leads its row, before its summary: how it plays now, in a word. */
    lead?: Snippet | undefined;
    /** More it offers beside Keep while something is changed: playing it as saved, to compare. */
    actions?: Snippet | undefined;
    /** Whether there is anything to keep or revert: its changes, or what the page changed beyond them. */
    changed?: boolean | undefined;
    /** Drawn in a toolbar's row, its height the row's: no edge, no band (a roll's tools, a grid's). */
    inline?: boolean;
    label?: string;
  } = $props();

  let open = $state(false);
  let name = $state('');
  const count = $derived(changes.length);
  const waits = $derived(changes.filter((c) => c.waits).length);
  const keeps = $derived(changed ?? count > 0);
</script>

<div class="changes" class:inline class:waiting role="group" aria-label={label} data-changed={keeps || undefined}>
  <div class="row">
    {@render lead?.()}
    {#if keeps}<span class="dot" aria-hidden="true"></span>{/if}
    {#if summary}<span class="summary">{summary}</span>{/if}
    {#if count || notes}
      <button type="button" class="ghost small" aria-expanded={open} onclick={() => (open = !open)}>
        {count ? `${count} change${count === 1 ? '' : 's'}` : 'How it plays'}{waits ? `, ${waits} waiting` : ''}
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
    {/if}
    <span class="grow"></span>
    {#if keeps}{@render actions?.()}{/if}
    {#if waiting && onrestart}
      <button type="button" class="small restart" onclick={onrestart} title="Start it again from the next bar, every change heard">↻ Restart</button>
    {/if}
    {#if keeps && keep?.kind === 'here'}
      <button type="button" class="small" disabled={keep.disabled} onclick={keep.onkeep}>{keep.label}</button>
    {:else if keeps && keep?.kind === 'as'}
      <input type="text" class="naming" placeholder={keep.placeholder} aria-label={keep.field ?? `${keep.label}: its title`} bind:value={name} />
      <button type="button" class="small" disabled={keep.disabled} onclick={() => (keep.onkeep(name), (name = ''))}>{keep.label}</button>
    {/if}
    {#if keeps && onrevert}<button type="button" class="ghost small" onclick={onrevert}>Revert</button>{/if}
  </div>
  {#if open}
    <div class="details">
      {#if count}
        <ul aria-label="Its open changes">
          {#each changes as c (c.id)}
            <li data-change={c.id} class:waits={c.waits}>
              <span>{c.label}</span>
              {#if c.detail}<span class="soft">{c.detail}</span>{/if}
              {#if c.waits}<span class="soft">waits for Restart</span>{/if}
            </li>
          {/each}
        </ul>
      {/if}
      {@render notes?.()}
    </div>
  {/if}
</div>

<style>
  .changes {
    border-left: 3px solid var(--cell-ui-look);
    background: color-mix(in srgb, var(--cell-ui-look) 8%, transparent);
    padding: 0.25rem 0.5rem;
    font-size: 0.82rem;
  }
  .changes.inline {
    display: inline-block;
    border-left: 0;
    background: none;
    padding: 0;
  }
  .changes.waiting {
    border-left-color: var(--cell-ui-danger);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  .grow {
    flex: 1;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--cell-ui-look);
  }
  .naming {
    min-width: 8rem;
    flex: 0 1 13rem;
  }
  .restart {
    color: var(--cell-ui-danger);
    border-color: var(--cell-ui-danger);
  }
  .details {
    padding: 0.3rem 0 0.1rem 1rem;
  }
  ul {
    margin: 0 0 0.3rem;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 0.15rem;
  }
  li {
    display: flex;
    gap: 0.5rem;
  }
  li.waits {
    color: var(--cell-ui-danger);
  }
  .soft {
    color: var(--cell-ui-soft);
  }
</style>
