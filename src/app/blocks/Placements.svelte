<script lang="ts">
  // What sits in a bundle's or a device's slots, by slot, each linked to the page kept for it (its hash) when there is one.
  import { isItem, type Placement } from '../../core';
  import ItemPill from '../item/ItemPill.svelte';
  import { session } from '../session.svelte';

  let { placements, compact = false, title }: { placements: readonly Placement[]; compact?: boolean; title?: string } = $props();
  const items = $derived(session.pages.filter(isItem));
</script>

{#if placements.length}
  {#if title}<h2 class="label">{title}</h2>{/if}
  <ol class="rows" class:compact>
    {#each placements as p (p.slot)}
      {@const held = p.item ? items.find((x) => x.hash === p.item) : undefined}
      <li>
        <span class="slot num">{p.slot}</span>
        {#if held}<ItemPill page={held} />{:else}<span class="t soft">{p.name ?? '—'}</span>{/if}
      </li>
    {/each}
  </ol>
{/if}

<style>
  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  .rows li {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    min-height: 40px;
    border-bottom: 1px solid var(--line);
    padding: 0 0.25rem;
  }
  .compact li {
    min-height: 30px;
    font-size: 0.85rem;
  }
  .rows li:hover {
    background: var(--hover);
  }
  .slot {
    color: var(--faint);
    font-size: 0.8rem;
    min-width: 5rem;
  }
  .t {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  h2 {
    margin: 0 0 0.4rem;
  }
</style>
