<script lang="ts">
  // What sits in a bundle's or a device's slots, by slot, each linked to the page kept for it (its hash) when there is one.
  import { isItem, type Placement } from '../../core';
  import KindTag from '../KindTag.svelte';
  import { viewOf } from '../route.svelte';
  import { session } from '../session.svelte';

  let { placements, compact = false }: { placements: readonly Placement[]; compact?: boolean } = $props();
  const items = $derived([...(session.library?.pages.values() ?? [])].filter(isItem));
</script>

{#if placements.length}
  <ol class="rows" class:compact>
    {#each placements as p (p.slot)}
      {@const held = p.item ? items.find((x) => x.hash === p.item) : undefined}
      <li>
        <span class="slot num">{p.slot}</span>
        {#if held}<KindTag page={held} /><a class="t" href="#/{viewOf(held.kind)}/{held.name}">{p.name ?? held.title}</a>{:else}<span class="t soft">{p.name ?? '—'}</span>{/if}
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
  a.t {
    color: var(--text);
    text-decoration: none;
  }
  a.t:hover {
    color: var(--accent);
  }
</style>
